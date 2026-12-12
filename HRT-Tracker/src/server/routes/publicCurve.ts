import { getClientIP, readSmallJsonBody } from '../../../requestInput';
import type { RequestContext } from '../../../worker';
import { checkRateLimit } from '../rateLimit';

const PUBLIC_PATH = '/api/public-curve';
const MANAGE_PATH = `${PUBLIC_PATH}/publish`;
const MAX_CURVE_POINTS = 240;
const MAX_CURVE_HOURS = 14 * 24;
const MAX_CURVE_REQUEST_BYTES = 16 * 1024;

interface PublicCurve {
    unit: 'pg/mL' | 'ng/dL';
    points: [number, number][];
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeCurve(value: unknown): PublicCurve | null {
    if (!isRecord(value) || Object.keys(value).length !== 2) return null;
    if (value.unit !== 'pg/mL' && value.unit !== 'ng/dL') return null;
    if (!Array.isArray(value.points) || value.points.length < 2 || value.points.length > MAX_CURVE_POINTS) return null;

    const points: [number, number][] = [];
    let previousHoursAgo = Number.POSITIVE_INFINITY;
    for (const point of value.points) {
        if (
            !Array.isArray(point) ||
            point.length !== 2 ||
            typeof point[0] !== 'number' ||
            !Number.isFinite(point[0]) ||
            point[0] < 0 ||
            point[0] > MAX_CURVE_HOURS ||
            point[0] > previousHoursAgo ||
            typeof point[1] !== 'number' ||
            !Number.isFinite(point[1]) ||
            point[1] < 0 ||
            point[1] > 1_000_000
        ) {
            return null;
        }
        previousHoursAgo = point[0];
        points.push([point[0], point[1]]);
    }

    return { unit: value.unit, points };
}

export async function handlePublicCurvePublicRoute(ctx: RequestContext): Promise<Response | null> {
    const { request, env, url, jsonError, shareJson } = ctx;
    if (url.pathname !== PUBLIC_PATH || request.method !== 'GET') return null;

    const clientIP = getClientIP(request, env);
    const limitKey = clientIP ? `public-curve:${clientIP}` : 'public-curve:global-noip';
    if (!(await checkRateLimit(env, limitKey, clientIP ? 60 : 300))) {
        return jsonError('RATE_LIMITED', 'Too many requests. Please try again later.', 429, {
            'Retry-After': '60',
        });
    }

    const row = await env.DB.prepare("SELECT curve_json FROM public_current_curve WHERE id = 'primary'").first<{
        curve_json: string;
    }>();
    if (!row) return shareJson({ curve: null });

    const parsed: unknown = JSON.parse(row.curve_json);
    const curve = sanitizeCurve(parsed);
    if (!curve || curve.points.length < 2) return shareJson({ curve: null });
    return shareJson({ curve });
}

export async function handlePublicCurveManageRoute(
    ctx: RequestContext,
    userId: string,
): Promise<Response | null> {
    const { request, env, url, shareJson, jsonError } = ctx;
    if (url.pathname !== MANAGE_PATH) return null;

    if (request.method === 'GET') {
        const row = await env.DB.prepare("SELECT owner_id FROM public_current_curve WHERE id = 'primary'").first<{
            owner_id: string;
        }>();
        return shareJson({
            enabled: row?.owner_id === userId,
            occupied: Boolean(row && row.owner_id !== userId),
        });
    }

    if (request.method === 'PUT') {
        if (!(await checkRateLimit(env, `public-curve-publish:${userId}`, 30))) {
            return jsonError('RATE_LIMITED', 'Too many curve updates. Please try again later.', 429, {
                'Retry-After': '60',
            });
        }
        const parsedBody = await readSmallJsonBody(request, MAX_CURVE_REQUEST_BYTES);
        if (!parsedBody.ok) {
            return parsedBody.tooLarge
                ? jsonError('TOO_LARGE', 'Public curve data is too large', 413)
                : jsonError('INVALID_REQUEST', 'Invalid JSON body', 400);
        }
        const curve = sanitizeCurve(parsedBody.value);
        if (!curve) return jsonError('INVALID_REQUEST', 'Invalid public curve data', 400);

        const now = Math.floor(Date.now() / 1000);
        const result = await env.DB.prepare(
            `INSERT INTO public_current_curve (id, owner_id, curve_json, updated_at)
             VALUES ('primary', ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET curve_json = excluded.curve_json, updated_at = excluded.updated_at
             WHERE public_current_curve.owner_id = excluded.owner_id`,
        )
            .bind(userId, JSON.stringify(curve), now)
            .run();
        if (Number(result.meta?.changes ?? 0) === 0) {
            return jsonError('CONFLICT', 'Another account currently owns the public curve', 409);
        }
        return shareJson({ enabled: true });
    }

    if (request.method === 'DELETE') {
        const existing = await env.DB.prepare("SELECT owner_id FROM public_current_curve WHERE id = 'primary'").first<{
            owner_id: string;
        }>();
        if (existing && existing.owner_id !== userId) {
            return jsonError('CONFLICT', 'Another account currently owns the public curve', 409);
        }
        await env.DB.prepare("DELETE FROM public_current_curve WHERE id = 'primary' AND owner_id = ?")
            .bind(userId)
            .run();
        return shareJson({ enabled: false });
    }

    return jsonError('INVALID_REQUEST', 'Method not allowed', 405, { Allow: 'GET, PUT, DELETE' });
}

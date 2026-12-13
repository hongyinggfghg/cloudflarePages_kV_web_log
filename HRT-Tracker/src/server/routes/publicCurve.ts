import { getClientIP, readSmallJsonBody } from '../../../requestInput';
import type { RequestContext } from '../../../worker';
import { checkRateLimit } from '../rateLimit';

const PUBLIC_PATH = '/api/public-curve';
const MANAGE_PATH = `${PUBLIC_PATH}/publish`;
const MAX_CURVE_POINTS = 240;
const MAX_CURVES = 8;
const MAX_CURVE_HOURS = 14 * 24;
const MAX_CURVE_REQUEST_BYTES = 128 * 1024;

type PublicCurveId =
    | 'e2_total'
    | 'e2_free'
    | 'e2_bioavailable'
    | 't_total'
    | 't_free'
    | 't_bioavailable'
    | 'cpa'
    | 'bicalutamide';

type PublicCurveUnit = 'pg/mL' | 'ng/dL' | 'ng/mL';

interface PublicCurve {
    id: PublicCurveId;
    unit: PublicCurveUnit;
    points: [number, number][];
}

interface PublicCurveCollection {
    curves: PublicCurve[];
}

const CURVE_UNITS: Record<PublicCurveId, PublicCurveUnit> = {
    e2_total: 'pg/mL',
    e2_free: 'pg/mL',
    e2_bioavailable: 'pg/mL',
    t_total: 'ng/dL',
    t_free: 'ng/dL',
    t_bioavailable: 'ng/dL',
    cpa: 'ng/mL',
    bicalutamide: 'ng/mL',
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizePoints(value: unknown): [number, number][] | null {
    if (!Array.isArray(value) || value.length < 2 || value.length > MAX_CURVE_POINTS) return null;

    const points: [number, number][] = [];
    let previousHoursAgo = Number.POSITIVE_INFINITY;
    for (const point of value) {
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

    return points;
}

function sanitizeCurve(value: unknown): PublicCurve | null {
    if (!isRecord(value) || Object.keys(value).length !== 3) return null;
    if (typeof value.id !== 'string' || !Object.hasOwn(CURVE_UNITS, value.id)) return null;
    const id = value.id as PublicCurveId;
    if (value.unit !== CURVE_UNITS[id]) return null;
    const points = sanitizePoints(value.points);
    return points ? { id, unit: CURVE_UNITS[id], points } : null;
}

function sanitizeCurveCollection(value: unknown): PublicCurveCollection | null {
    if (!isRecord(value) || Object.keys(value).length !== 1 || !Array.isArray(value.curves)) return null;
    if (value.curves.length < 1 || value.curves.length > MAX_CURVES) return null;

    const curves: PublicCurve[] = [];
    const ids = new Set<string>();
    for (const rawCurve of value.curves) {
        const curve = sanitizeCurve(rawCurve);
        if (!curve || ids.has(curve.id)) return null;
        ids.add(curve.id);
        curves.push(curve);
    }
    return { curves };
}

function sanitizeStoredCurves(value: unknown): PublicCurveCollection | null {
    const current = sanitizeCurveCollection(value);
    if (current) return current;

    // Older releases stored only the primary estradiol or testosterone curve.
    if (isRecord(value) && Object.keys(value).length === 2) {
        const id = value.unit === 'ng/dL' ? 't_total' : value.unit === 'pg/mL' ? 'e2_total' : null;
        if (!id) return null;
        const points = sanitizePoints(value.points);
        if (points) return { curves: [{ id, unit: CURVE_UNITS[id], points }] };
    }
    return null;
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
    if (!row) return shareJson({ curves: [] });

    const parsed: unknown = JSON.parse(row.curve_json);
    const curves = sanitizeStoredCurves(parsed);
    if (!curves) return shareJson({ curves: [] });
    return shareJson(curves);
}

export async function handlePublicCurveManageRoute(
    ctx: RequestContext,
    userId: string,
): Promise<Response | null> {
    const { request, env, url, shareJson, jsonError } = ctx;
    if (url.pathname !== MANAGE_PATH) return null;

    if (request.method === 'GET') {
        const row = await env.DB.prepare("SELECT owner_id, curve_json FROM public_current_curve WHERE id = 'primary'").first<{
            owner_id: string;
            curve_json: string;
        }>();
        let currentFormat = false;
        if (row) {
            try {
                currentFormat = sanitizeCurveCollection(JSON.parse(row.curve_json)) !== null;
            } catch {
                currentFormat = false;
            }
        }
        return shareJson({
            enabled: row?.owner_id === userId,
            occupied: Boolean(row && row.owner_id !== userId),
            needsConsent: Boolean(row && row.owner_id === userId && !currentFormat),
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
        const curves = sanitizeCurveCollection(parsedBody.value);
        if (!curves) return jsonError('INVALID_REQUEST', 'Invalid public curve data', 400);

        const now = Math.floor(Date.now() / 1000);
        const result = await env.DB.prepare(
            `INSERT INTO public_current_curve (id, owner_id, curve_json, updated_at)
             VALUES ('primary', ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET curve_json = excluded.curve_json, updated_at = excluded.updated_at
             WHERE public_current_curve.owner_id = excluded.owner_id`,
        )
            .bind(userId, JSON.stringify(curves), now)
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

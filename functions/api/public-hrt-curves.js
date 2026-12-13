import { RESP, onRequestOptions, authed } from '../_lib.js';
import {
  DEFAULT_PUBLIC_HRT_CURVES,
  PUBLIC_HRT_CURVES,
  sanitizePublicHrtCurveIds,
} from '../_public-hrt-curves.js';

export { onRequestOptions };

const KV_KEY = 'public_hrt_curves';
const LEGACY_KV_KEY = 'public_hrt_curves';

function parseSelection(raw, key) {
  if (!raw) return null;
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(`KV 中的 ${key} 设置不是有效 JSON`);
  }
  const selected = sanitizePublicHrtCurveIds(value);
  if (!selected) throw new Error(`KV 中的 ${key} 设置无效，请在管理页重新保存`);
  return selected;
}

async function readSelection(env, migrateLegacy = false) {
  const raw = await env.HRT_KV.get(KV_KEY);
  if (raw) return parseSelection(raw, 'HRT_KV');

  if (migrateLegacy && env.BLOG_KV) {
    const legacyRaw = await env.BLOG_KV.get(LEGACY_KV_KEY);
    const legacySelection = parseSelection(legacyRaw, 'BLOG_KV');
    if (legacySelection) {
      await env.HRT_KV.put(KV_KEY, JSON.stringify(legacySelection));
      return legacySelection;
    }
  }
  return DEFAULT_PUBLIC_HRT_CURVES;
}

export async function onRequestGet({ request, env }) {
  if (!env.HRT_KV) return RESP({ error: '未绑定 KV 命名空间（HRT_KV）' }, 500, { 'Cache-Control': 'no-store' });
  try {
    const migrateLegacy = await authed(request, env);
    return RESP(
      { available: PUBLIC_HRT_CURVES, selected: await readSelection(env, migrateLegacy) },
      200,
      { 'Cache-Control': 'no-store' },
    );
  } catch (error) {
    console.error('[public-hrt-curves] 读取曲线设置失败：', error);
    return RESP({ error: error.message || '读取 HRT 曲线设置失败' }, 500, { 'Cache-Control': 'no-store' });
  }
}

export async function onRequestPut({ request, env }) {
  if (!(await authed(request, env))) return RESP({ error: 'X-Admin-Token 校验失败' }, 401);
  if (!env.HRT_KV) return RESP({ error: '未绑定 KV 命名空间（HRT_KV）' }, 500);

  let body;
  try {
    body = await request.json();
  } catch {
    return RESP({ error: '请求体不是合法 JSON' }, 400);
  }
  const selected = sanitizePublicHrtCurveIds(body?.selected);
  if (!selected) return RESP({ error: '至少选择一条有效曲线' }, 400);

  try {
    await env.HRT_KV.put(KV_KEY, JSON.stringify(selected));
    return RESP({ ok: true, selected }, 200, { 'Cache-Control': 'no-store' });
  } catch (error) {
    console.error('[public-hrt-curves] 保存曲线设置失败：', error);
    return RESP({ error: '保存 HRT 曲线设置失败' }, 500);
  }
}

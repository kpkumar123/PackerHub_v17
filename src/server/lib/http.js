// Small helpers shared by the Worker routes in src/server/api/*.
export const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });

/** Same-site browser requests only (blocks other websites from posting to our endpoints). */
export function sameSite(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true; // non-browser callers (webhooks) have their own checks
  try {
    const host = new URL(origin).hostname;
    const self = new URL(request.url).hostname;
    return host === self || host === 'www.packershub.in' || host === 'packershub.in' || host.endsWith('.pages.dev') || host.endsWith('.workers.dev') || host === 'localhost';
  } catch {
    return false;
  }
}

export const clean = (v, max = 200) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

export const indianMobile = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
};

/** Random id such as PH-7K3F9A (no look-alike characters). */
export function newId(prefix = 'PH', len = 6) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return `${prefix}-${[...bytes].map((b) => abc[b % abc.length]).join('')}`;
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time string compare. */
export function safeEqual(a, b) {
  const x = String(a);
  const y = String(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}

/** Allow `limit` hits per `windowSec` per key. Needs the PH_KV binding; without it nothing is limited here (use a Cloudflare rate-limiting rule). */
export async function hit(env, key, limit, windowSec) {
  if (!env.PH_KV) return true;
  const k = `rl:${key}`;
  const n = Number((await env.PH_KV.get(k)) || 0);
  if (n >= limit) return false;
  await env.PH_KV.put(k, String(n + 1), { expirationTtl: Math.max(60, windowSec) });
  return true;
}

export const ip = (request) => request.headers.get('CF-Connecting-IP') || 'unknown';

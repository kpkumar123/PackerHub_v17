// Pure routing for the API Worker (no framework, so it is unit-tested in plain Node: npm run test:worker).
// URL layout is the same one the Cloudflare Pages Functions had, so the website, Razorpay and WhatsApp webhooks keep working unchanged.
import * as lead from './api/lead.js';
import * as chat from './api/chat.js';
import * as scan from './api/scan.js';
import * as survey from './api/survey.js';
import * as voice from './api/voice.js';
import * as whatsapp from './api/whatsapp.js';
import * as pay from './api/pay.js';
import * as payAdmin from './api/pay-admin.js';
import * as staff from './api/staff.js';
import * as track from './api/track.js';
import * as admin from './api/admin.js';
import { json } from './lib/http.js';

// /api/<name> exactly
const SINGLE = { lead, chat, scan, survey, whatsapp };
// /api/<name>[/<anything>...]  ->  params[key] = remaining path segments (same shape as Pages "[[name]].js")
const CATCH_ALL = { voice: ['action', voice], pay: ['action', pay], 'pay-admin': ['action', payAdmin], staff: ['action', staff], track: ['action', track], admin: ['path', admin] };

/** Find the handler module and params for a pathname, or null. */
export function match(pathname) {
  const seg = pathname.split('/').filter(Boolean);
  if (seg[0] !== 'api' || !seg[1]) return null;
  const name = seg[1];
  const rest = seg.slice(2);
  if (Object.hasOwn(SINGLE, name)) return rest.length ? null : { mod: SINGLE[name], params: {} };
  if (Object.hasOwn(CATCH_ALL, name)) {
    const [key, mod] = CATCH_ALL[name];
    return { mod, params: { [key]: rest } };
  }
  return null;
}

/** Same rule as Pages Functions: onRequestGet / onRequestPost ... win over the catch-all onRequest. */
export function dispatch(mod, request, env, ctx, params = {}) {
  const m = request.method.toUpperCase();
  const fn = mod[`onRequest${m.charAt(0)}${m.slice(1).toLowerCase()}`] || mod.onRequest;
  if (!fn) return new Response('method not allowed', { status: 405 });
  return fn({ request, env, params, waitUntil: (p) => ctx.waitUntil(p) });
}

/** Health check for uptime monitors. No secrets, no customer data. */
async function health(env) {
  return json({ status: 'Edge Active', kv: Boolean(env.PH_KV) });
}

/** Entry for every /api/* request. */
export async function handleApi(request, env, ctx) {
  const { pathname } = new URL(request.url);
  if (pathname.replace(/\/+$/, '') === '/api/health' && request.method === 'GET') return health(env);
  const hit = match(pathname);
  if (!hit) return json({ error: 'not_found' }, 404);
  return dispatch(hit.mod, request, env, ctx, hit.params);
}

// Staff-only endpoints. Every call needs the header  x-staff-token: <STAFF_TOKEN>.
//   GET  /api/staff/leads              latest leads stored by /api/lead (needs PH_KV)
//   GET  /api/staff/bookings           tracking bookings
//   POST /api/staff/create             { name, phone, from, to, moveDate, driverName, vehicleNo } -> { id, pin, ... } (PIN is shown once)
//   POST /api/staff/stage              { id, status }
//   POST /api/staff/leadstatus         { id, status: new|contacted|booked|lost }   anything but "new" stops the automatic follow-ups
import { json, sameSite, safeEqual, clean, indianMobile, newId, sha256, hit, ip } from '../lib/http.js';
import { STAGES, validId, pinHash, load, save, setStage } from '../lib/tracking.js';

export async function onRequest({ request, env, params }) {
  if (!sameSite(request)) return json({ error: 'forbidden' }, 403);
  if (!env.STAFF_TOKEN || !env.PH_KV) return json({ error: 'not_configured' }, 503);
  if (!(await hit(env, `staff:${ip(request)}`, 120, 600))) return json({ error: 'slow_down' }, 429);
  if (!safeEqual(request.headers.get('x-staff-token') || '', env.STAFF_TOKEN)) return json({ error: 'unauthorized' }, 401);
  const action = [].concat(params.action || [])[0];

  if (action === 'leads' && request.method === 'GET') {
    const { keys } = await env.PH_KV.list({ prefix: 'lead:', limit: 200 });
    const recent = keys.map((k) => k.name).sort().reverse().slice(0, 50);
    const rows = await Promise.all(recent.map(async (k) => JSON.parse((await env.PH_KV.get(k)) || 'null')));
    return json({ leads: rows.filter(Boolean) });
  }

  if (action === 'bookings' && request.method === 'GET') {
    const { keys } = await env.PH_KV.list({ prefix: 'trk:', limit: 200 });
    const rows = await Promise.all(keys.map(async (k) => JSON.parse((await env.PH_KV.get(k.name)) || 'null')));
    const bookings = rows.filter(Boolean).map(({ pinHash: _h, ...r }) => r).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return json({ bookings });
  }

  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }

  if (action === 'create') {
    const phone = indianMobile(b.phone);
    const name = clean(b.name, 80);
    const from = clean(b.from, 120);
    const to = clean(b.to, 120);
    if (name.length < 2 || !phone || !from || !to) return json({ error: 'invalid' }, 422);
    const id = newId('TRK');
    const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
    const now = new Date().toISOString();
    const rec = {
      id, name, phoneLast4: phone.slice(-4), from, to,
      moveDate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.moveDate || '')) ? b.moveDate : '',
      driverName: clean(b.driverName, 60), vehicleNo: clean(b.vehicleNo, 20).toUpperCase(),
      pinHash: await pinHash(env, sha256, id, pin),
      status: 'booked', timeline: [{ status: 'booked', at: now }], loc: null, createdAt: now,
    };
    await save(env, rec);
    return json({ ok: true, id, pin, last4: rec.phoneLast4 });
  }

  if (action === 'leadstatus') {
    const id = String(b.id || '').toUpperCase();
    if (!/^PH-[A-Z0-9]{6}$/.test(id) || !['new', 'contacted', 'booked', 'lost'].includes(b.status)) return json({ error: 'invalid' }, 400);
    const raw = await env.PH_KV.get(`leadid:${id}`);
    if (!raw) return json({ error: 'not_found' }, 404);
    const rec = JSON.parse(raw);
    rec.status = b.status;
    const body = JSON.stringify(rec);
    await env.PH_KV.put(`leadid:${id}`, body, { expirationTtl: 60 * 86400 });
    await env.PH_KV.put(`lead:${rec.at}:${id}`, body, { expirationTtl: 60 * 86400 });
    return json({ ok: true, id, status: rec.status });
  }

  if (action === 'stage') {
    const id = String(b.id || '').toUpperCase();
    if (!validId(id) || !STAGES.includes(b.status)) return json({ error: 'invalid' }, 400);
    const rec = await load(env, id);
    if (!rec) return json({ error: 'not_found' }, 404);
    setStage(rec, b.status);
    if (b.status === 'delivered') rec.loc = null;
    await save(env, rec);
    return json({ ok: true, status: rec.status });
  }
  return json({ error: 'not_found' }, 404);
}

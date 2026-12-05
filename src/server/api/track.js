// Customer and driver endpoints for Real-Time Tracking. Data lives in the PH_KV namespace.
//   GET  /api/track/status?id=TRK-XXXXXX&p=<last 4 digits of the customer's mobile>   customer view
//   POST /api/track/ping           { id, pin, lat, lng, acc }                           driver phone sends its position
//   POST /api/track/me             { id, pin }                                          driver sign-in check, returns the current stage
//   POST /api/track/stage          { id, pin, status }                                  driver marks loaded / on the road / delivered
// Location is accepted and shown only while the move is "loaded" or "on the road", and is dropped from the customer view after 30 minutes of silence.
import { json, sameSite, safeEqual, sha256 } from '../lib/http.js';
import { STAGES, STAGE_LABEL, DRIVER_STAGES, LIVE, STALE_SEC, validId, inIndia, pinHash, load, save, setStage } from '../lib/tracking.js';
import { cityOf } from '../lib/routing.js';

const off = () => json({ error: 'not_configured' }, 503);

export async function onRequest({ request, env, params }) {
  if (!env.PH_KV) return off();
  if (!sameSite(request)) return json({ error: 'forbidden' }, 403);
  const action = [].concat(params.action || [])[0];
  const url = new URL(request.url);

  if (action === 'status' && request.method === 'GET') {
    const id = String(url.searchParams.get('id') || '').toUpperCase();
    const p = String(url.searchParams.get('p') || '').replace(/\D/g, '');
    if (!validId(id) || p.length !== 4) return json({ error: 'invalid' }, 400);
    const failKey = `trkfail:${id}`;
    if (Number((await env.PH_KV.get(failKey)) || 0) >= 5) return json({ error: 'locked' }, 429);
    const rec = await load(env, id);
    if (!rec || !safeEqual(rec.phoneLast4, p)) {
      await env.PH_KV.put(failKey, String(Number((await env.PH_KV.get(failKey)) || 0) + 1), { expirationTtl: 900 });
      return json({ error: 'not_found' }, 404);
    }
    const age = rec.loc ? Math.round((Date.now() - Date.parse(rec.loc.at)) / 1000) : null;
    const live = LIVE.includes(rec.status) && rec.loc && age <= STALE_SEC;
    const to = cityOf(rec.to);
    return json({
      id: rec.id,
      status: rec.status,
      stages: STAGES.map((s) => ({ key: s, label: STAGE_LABEL[s] })),
      timeline: rec.timeline,
      from: rec.from,
      to: rec.to,
      moveDate: rec.moveDate,
      driver: { name: rec.driverName, vehicle: rec.vehicleNo },
      loc: live ? { lat: rec.loc.lat, lng: rec.loc.lng, ageSec: age } : null,
      stale: Boolean(LIVE.includes(rec.status) && rec.loc && !live),
      dest: to ? { name: to.name, lat: to.lat, lng: to.lng } : null,
    });
  }

  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const id = String(b.id || '').toUpperCase();
  const pin = String(b.pin || '').replace(/\D/g, '');
  if (!validId(id) || pin.length !== 4) return json({ error: 'invalid' }, 400);
  const failKey = `trkfail:${id}:driver`;
  if (Number((await env.PH_KV.get(failKey)) || 0) >= 8) return json({ error: 'locked' }, 429);
  const rec = await load(env, id);
  if (!rec || !safeEqual(rec.pinHash, await pinHash(env, sha256, id, pin))) {
    await env.PH_KV.put(failKey, String(Number((await env.PH_KV.get(failKey)) || 0) + 1), { expirationTtl: 900 });
    return json({ error: 'wrong_pin' }, 403);
  }

  if (action === 'me') return json({ ok: true, status: rec.status });

  if (action === 'ping') {
    if (!LIVE.includes(rec.status)) return json({ error: 'not_started', status: rec.status }, 409);
    const lat = Number(b.lat);
    const lng = Number(b.lng);
    if (!inIndia(lat, lng)) return json({ error: 'bad_position' }, 400);
    if (rec.loc && Date.now() - Date.parse(rec.loc.at) < 5000) return json({ ok: true, skipped: true });
    rec.loc = { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, acc: Math.min(5000, Math.round(Number(b.acc) || 0)), at: new Date().toISOString() };
    await save(env, rec);
    return json({ ok: true, status: rec.status });
  }

  if (action === 'stage') {
    if (!DRIVER_STAGES.includes(b.status)) return json({ error: 'invalid_status' }, 400);
    if (STAGES.indexOf(b.status) < STAGES.indexOf(rec.status)) return json({ error: 'cannot_go_back', status: rec.status }, 409);
    setStage(rec, b.status);
    if (b.status === 'delivered') rec.loc = null;
    await save(env, rec);
    return json({ ok: true, status: rec.status });
  }
  return json({ error: 'not_found' }, 404);
}

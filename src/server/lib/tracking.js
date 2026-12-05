// Shared rules for move tracking records (stored in the PH_KV namespace as trk:<ID>).
export const STAGES = ['booked', 'packing', 'loaded', 'in_transit', 'delivered'];
export const STAGE_LABEL = { booked: 'Booked', packing: 'Packing', loaded: 'Loaded', in_transit: 'On the road', delivered: 'Delivered' };
export const DRIVER_STAGES = ['loaded', 'in_transit', 'delivered'];
export const LIVE = ['loaded', 'in_transit'];
export const TTL_ACTIVE = 14 * 86400;
export const TTL_DONE = 3 * 86400;
export const STALE_SEC = 30 * 60;

export const validId = (s) => /^TRK-[A-Z0-9]{6}$/.test(String(s || '').toUpperCase());
export const inIndia = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat > 6 && lat < 37.5 && lng > 68 && lng < 98;

export const pinHash = (env, sha, id, pin) => sha(`${id}:${pin}:${env.TRACK_SECRET || env.STAFF_TOKEN || ''}`);

export async function load(env, id) {
  const raw = await env.PH_KV.get(`trk:${id}`);
  return raw ? JSON.parse(raw) : null;
}
export const save = (env, rec) =>
  env.PH_KV.put(`trk:${rec.id}`, JSON.stringify(rec), { expirationTtl: rec.status === 'delivered' ? TTL_DONE : TTL_ACTIVE });

export function setStage(rec, status) {
  if (rec.status === status) return;
  rec.status = status;
  rec.timeline.push({ status, at: new Date().toISOString() });
}

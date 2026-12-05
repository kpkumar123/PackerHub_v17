// AI room and item scanner.
//   GET  /api/scan               -> { enabled }   (the tool page shows the scan button only when this is true)
//   POST /api/scan { images: [{ media_type: 'image/jpeg', data: '<base64>' }] }  (1 to 4 photos)  -> { items: [{ id, qty }], notes }
// Item ids come from src/data/items.js; the answer is validated against that list, so the estimator always gets known items.
// Photos go to the Anthropic API for this one request and are not stored. Needs ANTHROPIC_API_KEY.
// The video version of this scan is /api/survey (src/server/api/survey.js).
import { json, sameSite, hit, ip } from '../lib/http.js';
import { brainReady } from '../lib/brain.js';
import { askVision, countItems, goodImage, itemMenu } from '../lib/vision.js';

const MAX_IMAGES = 4;

const PROMPT = `You are counting household items for a packers and movers survey. Look at the photos of one home and list the movable furniture, appliances and boxes you can clearly see.

Answer with JSON only, no other text, in exactly this shape:
{"items":[{"id":"<id from the list>","qty":<whole number>}],"notes":"<one short sentence>"}

Use only these ids and nothing else:
${itemMenu()}

Rules: count only what is clearly visible; if the same item could appear in two photos of the same room, count it once; skip built-in fittings, walls, curtains, small decor and anything you are unsure of; use "carton" only for clearly visible packed boxes; quantities are whole numbers from 1 to 30.`;

export async function onRequestGet({ env }) {
  return json({ enabled: brainReady(env) });
}

export async function onRequestPost({ request, env }) {
  if (!sameSite(request)) return json({ error: 'forbidden' }, 403);
  if (!brainReady(env)) return json({ error: 'not_configured' }, 503);
  if (!(await hit(env, `scan:${ip(request)}`, 12, 3600))) return json({ error: 'slow_down' }, 429);
  if (Number(request.headers.get('content-length') || 0) > 8_000_000) return json({ error: 'too_large' }, 413);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const images = (Array.isArray(body.images) ? body.images : []).slice(0, MAX_IMAGES);
  if (!images.length) return json({ error: 'no_images' }, 400);
  if (!images.every(goodImage)) return json({ error: 'bad_image' }, 400);
  const out = await askVision(env, images, PROMPT);
  if (out.error) return json({ error: out.error }, 502);
  return json({ items: countItems(out.parsed.items), notes: String(out.parsed.notes || '').slice(0, 200) });
}
export const onRequest = () => json({ error: 'method_not_allowed' }, 405);

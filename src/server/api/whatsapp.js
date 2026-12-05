// WhatsApp Cloud API webhook: https://www.packershub.in/api/whatsapp
//   GET   Meta's one-time verification (hub.verify_token must equal WHATSAPP_VERIFY_TOKEN)
//   POST  inbound messages (signature checked with WHATSAPP_APP_SECRET)
// A customer message gets an AI reply (src/server/lib/brain.js). A verified mover answering "ACCEPT PH-XXXXXX" takes the lead
// (first one wins); the customer is told who will call. Nothing is sent unless the WHATSAPP_* variables are set.
import { json, clean, hit } from '../lib/http.js';
import { ask, brainReady } from '../lib/brain.js';
import { sendText, sendTemplate, validSignature, waNumber, waReady } from '../lib/whatsapp.js';
import { partners } from '../../data/partners.js';

const FALLBACK = 'Thank you for writing to PackersHub. Please send: moving from, moving to, what you are moving (1 BHK, 2 BHK, 3 BHK, villa, bike, car) and the date. Our team will reply shortly. Instant estimate: https://www.packershub.in/moving-cost-estimator/';

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  if (u.searchParams.get('hub.mode') === 'subscribe' && env.WHATSAPP_VERIFY_TOKEN && u.searchParams.get('hub.verify_token') === env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 });
  }
  return new Response('forbidden', { status: 403 });
}

async function handleMessage(env, m) {
  const from = m.from;
  const text = clean(m.text?.body, 800);
  if (!text) return;
  if (env.PH_KV) {
    if (await env.PH_KV.get(`wamid:${m.id}`)) return; // Meta retries; answer once
    await env.PH_KV.put(`wamid:${m.id}`, '1', { expirationTtl: 86400 });
  }

  // A verified mover answering a forwarded lead
  const partner = partners.find((p) => waNumber(p.whatsapp || p.phone) === from);
  const accept = /^accept\s+(PH-[A-Z0-9]{6})\b/i.exec(text);
  if (partner && accept) {
    const id = accept[1].toUpperCase();
    const raw = env.PH_KV ? await env.PH_KV.get(`leadid:${id}`) : null;
    if (!raw) return void (await sendText(env, from, `Lead ${id} was not found.`));
    const rec = JSON.parse(raw);
    if (rec.acceptedBy && rec.acceptedBy !== partner.slug) return void (await sendText(env, from, `Lead ${id} has already been taken by another mover.`));
    if (!(rec.routed || []).includes(partner.slug)) return void (await sendText(env, from, `Lead ${id} was not sent to you.`));
    rec.acceptedBy = partner.slug;
    rec.status = 'accepted';
    await env.PH_KV.put(`leadid:${id}`, JSON.stringify(rec), { expirationTtl: 60 * 86400 });
    await env.PH_KV.put(`lead:${rec.at}:${id}`, JSON.stringify(rec), { expirationTtl: 60 * 86400 });
    await sendText(env, from, `Lead ${id} is yours. Customer: ${rec.lead.name}, ${rec.lead.phone}. Please call within 15 minutes.`);
    await sendTemplate(env, rec.lead.phone, env.WA_TEMPLATE_ASSIGNED || 'packershub_mover_assigned', [id, partner.name, String(partner.phone).replace(/\D/g, '').slice(-10)]);
    if (env.OWNER_NOTIFY_WHATSAPP) await sendTemplate(env, env.OWNER_NOTIFY_WHATSAPP, env.WA_TEMPLATE_OWNER || 'packershub_owner_alert', [id, rec.lead.name, rec.lead.phone, `${partner.name} accepted`, rec.lead.type, '-']);
    return;
  }

  // A customer. Writing to us, or sending STOP, ends the automatic follow-up messages (src/server/lib/followup.js).
  if (env.PH_KV) {
    await env.PH_KV.put(`wareplied:${from}`, String(Date.now()), { expirationTtl: 14 * 86400 });
    if (/^\s*(stop|unsubscribe)\s*$/i.test(text)) {
      await env.PH_KV.put(`wastop:${from}`, '1', { expirationTtl: 365 * 86400 });
      return void (await sendText(env, from, 'Understood. You will not get automatic follow-up messages from us. If you need help with a move, write to us any time.'));
    }
  }
  if (!(await hit(env, `wa:${from}`, 40, 3600))) return;
  const key = `wahist:${from}`;
  let history = [];
  if (env.PH_KV) { try { history = JSON.parse((await env.PH_KV.get(key)) || '[]'); } catch { history = []; } }
  const out = await ask(env, history, text);
  const reply = out ? out.text : FALLBACK;
  await sendText(env, from, reply);
  if (env.PH_KV) {
    history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
    await env.PH_KV.put(key, JSON.stringify(history.slice(-8)), { expirationTtl: 86400 });
  }
  if ((out && out.handoff) && env.OWNER_NOTIFY_WHATSAPP) {
    await sendTemplate(env, env.OWNER_NOTIFY_WHATSAPP, env.WA_TEMPLATE_OWNER || 'packershub_owner_alert', ['WA-CHAT', 'WhatsApp customer', from, 'See the chat on the business number', '-', text.slice(0, 200)]);
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!waReady(env)) return json({ error: 'not_configured' }, 503);
  const raw = await request.text();
  if (!(await validSignature(env, raw, request.headers.get('x-hub-signature-256')))) return new Response('bad signature', { status: 401 });
  let body;
  try { body = JSON.parse(raw); } catch { return new Response('ok'); }
  const msgs = (body.entry || []).flatMap((e) => (e.changes || []).flatMap((c) => c.value?.messages || [])).filter((m) => m.type === 'text');
  // Answer Meta at once; do the work after the response.
  waitUntil(Promise.allSettled(msgs.map((m) => handleMessage(env, m))));
  return new Response('ok');
}
export const onRequest = () => new Response('method not allowed', { status: 405 });

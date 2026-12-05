// POST /api/lead  Smart lead routing.
// 1. validates the enquiry, 2. picks up to 3 verified movers for the area (src/server/lib/routing.js, data in src/data/partners.js),
// 3. sends the customer a WhatsApp welcome, forwards the lead to those movers and alerts the owner, 4. stores the lead in KV.
// It answers { ok: true } only when the lead reached at least one durable place (a WhatsApp message accepted by Meta, or KV).
// Otherwise it answers 503 and the website falls back to the wa.me link, so a lead is never lost silently.
import { json, sameSite, clean, indianMobile, newId, hit, ip } from '../lib/http.js';
import { sendTemplate, waReady } from '../lib/whatsapp.js';
import { routeLead } from '../lib/routing.js';
import { moveTypes, floorOptions } from '../../data/services.js';

// PIN code and floor are optional on the server, so requests saved by an older cached page still go through.
const pinOf = (v) => (/^[1-9]\d{5}$/.test(String(v || '').trim()) ? String(v).trim() : '');
const floorOf = (v) => (floorOptions.includes(v) ? v : '');
// "Nellore, Andhra Pradesh - PIN 524004, 2nd floor" (one text value, so the approved WhatsApp templates keep the same number of parameters)
const place = (city, pin, floor) => { const x = [pin && `PIN ${pin}`, floor].filter(Boolean).join(', '); return x ? `${city} - ${x}` : city; };

const T = (env) => ({
  welcome: env.WA_TEMPLATE_WELCOME || 'packershub_welcome',
  lead: env.WA_TEMPLATE_LEAD || 'packershub_new_lead',
  owner: env.WA_TEMPLATE_OWNER || 'packershub_owner_alert',
});

export async function onRequestPost({ request, env, waitUntil }) {
  if (!sameSite(request)) return json({ error: 'forbidden' }, 403);
  if (Number(request.headers.get('content-length') || 0) > 20_000) return json({ error: 'too_large' }, 413);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }

  // Bots fill the hidden field. Pretend it worked, store nothing.
  if (clean(b.website)) return json({ ok: true, id: newId(), whatsapp: false });

  // A request saved on the phone while offline carries a client id (cid). If the same cid arrives twice (background sync plus a
  // page retry), the second call gets the first answer instead of creating a second lead.
  const cid = /^[A-Za-z0-9-]{8,64}$/.test(String(b.cid || '')) ? String(b.cid) : '';
  if (cid && env.PH_KV) {
    const seen = await env.PH_KV.get(`leadc:${cid}`);
    if (seen) return json({ ok: true, id: seen, whatsapp: false, duplicate: true });
  }

  const phone = indianMobile(b.phone);
  const lead = {
    name: clean(b.name, 80),
    phone,
    from: clean(b.from, 120),
    to: clean(b.to, 120),
    fromPin: pinOf(b.fromPin),
    fromFloor: floorOf(b.fromFloor),
    toPin: pinOf(b.toPin),
    toFloor: floorOf(b.toFloor),
    type: moveTypes.includes(b.type) ? b.type : clean(b.type, 30),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? b.date : '',
    note: clean(b.note, 600),
    area: /^[a-z0-9-]{0,60}$/.test(String(b.area || '')) ? String(b.area || '') : '',
    page: clean(b.page, 160),
    source: clean(b.source, 20) || 'form',
  };
  if (lead.name.length < 2 || !phone || !lead.from || !lead.to || !lead.type) return json({ error: 'invalid' }, 422);
  if (!(await hit(env, `lead:${ip(request)}`, 10, 3600))) return json({ error: 'slow_down' }, 429);

  const id = newId();
  const t = T(env);
  const picked = routeLead(lead, 3);
  const when = lead.date || 'date not fixed';
  const details = [lead.note, lead.page && `Page ${lead.page}`].filter(Boolean).join(' | ') || '-';

  const jobs = [];
  // Customer welcome
  jobs.push(sendTemplate(env, phone, t.welcome, [lead.name, lead.from, lead.to, id]).then((r) => ['customer', r]));
  // Verified movers (first to answer ACCEPT <id> gets the job)
  for (const p of picked) {
    jobs.push(sendTemplate(env, p.whatsapp || p.phone, t.lead, [id, lead.type, place(lead.from, lead.fromPin, lead.fromFloor), place(lead.to, lead.toPin, lead.toFloor), when, lead.name, phone]).then((r) => [`partner:${p.slug}`, r]));
  }
  // Owner alert
  if (env.OWNER_NOTIFY_WHATSAPP) {
    jobs.push(sendTemplate(env, env.OWNER_NOTIFY_WHATSAPP, t.owner, [id, lead.name, phone, `${place(lead.from, lead.fromPin, lead.fromFloor)} to ${place(lead.to, lead.toPin, lead.toFloor)}`, lead.type, details]).then((r) => ['owner', r]));
  }
  const results = Object.fromEntries(await Promise.all(jobs));

  let stored = false;
  if (env.PH_KV) {
    const record = { id, at: new Date().toISOString(), lead, routed: picked.map((p) => p.slug), status: 'new', results };
    try {
      await env.PH_KV.put(`lead:${record.at}:${id}`, JSON.stringify(record), { expirationTtl: 60 * 86400 });
      await env.PH_KV.put(`leadid:${id}`, JSON.stringify(record), { expirationTtl: 60 * 86400 });
      stored = true;
    } catch { /* reported through `delivered` below */ }
  }

  if (cid && env.PH_KV && stored) {
    try { await env.PH_KV.put(`leadc:${cid}`, id, { expirationTtl: 86400 }); } catch { /* the lead itself is already stored */ }
  }

  const sent = Object.entries(results).filter(([, r]) => r.ok).map(([k]) => k);
  const delivered = stored || sent.some((k) => k === 'owner' || k.startsWith('partner:'));
  if (!delivered) return json({ error: 'not_configured', whatsappReady: waReady(env) }, 503);
  return json({ ok: true, id, whatsapp: Boolean(results.customer?.ok), routed: picked.length });
}
export const onRequest = () => json({ error: 'method_not_allowed' }, 405);

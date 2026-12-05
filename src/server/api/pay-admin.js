// Staff-only payment desk. Every call needs the header  x-staff-token: <STAFF_TOKEN>  (same token as /staff/).
//   GET  /api/pay-admin/list                                   latest payment requests with their payments
//   POST /api/pay-admin/create  { name, phone, total, advancePct?, from?, to?, leadId?, note? }  -> { id, url, waText }
//   POST /api/pay-admin/link    { id, plan }                    a Razorpay-hosted Payment Link (UPI, cards, net banking) for that plan
//   POST /api/pay-admin/refund  { id, paymentId, amount?, reason? }   amount in rupees; empty = refund the whole payment
//   POST /api/pay-admin/cancel  { id }                          stops new payments (money already received stays recorded)
import { json, sameSite, safeEqual, clean, indianMobile, newId, hit, ip } from '../lib/http.js';
import {
  cfg, rzpReady, rzp, rzpError, validPayId, loadPay, savePay, newRecord, linkKey, plansFor, netPaise, balancePaise, applyRefund, rupees, inr,
} from '../lib/pay.js';
import { SITE } from '../../config/site.js';

const summary = async (env, rec) => ({
  id: rec.id, name: rec.name, phone: rec.phone, from: rec.from, to: rec.to, note: rec.note, leadId: rec.leadId,
  status: rec.status, totalRupees: rupees(rec.totalPaise), paidRupees: rupees(rec.paidPaise), refundedRupees: rupees(rec.refundedPaise),
  balanceRupees: rupees(balancePaise(rec)), createdAt: rec.createdAt, expiresAt: rec.expiresAt,
  url: `${SITE.url}/pay/?id=${rec.id}&k=${await linkKey(env, rec.id)}`,
  payments: rec.payments.map((p) => ({ id: p.id, rupees: rupees(p.paise), method: p.method, plan: p.plan, at: p.at, via: p.via })),
  refunds: rec.refunds.map((r) => ({ id: r.id, paymentId: r.paymentId, rupees: rupees(r.paise), status: r.status })),
  failures: rec.failures.slice(0, 3),
  links: rec.links.map((l) => ({ plan: l.plan, rupees: rupees(l.paise), url: l.url })),
});

export async function onRequest({ request, env, params }) {
  if (!sameSite(request)) return json({ error: 'forbidden' }, 403);
  if (!env.STAFF_TOKEN || !env.PH_KV) return json({ error: 'not_configured' }, 503);
  if (!(await hit(env, `payadmin:${ip(request)}`, 120, 600))) return json({ error: 'slow_down' }, 429);
  if (!safeEqual(request.headers.get('x-staff-token') || '', env.STAFF_TOKEN)) return json({ error: 'unauthorized' }, 401);
  const action = [].concat(params.action || [])[0];
  const c = cfg(env);

  if (action === 'list' && request.method === 'GET') {
    const { keys } = await env.PH_KV.list({ prefix: 'pay:', limit: 200 });
    const rows = (await Promise.all(keys.map(async (k) => JSON.parse((await env.PH_KV.get(k.name)) || 'null')))).filter(Boolean);
    rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return json({ ok: true, gateway: rzpReady(env), webhook: Boolean(env.RAZORPAY_WEBHOOK_SECRET), requests: await Promise.all(rows.slice(0, 60).map((r) => summary(env, r))) });
  }

  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }

  if (action === 'create') {
    const phone = indianMobile(b.phone);
    const name = clean(b.name, 80);
    const total = Math.round(Number(b.total));
    const pct = Math.round(Number(b.advancePct)) || c.advancePct;
    if (name.length < 2 || !phone) return json({ error: 'invalid', field: 'name_or_phone' }, 422);
    if (!Number.isFinite(total) || total < 500 || total > c.maxTotal) return json({ error: 'invalid', field: 'total', min: 500, max: c.maxTotal }, 422);
    if (pct < 5 || pct > 100) return json({ error: 'invalid', field: 'advancePct' }, 422);
    const leadId = /^PH-[A-Z2-9]{6}$/.test(String(b.leadId || '').toUpperCase()) ? String(b.leadId).toUpperCase() : '';
    const rec = newRecord({
      id: newId('PAY'), name, phone, from: clean(b.from, 120), to: clean(b.to, 120), note: clean(b.note, 200), leadId,
      totalRupees: total, advancePct: pct, expiryDays: c.expiryDays,
    });
    await savePay(env, rec);
    const s = await summary(env, rec);
    const adv = plansFor(rec, c).find((p) => p.key === 'advance');
    const waText = `Hello ${name}, your PackersHub move${rec.from && rec.to ? ` (${rec.from} to ${rec.to})` : ''} is confirmed at ${inr(rec.totalPaise)}. `
      + `${adv ? `Pay the ${inr(adv.paise)} advance or the full amount` : 'Pay'} securely here: ${s.url} . Request ${rec.id}. Questions? Call ${SITE.phoneDisplay}.`;
    return json({ ok: true, request: s, waText });
  }

  const id = String(b.id || '').toUpperCase();
  if (!validPayId(id)) return json({ error: 'invalid' }, 400);
  const rec = await loadPay(env, id);
  if (!rec) return json({ error: 'not_found' }, 404);

  if (action === 'cancel') {
    if (rec.paidPaise > 0) return json({ error: 'has_payments', hint: 'Refund the payments first, or leave the request open for the balance.' }, 409);
    rec.status = 'cancelled';
    rec.open = null;
    await savePay(env, rec);
    return json({ ok: true, request: await summary(env, rec) });
  }

  if (!rzpReady(env)) return json({ error: 'gateway_not_configured' }, 503);

  if (action === 'link') {
    const plan = plansFor(rec, c).find((p) => p.key === b.plan);
    if (!plan) return json({ error: 'plan_unavailable' }, 409);
    const k = await linkKey(env, rec.id);
    const n = rec.links.length + 1;
    const res = await rzp(env, 'POST', '/payment_links', {
      amount: plan.paise,
      currency: 'INR',
      accept_partial: false,
      reference_id: `${rec.id}-L${n}`,
      description: `PackersHub ${plan.key === 'advance' ? 'advance' : plan.key === 'balance' ? 'balance' : 'payment'} ${rec.id}`.slice(0, 250),
      customer: { name: rec.name, contact: `+91${rec.phone}` },
      notify: { sms: false, email: false }, // the desk sends the link on WhatsApp itself
      reminder_enable: false,
      notes: { pay_id: rec.id, plan: plan.key },
      callback_url: `${SITE.url}/pay/?id=${rec.id}&k=${k}&check=1`,
      callback_method: 'get',
      expire_by: Math.floor(Date.now() / 1000) + 7 * 86400,
    });
    if (!res.ok || !res.data.short_url) return json({ error: 'gateway', detail: rzpError(res) }, 502);
    rec.links.push({ id: res.data.id, plan: plan.key, paise: plan.paise, url: res.data.short_url, at: new Date().toISOString() });
    await savePay(env, rec);
    return json({ ok: true, url: res.data.short_url, plan: plan.key, rupees: rupees(plan.paise) });
  }

  if (action === 'refund') {
    const pay = rec.payments.find((p) => p.id === clean(b.paymentId, 60));
    if (!pay) return json({ error: 'payment_not_found' }, 404);
    const already = rec.refunds.filter((r) => r.paymentId === pay.id && r.status !== 'failed').reduce((s, r) => s + r.paise, 0);
    const room = pay.paise - already;
    const paise = b.amount === undefined || b.amount === '' || b.amount === null ? room : Math.round(Number(b.amount) * 100);
    if (!Number.isFinite(paise) || paise < 100 || paise > room) return json({ error: 'invalid_amount', maxRupees: rupees(room) }, 422);
    const res = await rzp(env, 'POST', `/payments/${encodeURIComponent(pay.id)}/refund`, {
      amount: paise,
      speed: 'normal',
      receipt: `${rec.id}-R${rec.refunds.length + 1}`,
      notes: { pay_id: rec.id, reason: clean(b.reason, 120) },
    });
    if (!res.ok || !res.data.id) return json({ error: 'gateway', detail: rzpError(res) }, 502);
    applyRefund(rec, { id: res.data.id, payment_id: pay.id, amount: paise, status: res.data.status || 'created' });
    await savePay(env, rec);
    return json({ ok: true, request: await summary(env, rec) });
  }

  return json({ error: 'not_found' }, 404);
}

// Customer-side payments and the Razorpay webhook.
//   GET  /api/pay/status?id=PAY-XXXXXX&k=<link key>  (or &last4=<last 4 digits of the mobile>)   what the customer sees
//   POST /api/pay/order    { id, k|last4, plan }          creates (or re-uses) a Razorpay order for advance | full | balance
//   POST /api/pay/verify   { id, k|last4, razorpay_order_id, razorpay_payment_id, razorpay_signature }
//   POST /api/pay/callback form post from Razorpay when checkout runs in redirect mode (iOS app mode, in-app browsers)
//   POST /api/pay/webhook  Razorpay -> us. Records payments even when the customer closed the tab. Needs RAZORPAY_WEBHOOK_SECRET.
// Nothing here answers 500 for a missing setting: no keys or no PH_KV gives a clean 503 and the page shows the call / WhatsApp fallback.
import { json, sameSite, clean, hit, ip } from '../lib/http.js';
import {
  cfg, rzpReady, rzp, rzpError, validPayId, loadPay, savePay, findRecord, mayAccess, plansFor, publicView, expired, netPaise,
  checkoutSignatureOk, webhookSignatureOk, settle, applyPayment, applyFailure, applyRefund, indexPayment, indexOrder, notifyPaid, linkKey, rupees,
} from '../lib/pay.js';

const FIFTEEN_MIN = 15 * 60 * 1000;

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  const action = [].concat(params.action || [])[0];
  const wait = (p) => (ctx.waitUntil ? ctx.waitUntil(p) : p);

  if (action === 'webhook' && request.method === 'POST') return webhook(request, env, wait);
  if (action === 'callback' && request.method === 'POST') return callback(request, env, wait);

  if (!sameSite(request)) return json({ error: 'forbidden' }, 403);
  if (!env.PH_KV) return json({ error: 'not_configured' }, 503);
  const c = cfg(env);

  // ---- status (GET) ----
  if (action === 'status' && request.method === 'GET') {
    const u = new URL(request.url);
    const id = String(u.searchParams.get('id') || '').toUpperCase();
    if (!validPayId(id)) return json({ error: 'not_found' }, 404);
    if (!(await hit(env, `paystat:${ip(request)}`, 40, 600)) || !(await hit(env, `paystatid:${id}`, 40, 3600))) return json({ error: 'slow_down' }, 429);
    const rec = await loadPay(env, id);
    if (!rec || !(await mayAccess(env, rec, { k: u.searchParams.get('k'), last4: u.searchParams.get('last4') }))) return json({ error: 'not_found' }, 404);
    return json(publicView(rec, c, env));
  }

  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (Number(request.headers.get('content-length') || 0) > 4_000) return json({ error: 'too_large' }, 413);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const id = String(b.id || '').toUpperCase();
  if (!validPayId(id)) return json({ error: 'not_found' }, 404);
  if (!rzpReady(env)) return json({ error: 'not_configured' }, 503);
  if (!(await hit(env, `payact:${ip(request)}`, 30, 600)) || !(await hit(env, `payactid:${id}`, 40, 3600))) return json({ error: 'slow_down' }, 429);
  const rec = await loadPay(env, id);
  if (!rec || !(await mayAccess(env, rec, { k: b.k, last4: b.last4 }))) return json({ error: 'not_found' }, 404);

  // ---- order (POST) ----
  if (action === 'order') {
    if (rec.status === 'cancelled') return json({ error: 'cancelled' }, 410);
    if (expired(rec) && netPaise(rec) === 0) return json({ error: 'expired' }, 410);
    const plan = plansFor(rec, c).find((p) => p.key === b.plan);
    if (!plan) return json({ error: 'plan_unavailable' }, 409);

    const label = plan.key === 'advance' ? 'Advance' : plan.key === 'balance' ? 'Balance' : 'Full payment';
    const description = `${label}: ${rec.from || 'Move'}${rec.to ? ` to ${rec.to}` : ''} (${rec.id})`.slice(0, 250);
    const prefill = { name: rec.name, contact: `+91${rec.phone}` };
    const base = (order) => ({ ok: true, keyId: env.RAZORPAY_KEY_ID, orderId: order.orderId, amount: order.paise, currency: 'INR', description, prefill, plan: plan.key, id: rec.id });

    // The same customer tapping Pay twice (or reloading) gets the same open order, not a new one each time.
    const open = rec.open;
    if (open && open.plan === plan.key && open.paise === plan.paise && Date.now() - Date.parse(open.at) < FIFTEEN_MIN) return json(base(open));

    const n = Object.keys(rec.orders).length + 1;
    const res = await rzp(env, 'POST', '/orders', {
      amount: plan.paise,
      currency: 'INR',
      receipt: `${rec.id}-${n}`,
      notes: { pay_id: rec.id, plan: plan.key, customer: rec.name.slice(0, 60), route: `${rec.from || ''} > ${rec.to || ''}`.slice(0, 100), lead: rec.leadId || '' },
    });
    if (!res.ok || !res.data.id) return json({ error: 'gateway', detail: rzpError(res) }, 502);
    rec.orders[res.data.id] = { plan: plan.key, paise: plan.paise, at: new Date().toISOString() };
    rec.open = { orderId: res.data.id, plan: plan.key, paise: plan.paise, at: new Date().toISOString() };
    await savePay(env, rec);
    await indexOrder(env, rec, res.data.id);
    return json(base(rec.open));
  }

  // ---- verify (POST) ----
  if (action === 'verify') {
    const oid = clean(b.razorpay_order_id, 60);
    const pid = clean(b.razorpay_payment_id, 60);
    if (!(await checkoutSignatureOk(env, oid, pid, clean(b.razorpay_signature, 100)))) return json({ error: 'bad_signature' }, 400);
    const r = await settle(env, rec, oid, pid, 'browser');
    if (!r.ok) return json({ error: r.error, paymentStatus: r.paymentStatus }, r.status);
    if (r.added) wait(notifyPaid(env, r.rec, r.payment));
    return json({ ...publicView(r.rec, c, env), receipt: { paymentId: pid, rupees: rupees(r.payment.paise), method: r.payment.method, at: r.payment.at } });
  }

  return json({ error: 'not_found' }, 404);
}

// Redirect-mode checkout posts the result here as a form. A valid signature is the proof of payment, so no id or key is needed.
async function callback(request, env, wait) {
  const go = (path) => new Response(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } });
  try {
    if (!env.PH_KV || !rzpReady(env)) return go('/pay/?e=1');
    const f = await request.formData();
    const oid = clean(f.get('razorpay_order_id'), 60);
    const pid = clean(f.get('razorpay_payment_id'), 60);
    const sig = clean(f.get('razorpay_signature'), 100);
    const failed = !pid || f.get('error[code]');
    const rec = oid ? await findRecord(env, { orderId: oid }) : null;
    if (!rec) return go('/pay/?e=1');
    const back = async (extra) => `/pay/?id=${rec.id}&k=${await linkKey(env, rec.id)}${extra}`;
    if (failed) return go(await back('&failed=1'));
    if (!(await checkoutSignatureOk(env, oid, pid, sig))) return go(await back('&failed=1'));
    const r = await settle(env, rec, oid, pid, 'redirect');
    if (!r.ok) return go(await back('&check=1')); // the page re-reads the status and shows what is really recorded
    if (r.added) wait(notifyPaid(env, r.rec, r.payment));
    return go(await back('&done=1'));
  } catch {
    return go('/pay/?e=1');
  }
}

// Razorpay -> us. Dashboard > Settings > Webhooks. URL: https://www.packershub.in/api/pay/webhook
// Events to tick: payment.authorized, payment.captured, payment.failed, order.paid, refund.created, refund.processed, refund.failed, payment_link.paid
async function webhook(request, env, wait) {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !env.PH_KV || !rzpReady(env)) return json({ error: 'not_configured' }, 503);
  const raw = await request.text();
  if (raw.length > 200_000) return json({ error: 'too_large' }, 413);
  if (!(await webhookSignatureOk(env, raw, request.headers.get('x-razorpay-signature')))) return json({ error: 'bad_signature' }, 401);

  let ev;
  try { ev = JSON.parse(raw); } catch { return json({ error: 'bad_json' }, 400); }
  const evId = clean(request.headers.get('x-razorpay-event-id'), 80);
  if (evId && (await env.PH_KV.get(`rzev:${evId}`))) return json({ ok: true, duplicate: true });

  const pl = ev.payload || {};
  const pay = pl.payment?.entity;
  const refund = pl.refund?.entity;
  const link = pl.payment_link?.entity;
  const order = pl.order?.entity;
  let result = 'ignored';

  try {
    if (refund) {
      const rec = await findRecord(env, { notes: refund.notes, paymentId: refund.payment_id });
      if (rec) { applyRefund(rec, refund); await savePay(env, rec); result = 'refund'; }
    } else if (pay) {
      const rec = await findRecord(env, { notes: [pay.notes, order?.notes, link?.notes], orderId: pay.order_id, paymentId: pay.id, reference: link?.reference_id });
      if (rec) result = await onPayment(env, rec, pay, ev.event, wait);
    }
  } catch (e) {
    // Not recorded as processed: answering 5xx makes Razorpay retry later.
    return json({ error: 'try_again' }, 500);
  }
  if (evId) await env.PH_KV.put(`rzev:${evId}`, '1', { expirationTtl: 7 * 86400 });
  return json({ ok: true, result });
}

async function onPayment(env, rec, p, event, wait) {
  if (event === 'payment.failed') {
    if (applyFailure(rec, p)) await savePay(env, rec);
    return 'failure';
  }
  const known = rec.orders?.[p.order_id];
  // Orders we created must match the amount we asked for. Payment-link payments have no order of ours and rely on the signed webhook.
  if (known && Number(p.amount) !== known.paise) return 'amount_mismatch';
  if (p.status === 'authorized' && known) {
    const cap = await rzp(env, 'POST', `/payments/${encodeURIComponent(p.id)}/capture`, { amount: known.paise, currency: 'INR' });
    if (!cap.ok) return 'authorized'; // auto-capture may already have done it; payment.captured will follow
    p = cap.data;
  }
  if (p.status !== 'captured') return p.status || 'pending';
  const fresh = (await loadPay(env, rec.id)) || rec;
  if (!applyPayment(fresh, p, 'webhook')) return 'already_recorded';
  await savePay(env, fresh);
  await indexPayment(env, fresh, p);
  wait(notifyPaid(env, fresh, fresh.payments.find((x) => x.id === p.id)));
  return 'payment';
}


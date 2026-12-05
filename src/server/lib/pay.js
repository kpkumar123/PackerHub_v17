// Shared Razorpay logic for src/server/api/pay/* (customer side + webhook) and src/server/api/pay-admin/* (staff side).
//
// How money is kept safe:
//  1. The amount is NEVER taken from the browser. A payment request (PAY-XXXXXX) is created by staff with the confirmed
//     quote; every order amount is computed here from that record.
//  2. After checkout the signature is verified (HMAC-SHA256), then the payment is fetched from Razorpay's server and its
//     order, amount, currency and status are compared with what we expect. An authorized payment is captured here.
//  3. The Razorpay webhook records the same payment even if the customer closed the tab after paying. Both paths use the
//     same idempotent recorder, so a payment is counted once.
//
// All amounts inside records are in paise (integers). Rupee values are produced only for display.
import { safeEqual, sha256 } from './http.js';
import { sendTemplate } from './whatsapp.js';
import { SITE } from '../../config/site.js';

const API = 'https://api.razorpay.com/v1';
const DAY = 86400;
export const KEEP_SECONDS = 400 * DAY; // records are kept for 400 days; the Razorpay dashboard stays the book of record

export const validPayId = (s) => /^PAY-[A-Z2-9]{6}$/.test(String(s || ''));
export const rzpReady = (env) => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
export const rupees = (paise) => Math.round(Number(paise || 0)) / 100;
export const inr = (paise) => '\u20B9' + rupees(paise).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const cfg = (env) => ({
  advancePct: clampInt(env.PAY_ADVANCE_PCT, 5, 100, SITE.pay.advancePct),
  minAdvance: clampInt(env.PAY_MIN_ADVANCE, 100, 50000, SITE.pay.minAdvance),
  maxTotal: SITE.pay.maxTotal,
  expiryDays: clampInt(env.PAY_EXPIRY_DAYS, 1, 60, SITE.pay.expiryDays),
});
function clampInt(v, lo, hi, dflt) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : dflt;
}

// ---------- crypto ----------
const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(String(message))));
}

/** Razorpay Checkout signature:  HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export async function checkoutSignatureOk(env, orderId, paymentId, signature) {
  if (!env.RAZORPAY_KEY_SECRET || !orderId || !paymentId || !signature) return false;
  return safeEqual(await hmacHex(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`), String(signature).toLowerCase());
}

/** Webhook signature:  HMAC_SHA256(raw request body, webhook_secret). Uses the webhook secret, not the API key secret. */
export async function webhookSignatureOk(env, rawBody, signature) {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !signature) return false;
  return safeEqual(await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, rawBody), String(signature).toLowerCase());
}

/** Short key that goes in the pay link so a customer can open it straight from WhatsApp. */
export async function linkKey(env, id) {
  return (await sha256(`${id}:pay:${env.PAY_LINK_SECRET || env.STAFF_TOKEN || ''}`)).slice(0, 12);
}

/** A customer may open a record with the link key or with the last 4 digits of the mobile number given to the desk. */
export async function mayAccess(env, rec, { k, last4 } = {}) {
  if (!rec) return false;
  if (k && safeEqual(String(k), await linkKey(env, rec.id))) return true;
  return Boolean(last4 && /^\d{4}$/.test(String(last4)) && safeEqual(String(last4), String(rec.phone || '').slice(-4)));
}

// ---------- Razorpay REST ----------
export async function rzp(env, method, path, body) {
  try {
    const r = await fetch(API + path, {
      method,
      headers: { Authorization: 'Basic ' + btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  } catch {
    return { ok: false, status: 0, data: {} };
  }
}
export const rzpError = (res) => String(res?.data?.error?.description || '').slice(0, 200) || 'gateway_error';

// ---------- storage ----------
export const loadPay = async (env, id) => {
  const raw = await env.PH_KV.get(`pay:${id}`);
  return raw ? JSON.parse(raw) : null;
};
export async function savePay(env, rec) {
  rec.updatedAt = new Date().toISOString();
  await env.PH_KV.put(`pay:${rec.id}`, JSON.stringify(rec), { expirationTtl: KEEP_SECONDS });
}
const indexPut = (env, key, id) => env.PH_KV.put(key, id, { expirationTtl: KEEP_SECONDS });

/** Find our record for a webhook payload: notes first, then the order and payment indexes. */
export async function findRecord(env, { notes, orderId, paymentId, reference }) {
  // Razorpay sends empty notes as [] and filled notes as an object, so every candidate is checked on its own.
  const cands = [...[].concat(notes || []).map((n) => n?.pay_id), String(reference || '').replace(/-L\d+$/, '')];
  for (const c of cands) if (validPayId(c)) { const r = await loadPay(env, c); if (r) return r; }
  for (const key of [orderId && `payo:${orderId}`, paymentId && `payp:${paymentId}`]) {
    if (!key) continue;
    const id = await env.PH_KV.get(key);
    if (validPayId(id)) { const r = await loadPay(env, id); if (r) return r; }
  }
  return null;
}

// ---------- amounts and plans ----------
export function newRecord({ id, name, phone, from, to, note, leadId, totalRupees, advancePct, expiryDays }) {
  const now = new Date();
  return {
    id, name, phone, from, to, note, leadId,
    totalPaise: Math.round(totalRupees) * 100,
    advancePct,
    status: 'open',
    paidPaise: 0, refundedPaise: 0,
    payments: [], refunds: [], failures: [], orders: {}, links: [],
    open: null,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + expiryDays * DAY * 1000).toISOString(),
  };
}

export const netPaise = (rec) => Math.max(0, (rec.paidPaise || 0) - (rec.refundedPaise || 0));
export const balancePaise = (rec) => Math.max(0, rec.totalPaise - netPaise(rec));
export const expired = (rec) => Boolean(rec.expiresAt) && Date.now() > Date.parse(rec.expiresAt);

/** The payment options a customer can choose right now. */
export function plansFor(rec, c) {
  if (rec.status === 'cancelled' || rec.status === 'paid') return [];
  const balance = balancePaise(rec);
  if (balance <= 0) return [];
  if (netPaise(rec) === 0) {
    const adv = Math.min(rec.totalPaise, Math.max(c.minAdvance * 100, Math.round((rec.totalPaise * (rec.advancePct || c.advancePct)) / 100 / 100) * 100));
    return adv >= rec.totalPaise
      ? [{ key: 'full', paise: rec.totalPaise }]
      : [{ key: 'advance', paise: adv }, { key: 'full', paise: rec.totalPaise }];
  }
  return [{ key: 'balance', paise: balance }];
}

function recompute(rec) {
  rec.paidPaise = rec.payments.filter((p) => p.status === 'captured').reduce((s, p) => s + p.paise, 0);
  rec.refundedPaise = rec.refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + r.paise, 0);
  if (rec.status === 'cancelled' && rec.paidPaise === 0) return;
  const net = netPaise(rec);
  rec.status = rec.paidPaise > 0 && rec.refundedPaise >= rec.paidPaise ? 'refunded' : net >= rec.totalPaise ? 'paid' : net > 0 ? 'partial' : 'open';
}

/**
 * Record one captured payment. Idempotent: the same Razorpay payment id is stored once, whichever path (browser verify,
 * redirect callback, webhook) reaches it first. Returns true only when the payment was newly added.
 */
export function applyPayment(rec, p, via) {
  if (rec.payments.some((x) => x.id === p.id)) return false;
  rec.payments.push({
    id: p.id,
    orderId: p.order_id || '',
    paise: Number(p.amount),
    method: p.method || '',
    status: 'captured',
    plan: rec.orders?.[p.order_id]?.plan || 'link',
    via,
    at: p.created_at ? new Date(p.created_at * 1000).toISOString() : new Date().toISOString(),
  });
  if (rec.open && rec.open.orderId === p.order_id) rec.open = null;
  recompute(rec);
  return true;
}

export function applyFailure(rec, p) {
  if (rec.failures.some((f) => f.id === p.id)) return false;
  rec.failures.unshift({ id: p.id, at: new Date().toISOString(), method: p.method || '', code: String(p.error_code || '').slice(0, 60), reason: String(p.error_description || '').slice(0, 160) });
  rec.failures = rec.failures.slice(0, 10);
  return true;
}

export function applyRefund(rec, r) {
  const known = rec.refunds.find((x) => x.id === r.id);
  if (known) known.status = r.status || known.status;
  else rec.refunds.push({ id: r.id, paymentId: r.payment_id, paise: Number(r.amount), status: r.status || 'created', at: new Date().toISOString() });
  recompute(rec);
}

/** Store the lookups the webhook needs. Called after a payment or an order is saved. */
export async function indexPayment(env, rec, p) {
  await Promise.all([p.id && indexPut(env, `payp:${p.id}`, rec.id), p.order_id && indexPut(env, `payo:${p.order_id}`, rec.id)].filter(Boolean));
}
export const indexOrder = (env, rec, orderId) => indexPut(env, `payo:${orderId}`, rec.id);

// ---------- settle a payment (browser verify, redirect callback) ----------
/**
 * Confirm a payment with Razorpay's server before recording it.
 * Returns { ok, rec, added, error, status }.
 */
export async function settle(env, rec, orderId, paymentId, via) {
  const order = rec.orders?.[orderId];
  if (!order) return { ok: false, error: 'unknown_order', status: 400 };
  let got = await rzp(env, 'GET', `/payments/${encodeURIComponent(paymentId)}`);
  if (!got.ok) return { ok: false, error: 'gateway', status: 502 };
  let p = got.data;
  if (p.order_id !== orderId || Number(p.amount) !== order.paise || p.currency !== 'INR') return { ok: false, error: 'mismatch', status: 409 };
  if (p.status === 'authorized') {
    const cap = await rzp(env, 'POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: order.paise, currency: 'INR' });
    if (cap.ok) p = cap.data;
    else { // someone else (auto-capture, the webhook) may have captured it a moment ago
      const again = await rzp(env, 'GET', `/payments/${encodeURIComponent(paymentId)}`);
      if (again.ok) p = again.data;
    }
  }
  if (p.status !== 'captured') return { ok: false, error: 'not_captured', status: 409, paymentStatus: p.status };

  const fresh = (await loadPay(env, rec.id)) || rec; // the webhook may have written meanwhile
  const added = applyPayment(fresh, p, via);
  if (added) {
    await savePay(env, fresh);
    await indexPayment(env, fresh, p);
  }
  return { ok: true, rec: fresh, added, payment: fresh.payments.find((x) => x.id === p.id) };
}

// ---------- notifications (best effort, never block the payment) ----------
export function notifyPaid(env, rec, payment) {
  const left = balancePaise(rec);
  const route = [rec.from, rec.to].filter(Boolean).join(' to ') || '-';
  const jobs = [];
  jobs.push(sendTemplate(env, rec.phone, env.WA_TEMPLATE_PAID || 'packershub_payment_receipt', [rec.name, inr(payment.paise), rec.id, left > 0 ? `Balance ${inr(left)}` : 'Fully paid']));
  if (env.OWNER_NOTIFY_WHATSAPP) {
    // Re-uses the owner alert template from the lead flow: "PackersHub alert {{1}}: {{2}}, {{3}}. {{4}}. {{5}}. Details: {{6}}"
    jobs.push(sendTemplate(env, env.OWNER_NOTIFY_WHATSAPP, env.WA_TEMPLATE_OWNER || 'packershub_owner_alert', [rec.id, `Payment received ${inr(payment.paise)} (${payment.plan})`, rec.name, route, rec.status, `Payment ${payment.id}${left > 0 ? `; balance ${inr(left)}` : '; paid in full'}`]));
  }
  return Promise.allSettled(jobs);
}

/** Public view of a record for the customer. Never includes the mobile number. */
export function publicView(rec, c, env) {
  const plans = expired(rec) && netPaise(rec) === 0 ? [] : plansFor(rec, c);
  return {
    ok: true,
    id: rec.id,
    name: rec.name,
    from: rec.from,
    to: rec.to,
    status: rec.status,
    expired: expired(rec) && netPaise(rec) === 0 && rec.status !== 'paid',
    enabled: rzpReady(env),
    totalRupees: rupees(rec.totalPaise),
    paidRupees: rupees(netPaise(rec)),
    balanceRupees: rupees(balancePaise(rec)),
    advancePct: rec.advancePct || c.advancePct,
    plans: plans.map((p) => ({ key: p.key, rupees: rupees(p.paise) })),
    payments: rec.payments.map((p) => ({ id: p.id, rupees: rupees(p.paise), method: p.method, at: p.at, plan: p.plan })),
  };
}

// Checks the payment functions end to end against a fake Razorpay and an in-memory KV. No build and no network needed:
//   npm run test:pay
// It proves OUR logic (amounts, signatures, idempotency, webhook, refunds, fallbacks). It cannot prove Razorpay's own
// behaviour: do one real payment in Razorpay TEST mode after deploying (see docs/PAYMENTS-PWA-SETUP.md).
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

const pay = await import(new URL('../src/server/api/pay.js', import.meta.url));
const admin = await import(new URL('../src/server/api/pay-admin.js', import.meta.url));
const lib = await import('../src/server/lib/pay.js');
const lead = await import('../src/server/api/lead.js');

// ---------- fakes ----------
class KV {
  constructor() { this.m = new Map(); }
  async get(k) { return this.m.has(k) ? this.m.get(k) : null; }
  async put(k, v) { this.m.set(k, String(v)); }
  async list({ prefix = '' } = {}) { return { keys: [...this.m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }; }
}
const KEY_ID = 'rzp_test_abc', KEY_SECRET = 'secret_key_123', WH_SECRET = 'webhook_secret_456';
const mkEnv = (extra = {}) => ({ PH_KV: new KV(), STAFF_TOKEN: 'staff-token-xyz', RAZORPAY_KEY_ID: KEY_ID, RAZORPAY_KEY_SECRET: KEY_SECRET, RAZORPAY_WEBHOOK_SECRET: WH_SECRET, ...extra });
const hmac = (secret, msg) => createHmac('sha256', secret).update(msg).digest('hex');

// Fake Razorpay: orders, payments (we script their state), capture, refunds, payment links.
let rz;
const resetRz = () => { rz = { orders: {}, payments: {}, calls: [], n: 0 }; };
resetRz();
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.hostname === 'graph.facebook.com') return new Response('{}', { status: 200 });
  assert.equal(u.hostname, 'api.razorpay.com', 'unexpected outbound host ' + u.hostname);
  assert.equal(init.headers.Authorization, 'Basic ' + Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64'));
  const body = init.body ? JSON.parse(init.body) : null;
  const path = u.pathname.replace('/v1', '');
  rz.calls.push([init.method, path, body]);
  const ok = (data, status = 200) => new Response(JSON.stringify(data), { status });
  if (init.method === 'POST' && path === '/orders') { const id = 'order_' + ++rz.n; rz.orders[id] = { id, ...body }; return ok({ id, amount: body.amount, currency: 'INR', status: 'created' }); }
  let m;
  if (init.method === 'GET' && (m = path.match(/^\/payments\/(\w+)$/))) return rz.payments[m[1]] ? ok(rz.payments[m[1]]) : ok({ error: { description: 'not found' } }, 400);
  if (init.method === 'POST' && (m = path.match(/^\/payments\/(\w+)\/capture$/))) { const p = rz.payments[m[1]]; if (p.status !== 'authorized') return ok({ error: { description: 'already captured' } }, 400); p.status = 'captured'; return ok(p); }
  if (init.method === 'POST' && (m = path.match(/^\/payments\/(\w+)\/refund$/))) return ok({ id: 'rfnd_' + ++rz.n, payment_id: m[1], amount: body.amount, status: 'created' });
  if (init.method === 'POST' && path === '/payment_links') return ok({ id: 'plink_' + ++rz.n, short_url: 'https://rzp.io/i/test' + rz.n });
  return ok({ error: { description: 'unhandled ' + path } }, 404);
};

// ---------- helpers ----------
const call = (mod, { method = 'POST', url, body, headers = {}, env, raw, form }) => {
  const init = { method, headers: { ...headers } };
  if (form) init.body = form;
  else if (raw !== undefined) init.body = raw;
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
  const action = new URL(url, 'https://www.packershub.in').pathname.split('/').pop();
  const waits = [];
  return mod.onRequest({ request: new Request(new URL(url, 'https://www.packershub.in'), init), env, params: { action: [action] }, waitUntil: (p) => waits.push(p) }).then(async (r) => { await Promise.all(waits); return r; });
};
const staff = (env, action, body, method = 'POST') => call(admin, { method, url: `/api/pay-admin/${action}`, body, env, headers: { 'x-staff-token': 'staff-token-xyz' } });
const j = async (r) => r.json();
const addPayment = (id, orderId, amountPaise, status = 'captured', extra = {}) => { rz.payments[id] = { id, order_id: orderId, amount: amountPaise, currency: 'INR', status, method: 'upi', created_at: 1_760_000_000, ...extra }; };
let n = 0;
const ok = (name) => { n++; console.log('  ok', name); };

// ================= 1. creating a payment request =================
let env = mkEnv();
let r = await staff(env, 'create', { name: 'Ravi Kumar', phone: '98765 43210', total: 25000, from: 'Nellore', to: 'Hyderabad' });
assert.equal(r.status, 200);
const created = await j(r);
const ID = created.request.id, URL_ = created.request.url;
assert.match(ID, /^PAY-[A-Z2-9]{6}$/);
assert.match(URL_, /\/pay\/\?id=PAY-[A-Z2-9]{6}&k=[0-9a-f]{12}$/);
assert.ok(created.waText.includes('₹5,000') && created.waText.includes('₹25,000'), 'advance 20% of 25,000 = 5,000');
const K = new URL(URL_).searchParams.get('k');
ok('staff creates a request; link carries a 12-char key; advance is 20%');

assert.equal((await staff(env, 'create', { name: 'A', phone: '9876543210', total: 25000 })).status, 422);
assert.equal((await staff(env, 'create', { name: 'Ravi', phone: '12345', total: 25000 })).status, 422);
assert.equal((await staff(env, 'create', { name: 'Ravi', phone: '9876543210', total: 100 })).status, 422);
assert.equal((await staff(env, 'create', { name: 'Ravi', phone: '9876543210', total: 9_999_999 })).status, 422);
r = await call(admin, { url: '/api/pay-admin/create', body: {}, env, headers: { 'x-staff-token': 'wrong' } });
assert.equal(r.status, 401);
ok('bad input and a wrong staff token are refused');

// ================= 2. customer status =================
r = await call(pay, { method: 'GET', url: `/api/pay/status?id=${ID}&k=${K}`, env });
let st = await j(r);
assert.equal(r.status, 200); assert.equal(st.totalRupees, 25000); assert.deepEqual(st.plans, [{ key: 'advance', rupees: 5000 }, { key: 'full', rupees: 25000 }]);
assert.equal(JSON.stringify(st).includes('9876543210'), false, 'mobile number must not leak');
assert.equal((await call(pay, { method: 'GET', url: `/api/pay/status?id=${ID}&last4=3210`, env })).status, 200);
assert.equal((await call(pay, { method: 'GET', url: `/api/pay/status?id=${ID}&last4=0000`, env })).status, 404);
assert.equal((await call(pay, { method: 'GET', url: `/api/pay/status?id=${ID}&k=badbadbadbad`, env })).status, 404);
assert.equal((await call(pay, { method: 'GET', url: `/api/pay/status?id=PAY-ZZZZZZ&k=${K}`, env })).status, 404);
ok('status works with the key or last 4 digits, hides the number, refuses wrong keys');

// ================= 3. order creation =================
r = await call(pay, { url: '/api/pay/order', body: { id: ID, k: K, plan: 'advance' }, env });
let o = await j(r);
assert.equal(r.status, 200); assert.equal(o.amount, 500000); assert.equal(o.keyId, KEY_ID); assert.equal(o.prefill.contact, '+919876543210');
assert.equal(rz.calls.at(-1)[2].amount, 500000, 'server computed the amount');
assert.equal(rz.calls.at(-1)[2].notes.pay_id, ID);
const ORDER1 = o.orderId;
r = await call(pay, { url: '/api/pay/order', body: { id: ID, k: K, plan: 'advance', amount: 1 }, env });
assert.equal((await j(r)).orderId, ORDER1, 'second tap re-uses the open order');
assert.equal(rz.calls.filter((c) => c[1] === '/orders').length, 1);
assert.equal((await call(pay, { url: '/api/pay/order', body: { id: ID, k: K, plan: 'balance' }, env })).status, 409);
assert.equal((await call(pay, { url: '/api/pay/order', body: { id: ID, k: 'nope', plan: 'advance' }, env })).status, 404);
ok('order amount comes from the server; re-tap re-uses the order; client amount ignored');

// ================= 4. verify =================
const PAY1 = 'pay_AAA111';
addPayment(PAY1, ORDER1, 500000);
const verifyBody = (pid, oid, sig) => ({ id: ID, k: K, razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig });
r = await call(pay, { url: '/api/pay/verify', body: verifyBody(PAY1, ORDER1, 'deadbeef'), env });
assert.equal(r.status, 400); assert.equal((await j(r)).error, 'bad_signature');
r = await call(pay, { url: '/api/pay/verify', body: verifyBody(PAY1, ORDER1, hmac(KEY_SECRET, `${ORDER1}|${PAY1}`)), env });
let v = await j(r);
assert.equal(r.status, 200); assert.equal(v.status, 'partial'); assert.equal(v.paidRupees, 5000); assert.equal(v.balanceRupees, 20000);
assert.deepEqual(v.plans, [{ key: 'balance', rupees: 20000 }]);
r = await call(pay, { url: '/api/pay/verify', body: verifyBody(PAY1, ORDER1, hmac(KEY_SECRET, `${ORDER1}|${PAY1}`)), env });
v = await j(r);
assert.equal(v.paidRupees, 5000, 'verify twice does not double count');
ok('bad signature refused; good signature records the advance once; balance plan appears');

// amount tampering at the gateway side
const ORD_X = (await j(await call(pay, { url: '/api/pay/order', body: { id: ID, k: K, plan: 'balance' }, env }))).orderId;
addPayment('pay_TAMPER', ORD_X, 100); // gateway says only 1 rupee was paid for a 20,000 order
r = await call(pay, { url: '/api/pay/verify', body: verifyBody('pay_TAMPER', ORD_X, hmac(KEY_SECRET, `${ORD_X}|pay_TAMPER`)), env });
assert.equal(r.status, 409); assert.equal((await j(r)).error, 'mismatch');
// a payment of another order cannot be replayed onto this one
addPayment('pay_OTHER', 'order_other', 2000000);
r = await call(pay, { url: '/api/pay/verify', body: verifyBody('pay_OTHER', ORD_X, hmac(KEY_SECRET, `${ORD_X}|pay_OTHER`)), env });
assert.equal(r.status, 409);
// not captured
addPayment('pay_FAIL', ORD_X, 2000000, 'failed');
r = await call(pay, { url: '/api/pay/verify', body: verifyBody('pay_FAIL', ORD_X, hmac(KEY_SECRET, `${ORD_X}|pay_FAIL`)), env });
assert.equal(r.status, 409); assert.equal((await j(r)).error, 'not_captured');
ok('wrong amount, replayed payment of another order and non-captured payment are all refused');

// authorized -> captured by us
addPayment('pay_AUTH', ORD_X, 2000000, 'authorized');
r = await call(pay, { url: '/api/pay/verify', body: verifyBody('pay_AUTH', ORD_X, hmac(KEY_SECRET, `${ORD_X}|pay_AUTH`)), env });
v = await j(r);
assert.equal(r.status, 200); assert.equal(v.status, 'paid'); assert.equal(v.balanceRupees, 0);
assert.ok(rz.calls.some((c) => c[1] === '/payments/pay_AUTH/capture'));
assert.deepEqual((await j(await call(pay, { method: 'GET', url: `/api/pay/status?id=${ID}&k=${K}`, env }))).plans, []);
assert.equal((await call(pay, { url: '/api/pay/order', body: { id: ID, k: K, plan: 'full' }, env })).status, 409);
ok('authorized payment is captured by the server; fully paid request offers no more plans');

// ================= 5. webhook =================
const evt = (event, payload) => JSON.stringify({ event, payload });
const hook = (rawBody, { secret = WH_SECRET, id = 'evt_' + Math.random(), e = env } = {}) =>
  call(pay, { url: '/api/pay/webhook', raw: rawBody, env: e, headers: { 'x-razorpay-signature': hmac(secret, rawBody), 'x-razorpay-event-id': id } });

let env2 = mkEnv();
const rec2 = await j(await staff(env2, 'create', { name: 'Sita', phone: '9123456780', total: 10000 }));
const ID2 = rec2.request.id, K2 = new URL(rec2.request.url).searchParams.get('k');
const O2 = (await j(await call(pay, { url: '/api/pay/order', body: { id: ID2, k: K2, plan: 'full' }, env: env2 }))).orderId;
addPayment('pay_W1', O2, 1000000);
const body1 = evt('payment.captured', { payment: { entity: { ...rz.payments.pay_W1 } } });
assert.equal((await call(pay, { url: '/api/pay/webhook', raw: body1, env: env2, headers: { 'x-razorpay-signature': 'bad' } })).status, 401);
assert.equal((await call(pay, { url: '/api/pay/webhook', raw: body1, env: mkEnv({ RAZORPAY_WEBHOOK_SECRET: '' }) })).status, 503);
r = await hook(body1, { id: 'evt_1', e: env2 });
assert.equal((await j(r)).result, 'payment');
let s2 = await j(await call(pay, { method: 'GET', url: `/api/pay/status?id=${ID2}&k=${K2}`, env: env2 }));
assert.equal(s2.status, 'paid'); assert.equal(s2.payments.length, 1);
r = await hook(body1, { id: 'evt_1', e: env2 });
assert.equal((await j(r)).duplicate, true);
r = await hook(body1, { id: 'evt_2', e: env2 }); // a retry with a new event id: still recorded once
assert.equal((await j(r)).result, 'already_recorded');
s2 = await j(await call(pay, { method: 'GET', url: `/api/pay/status?id=${ID2}&k=${K2}`, env: env2 }));
assert.equal(s2.payments.length, 1);
ok('webhook: signature required, records a payment the customer never confirmed, ignores duplicates and retries');

// failure + unknown reference + unknown event
r = await hook(evt('payment.failed', { payment: { entity: { id: 'pay_F1', order_id: O2, amount: 1000000, status: 'failed', method: 'card', error_code: 'BAD_REQUEST_ERROR', error_description: 'Card declined', notes: [] } } }), { e: env2 });
assert.equal((await j(r)).result, 'failure');
assert.equal(JSON.parse(await env2.PH_KV.get(`pay:${ID2}`)).failures[0].reason, 'Card declined');
r = await hook(evt('payment.captured', { payment: { entity: { id: 'pay_X', order_id: 'order_unknown', amount: 100, status: 'captured', notes: [] } } }), { e: env2 });
assert.equal(r.status, 200); assert.equal((await j(r)).result, 'ignored');
r = await hook(evt('something.else', {}), { e: env2 });
assert.equal(r.status, 200);
ok('webhook: failed payments are logged; payments of other products and unknown events answer 200');

// payment link payment (no order of ours; found through notes, empty-notes array on the payment)
let env3 = mkEnv();
const rec3 = await j(await staff(env3, 'create', { name: 'Anil', phone: '9000011111', total: 8000 }));
const ID3 = rec3.request.id;
r = await staff(env3, 'link', { id: ID3, plan: 'advance' });
const lk = await j(r);
assert.equal(r.status, 200); assert.match(lk.url, /^https:\/\/rzp\.io\//);
assert.equal(rz.calls.at(-1)[2].amount, 160000); assert.equal(rz.calls.at(-1)[2].notes.pay_id, ID3);
addPayment('pay_LINK', 'order_linkorder', 160000);
r = await hook(evt('payment_link.paid', { payment: { entity: { ...rz.payments.pay_LINK, notes: [] } }, payment_link: { entity: { reference_id: `${ID3}-L1`, notes: { pay_id: ID3 } } } }), { e: env3 });
assert.equal((await j(r)).result, 'payment');
assert.equal(JSON.parse(await env3.PH_KV.get(`pay:${ID3}`)).status, 'partial');
ok('Razorpay Payment Link flow: created for the exact advance, recorded by the webhook');

// authorized via webhook is captured
let env4 = mkEnv();
const rec4 = await j(await staff(env4, 'create', { name: 'Mani', phone: '9000022222', total: 12000 }));
const ID4 = rec4.request.id, K4 = new URL(rec4.request.url).searchParams.get('k');
const O4 = (await j(await call(pay, { url: '/api/pay/order', body: { id: ID4, k: K4, plan: 'full' }, env: env4 }))).orderId;
addPayment('pay_A4', O4, 1200000, 'authorized');
r = await hook(evt('payment.authorized', { payment: { entity: { ...rz.payments.pay_A4 } } }), { e: env4 });
assert.equal((await j(r)).result, 'payment');
ok('webhook captures an authorized payment and records it');

// ================= 6. refunds =================
r = await staff(env, 'refund', { id: ID, paymentId: PAY1, amount: 6000 });
assert.equal(r.status, 422);
r = await staff(env, 'refund', { id: ID, paymentId: PAY1, amount: 2000, reason: 'date moved' });
let rf = await j(r);
assert.equal(r.status, 200); assert.equal(rf.request.refundedRupees, 2000); assert.equal(rf.request.status, 'partial');
assert.equal(rz.calls.at(-1)[2].amount, 200000);
r = await staff(env, 'refund', { id: ID, paymentId: PAY1 }); // the rest of that payment
rf = await j(r);
assert.equal(rf.request.refundedRupees, 5000);
assert.equal((await staff(env, 'refund', { id: ID, paymentId: PAY1 })).status, 422, 'nothing left to refund');
// webhook marks the refund processed
const refundId = JSON.parse(await env.PH_KV.get(`pay:${ID}`)).refunds[0].id;
r = await hook(evt('refund.processed', { refund: { entity: { id: refundId, payment_id: PAY1, amount: 200000, status: 'processed', notes: [] } } }));
assert.equal((await j(r)).result, 'refund');
assert.equal(JSON.parse(await env.PH_KV.get(`pay:${ID}`)).refunds[0].status, 'processed');
ok('refunds: cannot exceed the payment, partial then rest, webhook confirms');

// ================= 7. cancel / expiry =================
const rec5 = await j(await staff(env, 'create', { name: 'Kiran', phone: '9000033333', total: 6000 }));
const ID5 = rec5.request.id, K5 = new URL(rec5.request.url).searchParams.get('k');
assert.equal((await staff(env, 'cancel', { id: ID5 })).status, 200);
assert.equal((await call(pay, { url: '/api/pay/order', body: { id: ID5, k: K5, plan: 'full' }, env })).status, 410);
const rec6 = await j(await staff(env, 'create', { name: 'Hari', phone: '9000044444', total: 6000 }));
const ID6 = rec6.request.id, K6 = new URL(rec6.request.url).searchParams.get('k');
const stored = JSON.parse(await env.PH_KV.get(`pay:${ID6}`)); stored.expiresAt = '2020-01-01T00:00:00.000Z';
await env.PH_KV.put(`pay:${ID6}`, JSON.stringify(stored));
assert.equal((await call(pay, { url: '/api/pay/order', body: { id: ID6, k: K6, plan: 'full' }, env })).status, 410);
assert.equal((await j(await call(pay, { method: 'GET', url: `/api/pay/status?id=${ID6}&k=${K6}`, env }))).expired, true);
ok('cancelled and expired requests accept no new order');

// ================= 8. redirect callback =================
let env7 = mkEnv();
const rec7 = await j(await staff(env7, 'create', { name: 'Latha', phone: '9000055555', total: 9000 }));
const ID7 = rec7.request.id, K7 = new URL(rec7.request.url).searchParams.get('k');
const O7 = (await j(await call(pay, { url: '/api/pay/order', body: { id: ID7, k: K7, plan: 'advance' }, env: env7 }))).orderId;
addPayment('pay_CB', O7, 180000);
const fd = (o) => { const f = new FormData(); for (const [k, val] of Object.entries(o)) f.set(k, val); return f; };
r = await call(pay, { url: '/api/pay/callback', form: fd({ razorpay_order_id: O7, razorpay_payment_id: 'pay_CB', razorpay_signature: hmac(KEY_SECRET, `${O7}|pay_CB`) }), env: env7, headers: { origin: 'https://api.razorpay.com' } });
assert.equal(r.status, 303); assert.match(r.headers.get('location'), new RegExp(`^/pay/\\?id=${ID7}&k=${K7}&done=1$`));
assert.equal(JSON.parse(await env7.PH_KV.get(`pay:${ID7}`)).paidPaise, 180000);
r = await call(pay, { url: '/api/pay/callback', form: fd({ razorpay_order_id: O7, razorpay_payment_id: 'pay_CB', razorpay_signature: 'forged' }), env: env7 });
assert.match(r.headers.get('location'), /failed=1$/);
r = await call(pay, { url: '/api/pay/callback', form: fd({ razorpay_order_id: 'order_none', razorpay_payment_id: 'p', razorpay_signature: 's' }), env: env7 });
assert.equal(r.headers.get('location'), '/pay/?e=1');
ok('redirect-mode callback: valid signature records and redirects with the key; forged or unknown never records');

// ================= 9. not configured never 500 =================
for (const e of [mkEnv({ RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '' }), { STAFF_TOKEN: 'x' }]) {
  r = await call(pay, { url: '/api/pay/order', body: { id: ID, k: K, plan: 'advance' }, env: e });
  assert.equal(r.status, 503);
}
r = await call(pay, { method: 'GET', url: `/api/pay/status?id=${ID}&k=${K}`, env: { STAFF_TOKEN: 'x' } });
assert.equal(r.status, 503);
ok('missing keys or KV answer 503 (no 500s)');

// ================= 10. pure helpers =================
const c = lib.cfg({});
const rec = lib.newRecord({ id: 'PAY-AAAAAA', name: 'T', phone: '9999999999', totalRupees: 1000, advancePct: 20, expiryDays: 7 });
assert.deepEqual(lib.plansFor(rec, c).map((p) => [p.key, p.paise]), [['advance', 50000], ['full', 100000]], 'minimum advance of 500 applies');
rec.totalRupees = 0; const tiny = lib.newRecord({ id: 'PAY-BBBBBB', name: 'T', phone: '9999999999', totalRupees: 500, advancePct: 20, expiryDays: 7 });
assert.deepEqual(lib.plansFor(tiny, c).map((p) => p.key), ['full'], 'when the minimum advance equals the total only full is offered');
assert.equal(lib.hmacHex.length, 2);
assert.equal(await lib.hmacHex('k', 'm'), hmac('k', 'm'));
ok('plan maths: minimum advance, tiny quotes, HMAC helper matches Node crypto');

// ================= 11. lead de-duplication (offline replay) =================
const lenv = { PH_KV: new KV() };
const leadReq = (b) => lead.onRequestPost({ request: new Request('https://www.packershub.in/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }), env: lenv, waitUntil() {} });
const L = { name: 'Ravi Kumar', phone: '9876543210', from: 'Nellore, Andhra Pradesh', to: 'Hyderabad, Telangana', type: '2 BHK', cid: 'a1b2c3d4-e5f6' };
const l1 = await j(await leadReq(L));
const l2 = await j(await leadReq(L));
assert.equal(l1.ok, true); assert.equal(l2.id, l1.id); assert.equal(l2.duplicate, true);
assert.equal((await lenv.PH_KV.list({ prefix: 'lead:' })).keys.length, 1, 'only one lead stored');
ok('the same offline-saved request sent twice creates one lead');

console.log(`\n${n} payment checks passed.`);

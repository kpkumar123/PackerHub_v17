// Checks the API routing of src/server/router.js (the code behind src/worker.ts) in plain Node: no build, no network.
import assert from 'node:assert/strict';
const { match, dispatch, handleApi } = await import('../src/server/router.js');

const kv = () => ({ get: async () => null, put: async () => {}, delete: async () => {}, list: async () => ({ keys: [] }) });
const ctx = () => { const q = []; return { q, waitUntil: (p) => q.push(p) }; };
const call = (path, init, env = {}) => handleApi(new Request('https://www.packershub.in' + path, init), env, ctx());
const body = async (r) => ({ status: r.status, json: await r.json() });
let n = 0;
const ok = (name) => { n++; console.log('  ok', name); };

// matching
assert.deepEqual(match('/api/lead').params, {}); assert.equal(match('/api/lead/x'), null);
assert.deepEqual(match('/api/pay/status').params, { action: ['status'] });
assert.deepEqual(match('/api/pay').params, { action: [] });
assert.deepEqual(match('/api/admin/files/a/b').params, { path: ['files', 'a', 'b'] });
assert.deepEqual(match('/api/survey').params, {}); assert.deepEqual(match('/api/voice/respond').params, { action: ['respond'] }); assert.equal(match('/api/survey/x'), null);
assert.equal(match('/api/nope'), null); assert.equal(match('/pricing'), null); assert.equal(match('/api'), null);
assert.equal(match('/api/constructor'), null); assert.equal(match('/api/__proto__'), null);
ok('URL matching: single, catch-all, trailing slash, unknown, prototype names');

// dispatch rule and waitUntil
{
  const c = ctx(); let seen;
  const mod = { onRequestPost: ({ waitUntil }) => { waitUntil(Promise.resolve(1)); seen = 'post'; return new Response('p'); }, onRequest: () => new Response('any', { status: 405 }) };
  assert.equal((await dispatch(mod, new Request('https://x/api', { method: 'POST' }), {}, c)).status, 200);
  assert.equal(seen, 'post'); assert.equal(c.q.length, 1);
  assert.equal((await dispatch(mod, new Request('https://x/api'), {}, c)).status, 405);
  assert.equal((await dispatch({}, new Request('https://x/api'), {}, c)).status, 405);
}
ok('method-specific handler wins over onRequest; waitUntil reaches the Worker context');

let r = await body(await call('/api/health', {}, { PH_KV: kv() }));
assert.equal(r.status, 200); assert.equal(r.json.status, 'Edge Active'); assert.equal(r.json.kv, true);
r = await body(await call('/api/health/', {}, {})); assert.equal(r.json.kv, false);
ok('/api/health: KV flag, trailing slash');

r = await body(await call('/api/nope')); assert.equal(r.status, 404); assert.equal(r.json.error, 'not_found');
r = await body(await call('/api/lead')); assert.equal(r.status, 405);
r = await body(await call('/api/lead', { method: 'POST', body: 'not json' })); assert.equal(r.status, 400); assert.equal(r.json.error, 'bad_json');
r = await body(await call('/api/lead/', { method: 'POST', body: '{}' })); assert.equal(r.status, 422); // trailing slash tolerated
r = await body(await call('/api/lead/extra', { method: 'POST', body: '{}' })); assert.equal(r.status, 404);
r = await body(await call('/api/lead', { method: 'POST', body: '{}' })); assert.equal(r.status, 422);
r = await body(await call('/api/lead', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}' })); assert.equal(r.status, 403);
ok('lead: 404 / 405 / bad JSON 400 / invalid 422 / cross-site 403');

r = await body(await call('/api/chat', { method: 'POST', body: '{"message":"hi"}' })); assert.equal(r.status, 503);
ok('chat without ANTHROPIC_API_KEY answers 503 (site falls back to built-in rules)');

// catch-all routes get their params
const env = { PH_KV: kv(), STAFF_TOKEN: 'secret-token' };
r = await body(await call('/api/staff/bookings', { headers: { 'x-staff-token': 'wrong' } }, env)); assert.equal(r.status, 401);
r = await body(await call('/api/staff/bookings', { headers: { 'x-staff-token': 'secret-token' } }, env)); assert.equal(r.status, 200); assert.deepEqual(r.json, { bookings: [] });
r = await body(await call('/api/staff/leads', { headers: { 'x-staff-token': 'secret-token' } }, env)); assert.deepEqual(r.json, { leads: [] });
r = await body(await call('/api/staff/bookings', {}, {})); assert.equal(r.status, 503);
ok('staff: action segment reaches the handler; wrong token 401; unconfigured 503');

r = await body(await call('/api/pay/status?id=bad', {}, { PH_KV: kv() })); assert.equal(r.status, 404);
r = await body(await call('/api/pay/status?id=PAY-ABCDEF', {}, {})); assert.equal(r.status, 503);
r = await body(await call('/api/pay/webhook', { method: 'POST', body: '{}' }, { PH_KV: kv() })); assert.ok([400, 401, 403, 503].includes(r.status), 'webhook without secret must not succeed: ' + r.status);
ok('pay: status + webhook reach the payment handler; nothing succeeds without keys');

r = await body(await call('/api/admin/list', {}, {})); assert.equal(r.status, 503);
r = await body(await call('/api/track/status', {}, { PH_KV: kv() })); assert.ok(r.status >= 400 && r.status < 500, 'track: ' + r.status);
ok('admin unconfigured 503; track reachable');

r = await body(await call('/api/survey', {}, {})); assert.deepEqual(r.json, { enabled: false });
r = await body(await call('/api/survey', { method: 'POST', body: '{}' }, {})); assert.equal(r.status, 503);
r = await call('/api/voice/incoming', { method: 'POST', body: 'CallSid=CA1' }, {}); assert.equal(r.status, 200); assert.match(await r.text(), /<Response>/);
r = await call('/api/voice/incoming', { method: 'POST', body: 'CallSid=CA1' }, { TWILIO_AUTH_TOKEN: 'x', ANTHROPIC_API_KEY: 'y', PH_KV: kv() }); assert.equal(r.status, 403);
ok('survey and voice routes: reachable, unconfigured answers safely, unsigned Twilio call refused');

console.log(`\nWorker routing: ${n} groups passed.`);

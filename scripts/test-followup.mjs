// Checks the automatic WhatsApp follow-up (src/server/lib/followup.js) in plain Node with a fake KV and a fake WhatsApp API: npm run test:followup
import assert from 'node:assert/strict';
const { planSteps, withinSendHours, runFollowups } = await import('../src/server/lib/followup.js');
let n = 0;
const ok = (name) => { n++; console.log('  ok', name); };
const H = 3600e3;
// 12:00 India time on a fixed day (06:30 UTC): inside the sending hours
const noon = Date.parse('2026-12-07T06:30:00Z');

const fakeKV = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { m, get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); },
    list: async ({ prefix = '' } = {}) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) };
};
const lead = (id, ageH, over = {}) => {
  const at = new Date(noon - ageH * H).toISOString();
  return { id, at, status: 'new', lead: { name: 'Ravi', phone: '9876543210', from: 'Nellore', to: 'Chennai' }, ...over };
};
const env = (kv, extra = {}) => ({ PH_KV: kv, WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_ID: 'p', WA_TEMPLATE_FOLLOWUP_4H: 'fu4', WA_TEMPLATE_FOLLOWUP_24H: 'fu24', WA_TEMPLATE_FOLLOWUP_72H: 'fu72', ...extra });
const sent = [];
globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true }; };

// hours
assert.equal(withinSendHours(Date.parse('2026-12-07T06:30:00Z')), true);   // 12:00 IST
assert.equal(withinSendHours(Date.parse('2026-12-07T16:00:00Z')), false);  // 21:30 IST
assert.equal(withinSendHours(Date.parse('2026-12-07T01:00:00Z')), false);  // 06:30 IST
assert.equal(withinSendHours(Date.parse('2026-12-07T02:30:00Z')), true);   // 08:00 IST
ok('sending window is 08:00 to 21:00 India time');

// planning
const e = env(null);
assert.equal(planSteps(lead('PH-AAAAAA', 2), noon, e).send, null);
assert.equal(planSteps(lead('PH-AAAAAA', 5), noon, e).send.key, 'h4');
{ const p = planSteps(lead('PH-AAAAAA', 25), noon, e); assert.equal(p.send.key, 'h24'); assert.deepEqual(p.skip, ['h4']); }
assert.equal(planSteps(lead('PH-AAAAAA', 5, { followup: { h4: 'x' } }), noon, e).send, null);
assert.equal(planSteps(lead('PH-AAAAAA', 5), noon, { ...e, WA_TEMPLATE_FOLLOWUP_4H: '' }).send, null); // template not set = step off
{ const p = planSteps(lead('PH-AAAAAA', 5 + 40), noon, e); assert.equal(p.send.key, 'h24'); } // 45h: 24h step is 21h late, still sent
{ const p = planSteps(lead('PH-AAAAAA', 24 + 40), noon, e); assert.equal(p.send, null); assert.ok(p.skip.includes('h24') || p.skip.includes('h4')); }
ok('planning: right step, older steps skipped, step off without a template, too-late step dropped');

// nothing happens when WhatsApp or the templates are not configured
{ const kv = fakeKV({ 'leadid:PH-AAAAAA': JSON.stringify(lead('PH-AAAAAA', 5)) });
  assert.equal((await runFollowups({ PH_KV: kv }, noon)).off, true);
  assert.equal((await runFollowups({ PH_KV: kv, WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_ID: 'p' }, noon)).off, true); }
assert.equal(sent.length, 0);
ok('does nothing without WhatsApp keys or follow-up templates');

// quiet hours
{ const kv = fakeKV({ 'leadid:PH-AAAAAA': JSON.stringify(lead('PH-AAAAAA', 5)) });
  const r = await runFollowups(env(kv), Date.parse('2026-12-07T17:00:00Z')); assert.equal(r.quiet, true); }
assert.equal(sent.length, 0);
ok('no message at night');

// sends once, records it, never twice
{ const rec = lead('PH-BBBBBB', 5);
  const kv = fakeKV({ 'leadid:PH-BBBBBB': JSON.stringify(rec), [`lead:${rec.at}:PH-BBBBBB`]: JSON.stringify(rec) });
  let r = await runFollowups(env(kv), noon);
  assert.equal(r.sent, 1); assert.equal(sent.length, 1);
  assert.equal(sent[0].template.name, 'fu4'); assert.equal(sent[0].to, '919876543210');
  assert.deepEqual(sent[0].template.components[0].parameters.map((p) => p.text), ['Ravi', 'Nellore', 'Chennai', 'PH-BBBBBB']);
  const saved = JSON.parse(kv.m.get('leadid:PH-BBBBBB')); assert.ok(saved.followup.h4);
  assert.ok(JSON.parse(kv.m.get(`lead:${rec.at}:PH-BBBBBB`)).followup.h4);
  r = await runFollowups(env(kv), noon); assert.equal(r.sent, 0); assert.equal(sent.length, 1); }
ok('sends the 4-hour step once and stores it on both lead keys');

// stops: accepted / contacted lead, opted out, customer wrote
for (const [name, rec, extra] of [
  ['accepted lead', lead('PH-CCCCCC', 5, { status: 'accepted' }), {}],
  ['contacted lead', lead('PH-CCCCCD', 5, { status: 'contacted' }), {}],
  ['STOP', lead('PH-CCCCCE', 5), { 'wastop:919876543210': '1' }],
  ['customer wrote after the enquiry', lead('PH-CCCCCF', 5), { 'wareplied:919876543210': String(noon - H) }],
]) {
  const before = sent.length;
  const kv = fakeKV({ [`leadid:${rec.id}`]: JSON.stringify(rec), ...extra });
  await runFollowups(env(kv), noon);
  assert.equal(sent.length, before, name);
}
ok('stops for accepted/contacted leads, STOP, and a customer who wrote');

// a customer message from before the enquiry does not block it
{ const rec = lead('PH-DDDDDD', 5);
  const kv = fakeKV({ 'leadid:PH-DDDDDD': JSON.stringify(rec), 'wareplied:919876543210': String(noon - 30 * H) });
  const before = sent.length; await runFollowups(env(kv), noon); assert.equal(sent.length, before + 1); }
ok('an older customer message does not block the follow-up');

// WhatsApp rejects the template: not retried every hour
{ const rec = lead('PH-EEEEEE', 5); const kv = fakeKV({ 'leadid:PH-EEEEEE': JSON.stringify(rec) });
  globalThis.fetch = async () => ({ ok: false, status: 400 });
  let r = await runFollowups(env(kv), noon); assert.equal(r.failed, 1);
  assert.match(JSON.parse(kv.m.get('leadid:PH-EEEEEE')).followup.h4, /^failed/);
  r = await runFollowups(env(kv), noon); assert.equal(r.failed, 0); }
ok('a rejected template is recorded and not retried');

// cap per run
{ globalThis.fetch = async (u, i) => { sent.push(JSON.parse(i.body)); return { ok: true }; };
  const init = {}; for (let i = 0; i < 60; i++) { const id = `PH-ZZ${String(i).padStart(4, '0').replace(/0/g, 'A').replace(/1/g, 'B')}`; init[`leadid:${id}`] = JSON.stringify(lead(id, 5)); }
  const kv = fakeKV(init); const r = await runFollowups(env(kv), noon); assert.equal(r.sent, 40); }
ok('at most 40 messages per run');

// staff can stop the follow-ups of a lead
{ const { handleApi } = await import('../src/server/router.js');
  const rec = lead('PH-FFFFFF', 5);
  const kv = fakeKV({ 'leadid:PH-FFFFFF': JSON.stringify(rec), [`lead:${rec.at}:PH-FFFFFF`]: JSON.stringify(rec) });
  const E = { PH_KV: kv, STAFF_TOKEN: 'secret-token-1234' };
  const call = (body, token = 'secret-token-1234') => handleApi(new Request('https://www.packershub.in/api/staff/leadstatus', { method: 'POST', headers: { 'x-staff-token': token }, body: JSON.stringify(body) }), E, { waitUntil() {} });
  assert.equal((await call({ id: 'PH-FFFFFF', status: 'contacted' }, 'wrong')).status, 401);
  assert.equal((await call({ id: 'PH-FFFFFF', status: 'nope' })).status, 400);
  assert.equal((await call({ id: 'PH-GGGGGG', status: 'lost' })).status, 404);
  assert.equal((await call({ id: 'PH-FFFFFF', status: 'contacted' })).status, 200);
  assert.equal(JSON.parse(kv.m.get('leadid:PH-FFFFFF')).status, 'contacted');
  assert.equal(JSON.parse(kv.m.get(`lead:${rec.at}:PH-FFFFFF`)).status, 'contacted');
  const before = sent.length; await runFollowups(env(kv), noon); assert.equal(sent.length, before); }
ok('staff lead status: token check, validation, both keys updated, follow-ups stop');

console.log(`test-followup: ${n} groups passed`);

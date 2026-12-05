// Automatic WhatsApp follow-up for new enquiries. Runs from the hourly Cron Trigger (src/worker.ts > scheduled).
//
// Rules (so a customer is never pestered):
//   - Three optional steps, 4 hours, 24 hours and 72 hours after the enquiry. A step is sent only when its approved WhatsApp
//     template name is set (WA_TEMPLATE_FOLLOWUP_4H / _24H / _72H). No template name = that step is off.
//   - Only enquiries still in status "new" are followed up. Once a mover accepts the lead, or staff mark it contacted, booked or
//     lost (POST /api/staff/leadstatus), the follow-ups stop.
//   - Stops when the customer has written to the WhatsApp number after the enquiry, or has sent STOP (see api/whatsapp.js).
//   - Nothing is sent between 9 pm and 8 am India time; the next hourly run picks it up.
//   - Only the latest due step is sent. If the Worker was down and two steps are overdue, the older one is skipped, not sent late.
//   - A step more than 36 hours overdue is skipped.
//   - At most 40 messages per run.
// Template body: "Hello {{1}}, we are following up on your move from {{2}} to {{3}} (request {{4}}). ..."  (same 4 values as the welcome template)
import { sendTemplate, waReady, waNumber } from './whatsapp.js';

export const STEPS = [
  { key: 'h4', afterH: 4, env: 'WA_TEMPLATE_FOLLOWUP_4H' },
  { key: 'h24', afterH: 24, env: 'WA_TEMPLATE_FOLLOWUP_24H' },
  { key: 'h72', afterH: 72, env: 'WA_TEMPLATE_FOLLOWUP_72H' },
];
const HOUR = 3600e3;
const LATE_LIMIT_H = 36;
const MAX_PER_RUN = 40;
const TTL = 60 * 86400;

/** True between 08:00 and 20:59 India time (IST is UTC+5:30, no daylight saving). */
export const withinSendHours = (now = Date.now()) => {
  const h = new Date(now + 5.5 * HOUR).getUTCHours();
  return h >= 8 && h < 21;
};

/** Which step to send for a lead of this age, and which older steps to mark skipped. Pure, so it is unit-tested. */
export function planSteps(rec, now, env) {
  const age = (now - Date.parse(rec.at)) / HOUR;
  const done = rec.followup || {};
  const due = STEPS.filter((s) => age >= s.afterH && !done[s.key]);
  if (!due.length) return { send: null, skip: [] };
  const latest = due[due.length - 1];
  const skip = due.slice(0, -1).map((s) => s.key);
  const tooLate = age - latest.afterH > LATE_LIMIT_H;
  const template = env[latest.env];
  if (tooLate) return { send: null, skip: [...skip, latest.key] };
  if (!template) return { send: null, skip };
  return { send: { key: latest.key, template }, skip };
}

async function persist(env, rec) {
  const body = JSON.stringify(rec);
  await env.PH_KV.put(`leadid:${rec.id}`, body, { expirationTtl: TTL });
  await env.PH_KV.put(`lead:${rec.at}:${rec.id}`, body, { expirationTtl: TTL });
}

/** One pass over the stored leads. Returns counts for the logs. */
export async function runFollowups(env, now = Date.now()) {
  const out = { checked: 0, sent: 0, skipped: 0, failed: 0 };
  if (!env.PH_KV || !waReady(env)) return { ...out, off: true };
  if (!STEPS.some((s) => env[s.env])) return { ...out, off: true };
  if (!withinSendHours(now)) return { ...out, quiet: true };

  let cursor;
  do {
    const page = await env.PH_KV.list({ prefix: 'leadid:', limit: 200, cursor });
    for (const k of page.keys) {
      if (out.sent >= MAX_PER_RUN) return out;
      const raw = await env.PH_KV.get(k.name);
      if (!raw) continue;
      let rec;
      try { rec = JSON.parse(raw); } catch { continue; }
      out.checked++;
      if (!rec || rec.status !== 'new' || !rec.lead?.phone || !rec.at) continue;
      const age = (now - Date.parse(rec.at)) / HOUR;
      if (!(age >= STEPS[0].afterH)) continue;

      const plan = planSteps(rec, now, env);
      if (!plan.send && !plan.skip.length) continue;

      const to = waNumber(rec.lead.phone);
      rec.followup = { ...(rec.followup || {}) };
      for (const s of plan.skip) { rec.followup[s] = 'skipped'; out.skipped++; }

      if (plan.send) {
        // The customer opted out, or wrote to us after the enquiry: no more automatic messages for this lead.
        const stop = await env.PH_KV.get(`wastop:${to}`);
        const wrote = await env.PH_KV.get(`wareplied:${to}`);
        const wroteAt = wrote ? Number(wrote) : 0;
        if (stop || wroteAt > Date.parse(rec.at)) {
          for (const s of STEPS) if (!rec.followup[s.key]) rec.followup[s.key] = stop ? 'stopped' : 'replied';
          out.skipped++;
        } else {
          const r = await sendTemplate(env, to, plan.send.template, [rec.lead.name, rec.lead.from, rec.lead.to, rec.id]);
          if (r.ok) { rec.followup[plan.send.key] = new Date(now).toISOString(); out.sent++; }
          else {
            // A network error is retried on the next run; any answer from Meta (wrong template, bad number) is not retried.
            out.failed++;
            if (r.reason !== 'network') rec.followup[plan.send.key] = `failed:${r.reason}`;
          }
        }
      }
      await persist(env, rec);
    }
    cursor = page.list_complete === false ? page.cursor : undefined;
  } while (cursor);
  return out;
}

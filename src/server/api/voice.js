// AI phone agent webhooks (Twilio Programmable Voice).   POST /api/voice/<incoming | language | respond | status>
// Setup (10 minutes, no code): docs/VOICE-AGENT-SETUP.md. Engine and prompt: src/server/lib/voice.js.
//
//   Twilio number > "A call comes in"        POST https://www.packershub.in/api/voice/incoming
//   Twilio number > "Call status changes"    POST https://www.packershub.in/api/voice/status
//
// Safe by default:
//   - Every request is checked with Twilio's signature. Without TWILIO_AUTH_TOKEN nothing is trusted.
//   - Until TWILIO_AUTH_TOKEN, ANTHROPIC_API_KEY and the KV binding are all set, a call is simply passed to TEAM_PHONE (or answered with a
//     callback message). The agent never answers half-configured.
//   - A call is always recorded exactly once: a full lead goes through the normal /api/lead pipeline (WhatsApp, mover routing, KV, staff desk);
//     a partial one is stored as a callback request and the owner is alerted on WhatsApp.
import { json, newId, clean } from '../lib/http.js';
import { sendTemplate } from '../lib/whatsapp.js';
import { onRequestPost as createLead } from './lead.js';
import {
  VOICE_LANGUAGES, DEFAULT_LANG, langByDigit, langByCode, line, say, listen, dial, twiml, formParams, validTwilio, voiceReady, teamPhone,
  newState, getState, putState, dropState, think, mergeLead, enough, callerText, callNote,
} from '../lib/voice.js';

const MAX_USER_TURNS = 10; // after this many caller sentences the agent wraps up instead of looping
const MAX_SILENT = 2; // consecutive silent turns before the call is handed over

const EN = VOICE_LANGUAGES[0];
const TE = VOICE_LANGUAGES[1];

/** Plain TwiML used while the agent is not (fully) configured: ring the team, or take a message. */
function fallback(env, p) {
  const team = teamPhone(env);
  if (team) {
    return twiml(say('Thank you for calling PackersHub. Please hold while we connect you.', EN) + say('PackersHub కు కాల్ చేసినందుకు ధన్యవాదాలు. దయచేసి ఉండండి.', TE) + dial(team, p.To));
  }
  return twiml(say('Thank you for calling PackersHub. Our team will call you back shortly. You can also message us on WhatsApp.', EN) + say('ధన్యవాదాలు. మా టీమ్ త్వరలో మీకు తిరిగి కాల్ చేస్తుంది.', TE) + '<Hangup/>');
}

/** A call that did not turn into a full lead: keep it as a callback request the staff desk shows, and alert the owner. */
async function storeCallback(env, state) {
  const id = newId();
  const at = new Date().toISOString();
  const l = state.lead;
  const phone = l.phone || clean(state.from, 20);
  const lead = {
    name: l.name || '', phone, from: l.from || '', to: l.to || '', type: l.type || '', date: l.date || '', note: callNote(state),
    area: '', page: '', source: 'voice-callback',
  };
  const record = { id, at, lead, routed: [], status: 'callback', results: {} };
  try {
    await env.PH_KV.put(`lead:${at}:${id}`, JSON.stringify(record), { expirationTtl: 60 * 86400 });
    await env.PH_KV.put(`leadid:${id}`, JSON.stringify(record), { expirationTtl: 60 * 86400 });
  } catch { /* the alert below is the second chance */ }
  if (env.OWNER_NOTIFY_WHATSAPP) {
    await sendTemplate(env, env.OWNER_NOTIFY_WHATSAPP, env.WA_TEMPLATE_OWNER || 'packershub_owner_alert', [
      id, lead.name || 'Caller', phone || 'unknown', lead.from && lead.to ? `${lead.from} to ${lead.to}` : 'route not given', lead.type || 'type not given', `Phone call, call back. ${lead.note}`,
    ]);
  }
  return 'callback';
}

/** Record the call once. Returns 'lead' or 'callback'. Marks the state so the status webhook does not record it again. */
async function recordCall(env, state, origin, waitUntil) {
  state.logged = true;
  await putState(env, state);
  const l = state.lead;
  if (enough(l)) {
    const req = new Request(`${origin}/api/lead`, {
      method: 'POST',
      // A per-caller key keeps the website's per-IP lead limit from being shared by every phone lead.
      headers: { 'content-type': 'application/json', 'CF-Connecting-IP': `voice-${l.phone}` },
      body: JSON.stringify({ name: l.name, phone: l.phone, from: l.from, to: l.to, type: l.type || 'Other', date: l.date || '', note: callNote(state), source: 'voice', cid: state.sid }),
    });
    try {
      const res = await createLead({ request: req, env, waitUntil });
      if (res.status === 200) return 'lead';
    } catch { /* fall through to the callback record */ }
  }
  return storeCallback(env, state);
}

/** Pass the call to a person (or take a message) after recording it in the background. */
function handOff(env, state, p, origin, waitUntil, lang, spoken) {
  const job = recordCall(env, state, origin, waitUntil);
  waitUntil(job);
  const team = teamPhone(env);
  return team
    ? twiml(say(spoken || line('connecting', lang), lang) + dial(team, p.To))
    : twiml(say(spoken || line('callback', lang), lang) + '<Hangup/>');
}

export async function onRequestPost({ request, env, params, waitUntil }) {
  const action = [].concat(params.action || [])[0];
  const url = new URL(request.url);
  const origin = url.origin;
  const p = await formParams(request);

  if (!voiceReady(env)) return action === 'status' ? new Response('ok') : fallback(env, p);
  if (!(await validTwilio(env, request.url, p, request.headers.get('X-Twilio-Signature')))) return new Response('forbidden', { status: 403 });
  const sid = clean(p.CallSid, 64);
  if (!/^[A-Za-z0-9]{10,64}$/.test(sid)) return new Response('bad call', { status: 400 });

  // 1. Welcome and keypad language menu.
  if (action === 'incoming') {
    const attempt = parseInt(url.searchParams.get('attempt') || '0', 10) || 0;
    if (attempt >= 2) return twiml(`<Redirect method="POST">${origin}/api/voice/language?d=1</Redirect>`); // nobody pressed a key: continue in English
    return twiml(
      say('Welcome to PackersHub, packers and movers.', EN) + say('PackersHub కు స్వాగతం.', TE) +
      `<Gather input="dtmf" numDigits="1" timeout="8" action="${origin}/api/voice/language" method="POST">` +
      say('Please choose your language.', EN) + VOICE_LANGUAGES.map((l) => say(l.menu, l)).join('') +
      '</Gather>' +
      `<Redirect method="POST">${origin}/api/voice/incoming?attempt=${attempt + 1}</Redirect>`
    );
  }

  // 2. Language chosen: store the call, greet, listen.
  if (action === 'language') {
    const digit = p.Digits || url.searchParams.get('d') || '';
    const lang = langByDigit(digit);
    if (!lang) return twiml(`<Redirect method="POST">${origin}/api/voice/incoming?attempt=1</Redirect>`);
    await putState(env, newState(sid, p.From, p.To, lang));
    return twiml(say(lang.greeting, lang) + listen(lang, origin));
  }

  // 3. One caller sentence in, one reply out.
  if (action === 'respond') {
    const state = (await getState(env, sid)) || newState(sid, p.From, p.To, DEFAULT_LANG);
    const lang = langByCode(state.lang);
    const speech = callerText(p.SpeechResult);

    if (!speech) {
      state.silent += 1;
      if (state.silent > MAX_SILENT) return handOff(env, state, p, origin, waitUntil, lang, '');
      await putState(env, state);
      return twiml(say(line('retry', lang), lang) + listen(lang, origin));
    }

    state.silent = 0;
    state.userTurns += 1;
    state.turns.push({ role: 'user', text: speech });
    const out = await think(env, lang, state.turns);
    if (!out) return handOff(env, state, p, origin, waitUntil, lang, ''); // the model is unreachable: a person takes over, nothing is lost
    state.turns.push({ role: 'assistant', text: out.spoken });
    state.lead = mergeLead(state.lead, out.lead);

    if (out.control === 'TRANSFER') return handOff(env, state, p, origin, waitUntil, lang, out.spoken);
    if (out.control === 'END' || state.userTurns >= MAX_USER_TURNS) {
      waitUntil(recordCall(env, state, origin, waitUntil));
      return twiml(say(out.control === 'END' ? out.spoken : line('callback', lang), lang) + '<Hangup/>');
    }
    await putState(env, state);
    return twiml(say(out.spoken, lang) + listen(lang, origin));
  }

  // 4. Call finished (any way). Record it only if nothing was recorded yet.
  if (action === 'status') {
    const state = (await getState(env, sid)) || newState(sid, p.From, p.To, DEFAULT_LANG);
    if (!state.logged) await recordCall(env, state, origin, waitUntil);
    await dropState(env, sid);
    return new Response('ok', { status: 200 });
  }

  return json({ error: 'not_found' }, 404);
}
export const onRequest = () => json({ error: 'method_not_allowed' }, 405);

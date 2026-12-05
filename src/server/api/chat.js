// POST /api/chat  { message, history: [{ who: 'me' | 'bot', text }] }  ->  { reply }
// Powers the website AI chat box. Without ANTHROPIC_API_KEY it answers 503 and the chat box falls back to its built-in rules.
import { json, sameSite, clean, hit, ip } from '../lib/http.js';
import { ask, brainReady } from '../lib/brain.js';
import { localContext, contextPrompt } from '../lib/local-context.js';

export async function onRequestPost({ request, env }) {
  if (!sameSite(request)) return json({ error: 'forbidden' }, 403);
  if (!brainReady(env)) return json({ error: 'not_configured' }, 503);
  if (!(await hit(env, `chat:${ip(request)}`, 40, 3600))) return json({ error: 'slow_down' }, 429);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const message = clean(body.message, 600);
  if (!message) return json({ error: 'empty' }, 400);
  const history = (Array.isArray(body.history) ? body.history : []).slice(-10).map((h) => ({ role: h.who === 'me' ? 'user' : 'assistant', content: clean(h.text, 600) }));
  // Page context: only slugs are accepted, and every fact is looked up server-side (lib/local-context.js).
  const lc = localContext(body.ctx);
  const out = await ask(env, history, message, lc ? contextPrompt(lc) : '');
  if (!out) return json({ error: 'unavailable' }, 502);
  return json({ reply: out.text });
}
export const onRequest = () => json({ error: 'method_not_allowed' }, 405);

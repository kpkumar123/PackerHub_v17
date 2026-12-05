// WhatsApp Cloud API (Meta) sender. Business-started messages must use an approved template; free text works only inside the
// 24-hour window after the customer wrote to the number. Set the variables listed in .env.example to switch this on.
const version = (env) => env.WA_GRAPH_VERSION || 'v21.0';

export const waReady = (env) => Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID);

/** Digits only with country code (10-digit Indian numbers get 91). */
export const waNumber = (n) => {
  const d = String(n || '').replace(/\D/g, '');
  return d.length === 10 ? `91${d}` : d;
};

async function post(env, payload) {
  if (!waReady(env)) return { ok: false, reason: 'not_configured' };
  try {
    const r = await fetch(`https://graph.facebook.com/${version(env)}/${env.WHATSAPP_PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }),
    });
    if (!r.ok) return { ok: false, reason: `http_${r.status}` };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** Template message. `params` fill {{1}}, {{2}}... in the template body, in order. */
export const sendTemplate = (env, to, name, params = []) =>
  name
    ? post(env, {
        to: waNumber(to),
        type: 'template',
        template: {
          name,
          language: { code: env.WA_TEMPLATE_LANG || 'en' },
          components: params.length ? [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: String(t).slice(0, 900) })) }] : [],
        },
      })
    : Promise.resolve({ ok: false, reason: 'no_template' });

/** Free-text message (only valid inside the 24-hour customer window). */
export const sendText = (env, to, body) => post(env, { to: waNumber(to), type: 'text', text: { body: String(body).slice(0, 3800), preview_url: false } });

/** Check Meta's X-Hub-Signature-256 header on a webhook call. */
export async function validSignature(env, rawBody, header) {
  if (!env.WHATSAPP_APP_SECRET) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.WHATSAPP_APP_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const got = String(header || '').replace(/^sha256=/, '');
  let diff = hex.length ^ got.length;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ (got.charCodeAt(i) || 0);
  return diff === 0;
}

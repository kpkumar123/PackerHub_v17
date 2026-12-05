// Shared by the two AI vision endpoints: /api/scan (1 to 4 photos) and /api/survey (frames taken from a walk-through video).
// Both answer with item ids from src/data/items.js only, and the answer is checked against that list before it leaves the server.
import { MODEL } from './brain.js';
import { itemList, itemById } from '../../data/items.js';

export const MAX_B64 = 1_800_000; // about 1.3 MB per picture after the browser shrinks it
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** The catalogue as "id = name" lines for the prompt. */
export const itemMenu = () => itemList.map((i) => `${i.id} = ${i.name}`).join('\n');

export const goodImage = (im) =>
  Boolean(im) && IMAGE_TYPES.includes(im.media_type) && typeof im.data === 'string' && im.data.length <= MAX_B64 && /^[A-Za-z0-9+/=]+$/.test(im.data);

/**
 * Send pictures plus a prompt to the Anthropic Messages API and parse the JSON object in the answer.
 * Returns { parsed } or { error: 'unavailable' | 'unreadable' }.
 */
export async function askVision(env, images, prompt, { maxTokens = 1200, timeoutMs = 50000 } = {}) {
  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model: MODEL(env),
        max_tokens: maxTokens,
        messages: [{ role: 'user', content: [...images.map((im) => ({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })), { type: 'text', text: prompt }] }],
      }),
    });
  } catch {
    return { error: 'unavailable' };
  }
  if (!res.ok) return { error: 'unavailable' };
  let text = '';
  try {
    const j = await res.json();
    text = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  } catch {
    return { error: 'unavailable' };
  }
  try {
    return { parsed: JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) };
  } catch {
    return { error: 'unreadable' };
  }
}

/** Keep only known item ids, whole quantities from 1 to 30, merged per id. */
export function countItems(list) {
  const seen = {};
  for (const it of Array.isArray(list) ? list : []) {
    const id = String(it?.id || '');
    const qty = Math.round(Number(it?.qty));
    if (itemById[id] && qty >= 1) seen[id] = Math.min(30, (seen[id] || 0) + qty);
  }
  return Object.entries(seen).map(([id, qty]) => ({ id, qty }));
}

/** Short plain strings only (room names, unlisted items): control characters removed, length capped. */
export const shortList = (list, max, len) =>
  (Array.isArray(list) ? list : [])
    .map((s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, len))
    .filter(Boolean)
    .slice(0, max);

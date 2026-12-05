// Turns the page a customer is on into facts for the AI assistant.
// The browser sends only slugs ({ city, area, town }). Everything else is looked up here from the site's own data,
// so a customer cannot make the assistant quote a price or a place that is not in that data.
// No Vite-only imports: this file runs inside the Cloudflare Worker and in plain Node (scripts/test-local.mjs).
import { cities } from '../../data/cities.js';
import { areasOf } from '../../data/areas.js';
import { nearTownsOf, nearPin } from '../../data/nearby.js';
import rateFacts from '../../data/rate-facts.json';
import { areaFacts, inr, neighbours } from '../../lib/local.js';

const slug = (v) => (typeof v === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) ? v : '');

/** { city, area, town } slugs -> resolved objects, or null when the city is unknown. Unknown areas and towns are dropped, not guessed. */
export function localContext(input) {
  if (!input || typeof input !== 'object') return null;
  const city = cities.find((c) => c.slug === slug(input.city));
  if (!city) return null;
  const area = areasOf(city).find((a) => a.slug === slug(input.area)) ?? null;
  const town = nearTownsOf(city).find((t) => t.slug === slug(input.town)) ?? null;
  return { city, area, town };
}

/** A short, plain-text fact sheet appended to the assistant's rules. Only data that exists is included. */
export function contextPrompt({ city, area, town = null }) {
  const card = rateFacts[city.slug];
  const lines = [];
  lines.push(`The customer is reading the PackersHub page for ${town ? `${town.name}, near ` : area ? `${area.name}, ` : ''}${city.name}, ${city.stateName}.`);
  if (card) {
    const n = card.near;
    const row = (k) => `${k} Basic ${inr(n[k].basic)}, Fully Packing ${inr(n[k].full)}, Premium ${inr(n[k].premium)}`;
    lines.push(`Published ${city.name} rate card, up to 30 km, GST extra: ${['1 BHK', '2 BHK', '3 BHK', 'Villa', 'Bike', 'Car'].map(row).join('; ')}.`);
    if (card.store) lines.push(`Warehouse storage, one 1 BHK-size load on the Basic plan, total for the period: ${inr(card.store[0])} for 1 month, ${inr(card.store[1])} for 3 months, ${inr(card.store[2])} for 6 months, ${inr(card.store[3])} for 12 months.`);
  }
  if (area) lines.push(`Other areas of ${city.name} that PackersHub serves: ${neighbours(city, area, 10).map((a) => a.name).join(', ')}.`);
  const f = area ? areaFacts(city, area) : null;
  if (f?.pincode) lines.push(`Verified pincode for ${area.name}: ${f.pincode}.`);
  if (f?.landmarks.length) lines.push(`Verified landmarks near ${area.name}: ${f.landmarks.join(', ')}.`);
  if (town && nearPin(city, town)) lines.push(`Verified pincode for ${town.name}: ${nearPin(city, town)}.`);
  if (town) lines.push(`${town.name} is one of the towns around ${city.name} that PackersHub covers. The ${city.name} rate card is the starting point; the price for a move from ${town.name} is confirmed in the written quote after a free survey, because distance can change it. Other towns near ${city.name}: ${nearTownsOf(city).filter((t) => t.slug !== town.slug).slice(0, 10).map((t) => t.name).join(', ')}.`);
  lines.push('Use only these facts for local details. If asked for something that is not listed here (a pincode, a landmark, a price for another city or a longer distance, availability on a date), say the team will confirm it and point to the cost estimator or the free survey.');
  return lines.join('\n');
}

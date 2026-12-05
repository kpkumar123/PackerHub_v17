// Build-time rate cards: every city's own price table, parsed once. Feeds the estimator page and the area pages.
import { parseRates, isComplete } from './rate-parse.js';
const raw = import.meta.glob('/src/copy/cities/[!_]*.md', { query: '?raw', import: 'default', eager: true });

export const rateCards = {};
for (const [path, text] of Object.entries(raw)) {
  const card = parseRates(text);
  if (isComplete(card)) rateCards[path.split('/').pop().replace(/\.md$/, '')] = card;
}
export const rateCard = (city) => rateCards[city.slug] ?? null;

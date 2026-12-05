// Writes src/data/rate-facts.json: every city's rate card (read from its own markdown price tables) as plain JSON.
// The API Worker cannot read markdown at run time, so the local AI assistant (src/server/lib/local-context.js) reads this file instead.
// It is regenerated on every build, so it can never drift from the city pages; check-data fails if a card is incomplete.
import { readFileSync, writeFileSync } from 'node:fs';
import { cities } from '../src/data/cities.js';
import { parseRates, isComplete } from '../src/lib/rate-parse.js';

const out = {};
for (const c of cities) {
  const card = parseRates(readFileSync(new URL(`../src/copy/cities/${c.slug}.md`, import.meta.url), 'utf8'));
  if (!isComplete(card)) { console.error(`rate-facts: ${c.slug}.md has no complete rate card`); process.exit(1); }
  out[c.slug] = { near: card.near, far: card.far, store: card.store };
}
const next = JSON.stringify(out, null, 1) + '\n';
const file = new URL('../src/data/rate-facts.json', import.meta.url);
let prev = '';
try { prev = readFileSync(file, 'utf8'); } catch { /* first run */ }
if (prev !== next) writeFileSync(file, next);
console.log(`rate-facts: ${Object.keys(out).length} city rate cards${prev === next ? ' (unchanged)' : ' written'}.`);

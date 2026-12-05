// Builds the 30 route landing pages (src/copy/routes/*.md) from
//   src/data/routes.json        route facts: cities, distance, transit time, corridor, trucks, FAQs
//   scripts/route-src/*.md      the route copy, with {{bhk1}} {{bhk2}} {{car}} {{bike}} price tokens
//   src/copy/cities/*.md        each origin city's own price table (the same rate card the cost estimator reads)
// Every rupee figure on a route page is computed here from the origin city's rate card, so a route page can never
// disagree with the city page or the estimator. Change a city price, run `npm run build:routes`, rebuild.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parseRates, isComplete } from '../src/lib/rate-parse.js';
import { estimate, inr } from '../src/lib/estimator.js';
import { SITE } from '../src/config/site.js';

const root = new URL('../', import.meta.url);
const routes = JSON.parse(readFileSync(new URL('src/data/routes.json', root), 'utf8'));
const OUT = new URL('src/copy/routes/', root);
mkdirSync(OUT, { recursive: true });
const UPDATED = '2026-11-17';

const kmText = (r) => `${r.distanceKm} km`;
const when = (t) => (/^same day$/i.test(t) ? 'the same day' : `in ${String(t).replace(/(\d)\s*-\s*(\d)/, '$1 to $2')}`);

export function priceCard(r) {
  const originSlug = r.origin.toLowerCase();
  const card = parseRates(readFileSync(new URL(`src/copy/cities/${originSlug}.md`, root), 'utf8'));
  if (!isComplete(card)) throw new Error(`${r.origin}: rate card incomplete`);
  const sizes = ['1 BHK', '2 BHK', '3 BHK', 'Villa', 'Car', 'Bike'];
  const by = Object.fromEntries(sizes.map((s) => [s, estimate({ size: s, km: r.distanceKm }, card).plans]));
  return by;
}

const range = (p) => `${inr(p.basic.low)} to ${inr(p.basic.high)}`;

function table(by) {
  const row = (label, s) => `| ${label} | ${inr(by[s].basic.low)} | ${inr(by[s].full.low)} | ${inr(by[s].premium.low)} |`;
  return [
    '| Move | Basic | Fully Packing | Premium |',
    '|---|---|---|---|',
    row('1 BHK', '1 BHK'),
    row('2 BHK', '2 BHK'),
    row('3 BHK', '3 BHK'),
    row('Villa or 4 BHK', 'Villa'),
    row('Car (per vehicle)', 'Car'),
    row('Bike (per vehicle)', 'Bike'),
  ].join('\n');
}

const corridorClause = (c) => {
  const t = c.trim();
  if (/^via\b/i.test(t)) return t.replace(/^Via/, 'via');
  if (/^(bengaluru|mysuru)[- ]/i.test(t) || /expressway/i.test(t)) return `on the ${t}`;
  return `on ${t}`;
};

function fill(text, by) {
  return text
    .replaceAll('{{bhk1}}', range(by['1 BHK']))
    .replaceAll('{{bhk2}}', range(by['2 BHK']))
    .replaceAll('{{car}}', inr(by.Car.basic.low))
    .replaceAll('{{bike}}', inr(by.Bike.basic.low));
}

const sectionRe = (name) => new RegExp(`\\n## ${name}[^\\n]*\\n[\\s\\S]*?(?=\\n## |$)`, 'i');
const meta = [];

for (const r of routes) {
  const by = priceCard(r);
  let md = readFileSync(new URL(`scripts/route-src/${r.slug}.md`, root), 'utf8').replace(/\r\n/g, '\n');

  // 1. Sections the page renders from data instead (FAQ, related routes) and the contact block (the page has its own).
  md = md.replace(sectionRe('Questions people ask'), '').replace(sectionRe('Related routes'), '');
  md = md.replace(/\n\*\*Call or WhatsApp:\*\*[\s\S]*$/, '\n');

  // 2. Answer-first line: same class the city pages use, and say which plan the range is for.
  md = md.replace('**Short answer:**', '**Quick answer:**');
  md = md.replace(
    /A 1 BHK typically costs (\{\{bhk1\}\}), a 2 BHK (\{\{bhk2\}\}), a car from (\{\{car\}\}) and a bike from (\{\{bike\}\})\./,
    'On the Basic plan, a 1 BHK typically costs $1, a 2 BHK $2, a car starts at $3 and a bike at $4, with GST extra.'
  );
  md = md.replace(/(Cars start near|Cars start around|Car transport starts near) (\{\{car\}\}) and bikes (near|around) (\{\{bike\}\})\./, 'Cars start near $2 and bikes near $4 on the Basic plan.');

  // 3. Price table: the site's three plans for all six move types, computed from the rate card.
  const note = [
    `Starting prices for a ${kmText(r)} move from ${r.origin}, GST extra. Basic covers wrapping, standard cartons, loading, transport and unloading. Fully Packing adds about 35% and Premium about 65%.`,
    r.distanceKm > 500 ? ` Beyond 500 km the rate is extended from ${r.origin}'s published 100 km to 500 km prices, so the written quote after the survey fixes the final figure.` : ' Floors without a lift, a long carry and tolls are confirmed in the written quote after the survey.',
  ].join('');
  md = md.replace(/(?:^\|.*\n?)+/m, `${table(by)}\n\n${note}\n`);

  // 4. Transit step rebuilt from the corridor data (the source lines were templated and read badly).
  md = md.replace(
    /^4\. \*\*Transit\.\*\*.*$/m,
    `4. **Transit.** The truck runs ${corridorClause(r.highwayCorridor)}. GPS tracking lets you follow it, and the expected delivery is ${when(r.transitTime)}.`
  );

  // 5. Wording fixes.
  md = md
    .replace(/and nothing is due beyond the advance\./g, 'and only the 20 percent advance is due to confirm the booking.')
    .replace(/both are insured separately from the household/g, 'both are listed separately from the household in the written quote')
    .replace(/\bEach (.+?) to (.+?) range is for a standard home/g, 'Each price above is for a standard home')
    .replace(/\b19 ft\b/g, '20 ft');

  md = fill(md, by).trim() + '\n';
  const left = md.match(/\{\{[a-z0-9]+\}\}/gi);
  if (left) throw new Error(`${r.slug}: unfilled token ${left[0]}`);

  const faq = [
    ...r.faqs.map((f) => ({ q: fill(f.q, by), a: fill(f.a, by).replace(/A 1 BHK usually costs (₹[\d,]+ to ₹[\d,]+) and a 2 BHK (₹[\d,]+ to ₹[\d,]+)\./, 'On the Basic plan, a 1 BHK usually costs $1 and a 2 BHK $2, with GST extra.') })),
    {
      q: `Can I check the ${r.origin} to ${r.destination} price online?`,
      a: `Yes. The free moving cost estimator on ${SITE.url.replace('https://', '')} prices house, car and bike moves between any two of our cities from the same rate card used on this page, and shows the truck that fits. The written quote still follows a video survey.`,
    },
  ];

  const description = `${r.origin} to ${r.destination} packers and movers: ${kmText(r)}, delivery ${when(r.transitTime)}. 1 BHK from ${inr(by['1 BHK'].basic.low)}, car from ${inr(by.Car.basic.low)}. Free survey, written quote.`;
  const fm = [
    '---',
    `title: ${JSON.stringify(`${r.origin} to ${r.destination} Packers and Movers (${kmText(r)})`)}`,
    `description: ${JSON.stringify(description.length > 158 ? description.slice(0, 157).replace(/\s+\S*$/, '') + '…' : description)}`,
    `h1: ${JSON.stringify(`${r.origin} to ${r.destination} Packers and Movers`)}`,
    `lede: ${JSON.stringify(`${kmText(r)} by road, delivered ${when(r.transitTime)}. Every price on this page comes from our published rate card, GST extra.`)}`,
    `updated: ${UPDATED}`,
    'faq:',
    ...faq.flatMap((f) => [`  - q: ${JSON.stringify(f.q)}`, `    a: ${JSON.stringify(f.a)}`]),
    '---',
    '',
  ].join('\n');
  writeFileSync(new URL(`${r.slug}.md`, OUT), fm + md);
  meta.push({ slug: r.slug, km: r.distanceKm, bhk1: by['1 BHK'].basic.low, car: by.Car.basic.low });
}
console.log(`built ${meta.length} route pages in src/copy/routes/`);

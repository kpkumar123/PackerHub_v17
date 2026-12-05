// Counts the 10 target keywords on every city landing page and prints a table.
// Run: npm run check:keywords          (add --fail to exit 1 when any keyword is missing)
// Rules: exact phrase, case-insensitive, markdown symbols ignored. "City" is replaced by the city name in src/data/cities.js.
// Only text that is shown on the page counts: the body without the closing "Get a Free Survey" section
// (src/pages/[slug]/[city].astro does not render that one), so a keyword that sits only there is reported as missing.
import { readFileSync } from 'node:fs';
import { cities } from '../src/data/cities.js';

const keywords = (name) => {
  const n = name.toLowerCase();
  return [
    `packers and movers ${n}`,
    `movers and packers ${n}`,
    `${n} packers and movers`,
    `${n} movers and packers`,
    'packers and mover near me',
    'movers and packers near me',
    'intercity packers and movers',
    `interstate packers and movers`,
    `interstate movers and packers`,
    `packers and movers interstate`,
  ];
};
const clean = (s) =>
  s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`>|#]/g, ' ').replace(/\s+/g, ' ').toLowerCase();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const count = (hay, kw) => (hay.match(new RegExp(`(?<![a-z0-9])${esc(kw)}(?![a-z0-9])`, 'g')) || []).length;

let missing = 0;
const perKw = Array(10).fill(0);
const lines = [];
for (const c of cities) {
  const raw = readFileSync(new URL(`../src/copy/cities/${c.slug}.md`, import.meta.url), 'utf8');
  const body = raw.replace(/^---\n[\s\S]*?\n---\n/, '');
  const visible = body.split(/^(?=## )/m).filter((p) => !/^##\s*Get a Free Survey/i.test(p)).join('');
  const hay = clean(visible);
  const counts = keywords(c.name).map((k) => count(hay, k));
  counts.forEach((n, i) => { if (n === 0) { missing++; perKw[i]++; } });
  lines.push(`${c.name.padEnd(20)} ${counts.map((n) => String(n).padStart(2)).join(' ')}   ${counts.filter(Boolean).length}/10`);
}
console.log('City                 K1 K2 K3 K4 K5 K6 K7 K8 K9 K10  present');
console.log(lines.join('\n'));
console.log(`\nMissing keyword slots: ${missing} of ${cities.length * 10}`);
console.log(`Missing per keyword (K1..K10): ${perKw.join(', ')}`);
console.log('K1 packers and movers City | K2 movers and packers City | K3 City packers and movers | K4 City movers and packers');
console.log('K5 packers and mover near me | K6 movers and packers near me | K7 intercity packers and movers');
console.log('K8 interstate packers and movers | K9 interstate movers and packers | K10 packers and movers interstate');
if (missing && process.argv.includes('--fail')) process.exit(1);

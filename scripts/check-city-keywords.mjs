// Counts the 42 target keywords on every city landing page. Each one must appear exactly once.
// Run: node scripts/check-city-keywords.mjs        (add --fail to exit 1 on any miss or repeat)
// Rules: text shown on the page = H1, lede, FAQ questions and answers, and the body without the closing
// "Get a Free Survey" section (the page template does not render that one). Exact phrase, case-insensitive.
// Overlaps are counted once, for the longest keyword: "office relocation services" is not also counted as "relocation services".
// "City" is the city name from src/data/cities.js, or the alias in src/data/city-aliases.js (Bangalore, Cochin, Vizag ...).
import { readFileSync } from 'node:fs';
import { cities } from '../src/data/cities.js';
import { cityAlias } from '../src/data/city-aliases.js';

const PLAIN = ['packers and mover near me','movers and packers near me','intercity packers and movers {c}','interstate packers and movers {c}','household shifting {c}','best packers and movers {c}','local shifting {c}','local moving company','relocation services','professional packers and movers','local packers and movers','same day packers and movers','flat shifting services','long distance movers','out of state moving companies','long distance movers near me','national packers and movers','door to door relocation services','all india packers and movers','office shifting services','office relocation services','commercial packers and movers','corporate relocation services','car transport services','bike transport services','it equipment relocation','vehicle relocation services','heavy furniture movers','international packers and movers','international relocation companies','loading and unloading services','warehouse and storage services','household storage services','cheap packers and movers','affordable packers and movers','low cost packers and movers','packers and movers charges'];
const CITY = ['packers and movers in {c}','packers and movers {c}','movers and packers {c}','{c} packers and movers','{c} movers and packers'];
const ALL = [...CITY, ...PLAIN];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`>|#]/g, ' ').replace(/\s+/g, ' ').toLowerCase();

let problems = 0;
const missingBy = {}, repeatBy = {};
for (const c of cities) {
  const raw = readFileSync(new URL(`../src/copy/cities/${c.slug}.md`, import.meta.url), 'utf8');
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n/)[1];
  const body = raw.replace(/^---\n[\s\S]*?\n---\n/, '').split(/^(?=## )/m).filter((p) => !/^##\s*Get a Free Survey/i.test(p)).join('');
  const faq = [...fm.matchAll(/^\s+(?:- q|a): "(.*)"$/gm)].map((m) => m[1]).join('\n');
  const h1 = (fm.match(/^h1: "(.*)"$/m) || [])[1] || '';
  const lede = (fm.match(/^lede: "(.*)"$/m) || [])[1] || '';
  const hay = norm([h1, lede, faq, body].join('\n'));
  const names = [c.name, cityAlias[c.slug]].filter(Boolean).map((n) => n.toLowerCase());
  const phrases = [];
  ALL.forEach((k, i) => (k.includes('{c}') ? names.forEach((n) => phrases.push([i, k.replace('{c}', n)])) : phrases.push([i, k])));
  phrases.sort((a, b) => b[1].length - a[1].length);
  const rx = new RegExp(phrases.map((p, j) => `(?<k${j}>(?<![a-z0-9])${esc(p[1]).replace(/\\ /g, '\\s+')}(?![a-z0-9]))`).join('|'), 'g');
  const counts = Array(ALL.length).fill(0);
  for (const m of hay.matchAll(rx)) { const g = Object.entries(m.groups).find(([, v]) => v !== undefined)[0]; counts[phrases[Number(g.slice(1))][0]]++; }
  counts.forEach((n, i) => { if (n === 0) { problems++; (missingBy[ALL[i]] ||= []).push(c.slug); } if (n > 1) { problems++; (repeatBy[ALL[i]] ||= []).push(`${c.slug} x${n}`); } });
}
console.log(`Cities: ${cities.length}, keywords per page: ${ALL.length}`);
console.log(`Missing: ${Object.values(missingBy).reduce((a, b) => a + b.length, 0)}, repeated: ${Object.values(repeatBy).reduce((a, b) => a + b.length, 0)}`);
for (const [k, v] of Object.entries(missingBy)) console.log(`  missing "${k}": ${v.slice(0, 8).join(', ')}${v.length > 8 ? ' ...' : ''}`);
for (const [k, v] of Object.entries(repeatBy)) console.log(`  repeated "${k}": ${v.slice(0, 8).join(', ')}${v.length > 8 ? ' ...' : ''}`);
if (problems && process.argv.includes('--fail')) process.exit(1);

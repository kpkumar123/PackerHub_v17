// One-off generator (already run; output is in public/_redirects between the "v17.6" markers).
// Input: the old URLs that Google Search Console showed for the old site structure (pasted below from the 6-month export).
// Rule of thumb: an old URL goes to the closest NEW page on the same topic; if there is none, to the matching city page.
// Run again only if you export new Search Console data:  node scripts/build-gsc-redirects.mjs old-urls.txt
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cities } from '../src/data/cities.js';

const file = process.argv[2];
if (!file) { console.error('usage: node scripts/build-gsc-redirects.mjs old-urls.txt   (one path per line, e.g. /blog/telangana/hyderabad/x)'); process.exit(1); }
const old = readFileSync(file, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);

const state = {}; for (const c of cities) state[c.slug] = c.state;
const ALIAS = { bangalore: 'bengaluru', mysore: 'mysuru', hubli: 'hubballi', mangalore: 'mangaluru', belgaum: 'belagavi', gulbarga: 'kalaburagi', bellary: 'ballari', bijapur: 'vijayapura', shimoga: 'shivamogga', tumkur: 'tumakuru', hospet: 'hosapete',
  secunderabad: 'hyderabad', hindupur: 'anantapur', perinthalmanna: 'malappuram', varkala: 'thiruvananthapuram', munnar: 'idukki', ranipet: 'vellore', changanassery: 'kottayam', medak: 'sangareddy', krishnagiri: 'hosur',
  guruvayur: 'thrissur', vikarabad: 'hyderabad', jangaon: 'warangal', ooty: 'coimbatore', udhagamandalam: 'coimbatore', bhuvanagiri: 'bhongir', alleppey: 'alappuzha' };
const cityOf = (s) => { s = ALIAS[s] || s; return state[s] ? s : null; };
const TOPICS = [['trust', /trust|choose/], ['pricing', /pricing|charges|cost/], ['checklist', /checklist|planning/], ['office', /office|commercial/], ['vehicle', /car-and-bike|vehicle|bike/], ['neigh', /neighbourhood|locali/], ['post', /post-move|settlement/], ['route', /route|-to-/], ['guide', /guide|relocation/]];
const topic = (s) => (TOPICS.find(([, re]) => re.test(s)) || [''])[0];

const posts = readdirSync(new URL('../src/copy/blog/', import.meta.url)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.slice(0, -3));
// An old post goes to: the same-named new post if it exists; else a new post of the same city AND the same specific topic; else the city page.
const aliasesOf = (city) => [city, ...Object.entries(ALIAS).filter(([, v]) => v === city).map(([k]) => k)];
const bestPost = (city, t, slug) => {
  if (posts.includes(slug)) return slug;
  if (!t || t === 'guide') return null;
  return posts.find((p) => aliasesOf(city).some((a) => p.includes(a)) && topic(p) === t) || null;
};
const out = new Map();
for (const p of old) {
  const parts = p.replace(/^\/|\/$/g, '').split('/');
  let target = null;
  if (parts[0] === 'blog' && parts.length >= 3) {
    const slug = parts[parts.length - 1];
    const cityOld = parts.length === 4 ? parts[2] : slug.split('-')[0];
    const city = cityOf(cityOld) || (parts.length === 3 ? cityOf(slug.replace(/-(guide|pricing|checklist|.*)$/, '')) : null);
    if (city) { const bp = bestPost(city, topic(slug), slug); target = bp ? `/blog/${bp}/` : `/${state[city]}/${city}/`; }
    else if (state[parts[1]] || ['andhra-pradesh', 'telangana', 'tamil-nadu', 'karnataka', 'kerala'].includes(parts[1])) target = `/blog/state/${parts[1]}/`;
  } else if (parts.length === 2 && ALIAS[parts[1]] && cityOf(parts[1])) target = `/${state[cityOf(parts[1])]}/${cityOf(parts[1])}/`;
  if (target) out.set(p.replace(/\/$/, ''), target);
}
const lines = [];
for (const [s, t] of [...out].sort()) { lines.push(`${s} ${t} 301`, `${s}/ ${t} 301`); }
writeFileSync('/dev/stdout', lines.join('\n') + '\n');

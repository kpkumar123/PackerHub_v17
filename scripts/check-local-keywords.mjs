// Keyword rules for the 1,570 area pages and the near-town pages, checked on the text the page really shows:
// H1 + hand-written body + FAQ + the text the templates add (quick answer, tips, steps, "Ask about moving from ...").
// Run: node scripts/check-local-keywords.mjs        (add --fail to exit 1 on any problem)
// Area pages : "Packers and Movers {Area} {City}" (H1) once, "packers and movers in {Area}" once (the template's quick answer),
//              and once each: {Area} packers and movers near me, movers and packers {Area}, house shifting {Area},
//              local shifting {Area}, local packers and movers {Area}, flat shifting services {Area}, packers and movers charges {Area}.
// Near pages : "Best Packers and Movers in {Town}" (H1) once, and once each: packers and movers {Town}, {Town} packers and movers near me,
//              movers and packers {Town}, house shifting {Town}, local shifting {Town}, local packers and movers {Town},
//              packers and movers charges {Town}, household shifting {Town}, intercity packers and movers {Town}, vehicle relocation services {Town}.
// Any other keyword family may appear at most once, and "near me" once per page. The area/town name may be the short name, with or without "in".
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('data:text/javascript,' + encodeURIComponent("export async function load(u,c,n){ return u.endsWith('.json') ? n(u,{...c,importAttributes:{...c.importAttributes,type:'json'}}) : n(u,c); }"));
const R = new URL('../src/', import.meta.url).pathname;
const { cities } = await import(R + 'data/cities.js');
const { allAreas } = await import(R + 'data/areas.js');
const { allNearPages } = await import(R + 'data/nearby.js');
const { parseRates } = await import(R + 'lib/rate-parse.js');
const L = await import(R + 'lib/local.js');
const routesRaw = JSON.parse(readFileSync(R + 'data/routes.json', 'utf8'));
const byName = (n) => cities.find((c) => c.name === n);
const routes = routesRaw.map((r) => ({ ...r, from: byName(r.origin), to: byName(r.destination), path: `/${r.slug}/` }));
const cards = Object.fromEntries(cities.map((c) => [c.slug, parseRates(readFileSync(R + `copy/cities/${c.slug}.md`, 'utf8'))]));

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const forms = (A) => { const w = A.replace(/\s*\([^)]*\)/g, '').split(/\s+/).filter(Boolean); const o = [A]; for (let k = w.length; k >= 1; k--) { const f = w.slice(0, k).join(' '); if (f && !o.includes(f)) o.push(f); } return o; };
const build = (A) => {
  const a = '(?:' + forms(A).sort((x, y) => y.length - x.length).map((f) => f.split(/\s+/).map(esc).join('\\s+')).join('|') + ')';
  const P = [['LP', `local packers and movers(?: in)? ${a}`], ['CH', `packers and movers charges(?: in)? ${a}`], ['FS', `flat shifting services(?: in)? ${a}`], ['NM', `${a} packers and movers near me`],
    ['PMS', `packing and moving services(?: in)? ${a}`], ['HMS', `home shifting services(?: in)? ${a}`], ['HH', `household shifting(?: in)? ${a}`], ['HS', `house shifting(?: in)? ${a}`],
    ['LS', `local shifting(?: in)? ${a}`], ['MP', `movers and packers(?: in)? ${a}`], ['IC', `intercity packers and movers(?: in)? ${a}`], ['VR', `vehicle relocation services(?: in)? ${a}`],
    ['MPr', `${a} movers and packers`], ['PMin', `packers and movers in ${a}`], ['PM0', `packers and movers ${a}`], ['PM2', `${a} packers and movers`]];
  P.sort((x, y) => y[1].length - x[1].length);
  return new RegExp(P.map(([n, p]) => `(?<${n}>(?<![a-z0-9])${p}(?![a-z0-9]))`).join('|'), 'gi');
};
const flat = (x) => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(flat) : x && typeof x === 'object' ? Object.values(x).flatMap(flat) : []);
const TARGETS = { area: ['PM0', 'PMin', 'NM', 'MP', 'HS', 'LS', 'LP', 'FS', 'CH'], near: ['PMin', 'PM0', 'NM', 'MP', 'HS', 'LS', 'LP', 'CH', 'HH', 'IC', 'VR'] };
const kinds = [['area', 'areas', allAreas.map(({ city, area }) => ({ city, name: area.name, slug: area.slug, m: L.areaModel({ city, area, card: cards[city.slug], routes }) }))],
               ['near', 'near', allNearPages.map(({ city, town }) => ({ city, name: town.name, slug: town.slug, m: L.nearModel({ city, town, card: cards[city.slug], routes }) }))]];
let total = 0; const out = [];
for (const [kind, dir, pages] of kinds) {
  let checked = 0, bad = 0, noCopy = 0;
  for (const { city, name: T, slug, m } of pages) {
    let raw; try { raw = readFileSync(R + `copy/${dir}/${city.slug}--${slug}.md`, 'utf8'); } catch { noCopy++; continue; }
    const fm = raw.match(/^---\n([\s\S]*?)\n---\n/)[1];
    const body = raw.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
    const h1 = (fm.match(/^h1: "(.*)"$/m) || [])[1] || '';
    const faq = [...fm.matchAll(/^\s+(?:- q|a): "(.*)"$/gm)].map((x) => x[1]).join('\n');
    const where = kind === 'near' ? `${T}, near ${city.name}` : `${T}, ${city.name}`;
    const gen = [m.quickAnswer, ...flat(m.includes || []), ...flat(m.tips), ...flat(m.steps), m.faqs[0].q, m.faqs[0].a, `Packers and movers for ${T}`,
      `${city.name} rate card for a move from ${T}`, `How a move from ${T} works`, `Tips for moving from ${T}`, `Get a free quote in ${T}`, `Services in ${where}`, `Ask about moving from ${where}`, m.localNote || ''].join('\n');
    const text = [h1, body, faq, gen].join('\n');
    const c = {};
    for (const x of text.matchAll(build(T))) { const g = Object.entries(x.groups).find(([, v]) => v !== undefined)[0]; c[g] = (c[g] || 0) + 1; }
    const nm = (text.match(/\bnear me\b/gi) || []).length;
    const probs = [];
    for (const t of TARGETS[kind]) if ((c[t] || 0) !== 1) probs.push(`${t} x${c[t] || 0}`);
    for (const [k, v] of Object.entries(c)) if (v > 1) probs.push(`${k} x${v}`);
    if (nm !== 1) probs.push(`near me x${nm}`);
    checked++;
    if (probs.length) { bad++; if (out.length < 25) out.push(`${kind} ${city.slug}--${slug}: ${[...new Set(probs)].join(', ')}`); }
  }
  console.log(`${kind} pages checked: ${checked}${noCopy ? ` (${noCopy} without hand-written copy, skipped)` : ''}; with a problem: ${bad}`);
  total += bad;
}
out.forEach((l) => console.log('  ' + l));
if (total && process.argv.includes('--fail')) process.exit(1);

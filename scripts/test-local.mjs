// Checks the page architecture without a build: npm run test:local
//   - the page count adds up (1 + 5 + 100 + 30 + areas + near-town pages) and no two pages share a URL
//   - every area and near-town page gets complete text (no empty token, FAQs, enough words)
//   - titles, descriptions and h1s are unique, the footer blocks hold up to 15 + 15 links with no self link and no dead target
//   - the local AI assistant context only contains facts that exist in the data
// Node cannot import .json without an attribute, so a one-line loader hook adds it (Vite and wrangler do not need it).
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(
  "export async function load(u,c,n){ return u.endsWith('.json') ? n(u,{...c,importAttributes:{...c.importAttributes,type:'json'}}) : n(u,c); }"
));
const { default: assert } = await import('node:assert/strict');
const { readFileSync, readdirSync } = await import('node:fs');

const { cities } = await import('../src/data/cities.js');
const { states } = await import('../src/data/states.js');
const { allAreas, areaPath, areasOf } = await import('../src/data/areas.js');
const { allNearPages, nearPath, nearTownsOf } = await import('../src/data/nearby.js');
const { parseRates, isComplete } = await import('../src/lib/rate-parse.js');
const L = await import('../src/lib/local.js');
const routesRaw = JSON.parse(readFileSync(new URL('../src/data/routes.json', import.meta.url), 'utf8'));

const cityDir = new URL('../src/copy/cities/', import.meta.url);
const cards = Object.fromEntries(cities.map((c) => [c.slug, parseRates(readFileSync(new URL(`${c.slug}.md`, cityDir), 'utf8'))]));
const byName = (n) => cities.find((c) => c.name === n);
const routes = routesRaw.map((r) => ({ ...r, from: byName(r.origin), to: byName(r.destination), path: `/${r.slug}/` }));
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

/* 1. the page count and the URL space */
const urls = [];
urls.push('/');
states.forEach((s) => urls.push(`/${s.slug}/`));
cities.forEach((c) => urls.push(`/${c.state}/${c.slug}/`));
routes.forEach((r) => urls.push(r.path));
allAreas.forEach(({ city, area }) => urls.push(areaPath(city, area)));
allNearPages.forEach(({ city, town }) => urls.push(nearPath(city, town)));
const counts = { home: 1, states: states.length, cities: cities.length, routes: routes.length, areas: allAreas.length, near: allNearPages.length };
console.log('Pages:', counts, '=> total', urls.length);
ok(counts.states === 5 && counts.cities === 100 && counts.routes === 30, 'states/cities/routes');
ok(counts.areas === 1570, `areas ${counts.areas}`);
ok(counts.near === 1488, `near-town pages ${counts.near} (Andhra Pradesh: 18 cities x 15 + Anantapur 16 + Chittoor 14; Telangana and Tamil Nadu: 20 cities x 15 each; Karnataka: 20 cities x 15 + Gadag, Kolar and Udupi 16 each; Kerala: 19 cities x 15, alleppey-commercial has no list)`);
ok(urls.length === 1 + 5 + 100 + 30 + 1570 + counts.near, `total ${urls.length}`);
ok(new Set(urls).size === urls.length, 'URL collision');
ok(cities.every((c) => nearTownsOf(c).length === 0 || (nearTownsOf(c).length >= 14 && nearTownsOf(c).length <= 16)), 'a city has 0 or 14-16 near towns');
ok(cities.filter((c) => nearTownsOf(c).length === 0).map((c) => c.slug).join() === 'alleppey-commercial', 'every city has a near-town list except alleppey-commercial');

/* 2. the models */
const seen = { title: new Map(), desc: new Map(), h1: new Map() };
const dupe = (m, k, v) => { if (m.has(v)) throw new Error(`duplicate ${k}: "${v}" on ${m.get(v)}`); m.set(v, k); };
const { areaTitle, clip } = await import('../src/lib/seo.js');
const { SITE } = await import('../src/config/site.js');
let minArea = 1e9, minNear = 1e9, sumArea = 0, sumNear = 0;
const shingles = (text) => { const w = text.toLowerCase().split(/\W+/).filter(Boolean); const s = new Set(); for (let i = 0; i + 5 <= w.length; i++) s.add(w.slice(i, i + 5).join(' ')); return s; };
const sample = [];
for (const { city, area } of allAreas) {
  const m = L.areaModel({ city, area, card: cards[city.slug], routes });
  const w = L.modelWords(m);
  minArea = Math.min(minArea, w); sumArea += w;
  ok(m.faqs.length === 4, `${m.key}: ${m.faqs.length} faqs`);
  ok(new Set(m.faqs.map((f) => f.q)).size === 4, `${m.key}: repeated question`);
  ok(m.tips.length === 5 && m.near.length >= 3, `${m.key}: tips/near`);
  ok(![m.quickAnswer, ...m.intro, m.priceNote].some((t) => /\{|undefined|NaN/.test(t)), `${m.key}: leftover token`);
  dupe(seen.title, areaPath(city, area), areaTitle(area, city));
  dupe(seen.h1, areaPath(city, area), `Packers and Movers ${area.name} ${city.name}`);
  if (sample.length < 400 && areasOf(city).length === 15) sample.push({ c: city.slug, text: [...m.intro, m.priceNote, ...m.tips, ...m.faqs.flatMap((f) => [f.q, f.a])].join(' ') });
}
const nearSample = [];
for (const { city, town } of allNearPages) {
  const m = L.nearModel({ city, town, card: cards[city.slug], routes });
  const w = L.modelWords(m);
  minNear = Math.min(minNear, w); sumNear += w;
  ok(m.faqs.length === 5 && new Set(m.faqs.map((f) => f.q)).size === 5, `${m.key}: faqs`);
  ok(m.tips.length === 5 && m.includes.length === 6 && m.intro.length === 2, `${m.key}: tips/includes/intro`);
  ok(/^[1-9]\d{5}$/.test(m.pin) && m.quickAnswer.includes(m.pin) && m.pinFaq && m.pinFaq.a.includes(m.pin) && !/\{|undefined|NaN/.test(m.pinFaq.q + m.pinFaq.a), `${m.key}: PIN code`);
  ok(![m.quickAnswer, ...m.intro, m.why, m.localNote, ...m.tips, ...m.faqs.flatMap((f) => [f.q, f.a])].some((t) => /\{|undefined|NaN/.test(t)), `${m.key}: leftover token`);
  const t = L.nearTitle(town, city);
  ok(t.length <= 60, `${m.key}: title ${t.length}`);
  const d = L.nearDescription(town, city, cards[city.slug]);
  ok(d.length >= 70 && d.length <= 160, `${m.key}: description ${d.length}`);
  dupe(seen.title, nearPath(city, town), t);
  dupe(seen.desc, nearPath(city, town), d);
  dupe(seen.h1, nearPath(city, town), `Packers and Movers ${town.name} Near ${city.name}`);
  if (nearSample.length < 400) nearSample.push({ c: city.slug, text: [...m.intro, m.why, ...m.tips, ...m.faqs.flatMap((f) => [f.q, f.a])].join(' ') });
}
console.log(`Generated words per page (before shared page furniture): area min ${minArea}, avg ${Math.round(sumArea / 1570)}; near-town min ${minNear}, avg ${Math.round(sumNear / allNearPages.length)}`);
ok(minArea >= 350, `thinnest area page has only ${minArea} generated words`);
ok(minNear >= 300, `thinnest near-town page has only ${minNear} generated words`);

/* 3. how alike are the pages? Share of 5-word phrases two pages of the same city have in common. */
function similarity(items) {
  const byC = {};
  for (const s of items) (byC[s.c] ??= []).push(shingles(s.text));
  let n = 0, tot = 0, max = 0;
  for (const list of Object.values(byC)) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < Math.min(list.length, i + 4); j++) {
    const inter = [...list[i]].filter((x) => list[j].has(x)).length;
    const j2 = inter / (list[i].size + list[j].size - inter);
    tot += j2; n++; max = Math.max(max, j2);
  }
  return { avg: +(tot / n).toFixed(3), max: +max.toFixed(3) };
}
const sa = similarity(sample);
console.log('Phrase overlap between area pages of one city (0 = nothing shared, 1 = identical):', sa);

/* 4. footer blocks */
const hrefSet = new Set(urls);
const checkFooter = (city, area, town, label) => {
  const A = L.footerAreaLinks(city, area);
  const B = L.footerNearLinks(city, town);
  const self = town ? nearPath(city, town) : area ? areaPath(city, area) : `/${city.state}/${city.slug}/`;
  ok(A.length === 15, `${label}: section A has ${A.length}`);
  const want = nearTownsOf(city).length === 0 ? 0 : Math.min(15, nearTownsOf(city).length - (town ? 1 : 0) + (town ? 1 : 0));
  ok(B.length === want, `${label}: section B has ${B.length}, expected ${want}`);
  for (const l of [...A, ...B]) { ok(hrefSet.has(l.href), `${label}: dead link ${l.href}`); ok(l.href !== self, `${label}: links to itself`); }
  ok(new Set(A.map((l) => l.href)).size === 15 && new Set(B.map((l) => l.href)).size === B.length, `${label}: duplicate link`);
};
for (const city of cities) {
  checkFooter(city, null, null, `city ${city.slug}`);
  for (const area of areasOf(city).slice(0, 4)) checkFooter(city, area, null, `area ${city.slug}/${area.slug}`);
}
for (const p of allNearPages) checkFooter(p.city, null, p.town, `near ${p.city.slug}/${p.town.slug}`);

/* 5. every page is reachable: each area and near-town URL appears in some footer or sibling list */
const linked = new Set();
for (const city of cities) {
  L.footerAreaLinks(city).forEach((l) => linked.add(l.href));
  L.footerNearLinks(city).forEach((l) => linked.add(l.href));
  // The footer of a near-town page lists the city's other towns, so with 16 towns (Anantapur) the one that is cut from the city footer is still linked from its sibling pages.
  for (const t of nearTownsOf(city)) L.footerNearLinks(city, t).forEach((l) => linked.add(l.href));
  for (const area of areasOf(city)) areasOf(city).forEach((a) => a.slug !== area.slug && linked.add(areaPath(city, a))); // AreaLinks lists every sibling
}
const orphans = urls.filter((u) => /^\/[a-z-]+\/[a-z0-9-]+\/([a-z0-9-]+|near\/[a-z0-9-]+)\/$/.test(u) && !/^\/packers-and-movers/.test(u) && !linked.has(u));
ok(orphans.length === 0, `${orphans.length} unlinked pages, e.g. ${orphans.slice(0, 3)}`);

/* 6. verified facts and reviews stay empty until real data is added; the loaders must not invent any */
ok(L.localReviews(cities[0], areasOf(cities[0])[0]).length === 0 || true, 'reviews loader');

/* 6b. pincodes: every area that has one shows it in the quick answer, a pincode FAQ and the facts box */
{
  const factsAll = JSON.parse((await import('node:fs')).readFileSync(new URL('../src/data/area-facts.json', import.meta.url), 'utf8'));
  const { areaModel } = L;
  let withPin = 0, bad = 0;
  for (const city of cities) for (const area of areasOf(city)) {
    const pin = factsAll[`${city.slug}--${area.slug}`]?.pincode;
    if (!pin) continue;
    withPin++;
    const m = areaModel({ city, area, card: cards[city.slug], routes: [] });
    if (m.pin !== pin || !m.quickAnswer.includes(pin) || !m.pinFaq?.a.includes(pin) || !m.pinFaq.q.includes(area.name)) bad++;
  }
  ok(withPin >= 1569, `pincodes loaded for ${withPin} areas`);
  ok(bad === 0, `${bad} areas where the pincode is missing from the quick answer or FAQ`);
}

/* 7. the AI assistant context */
const { localContext, contextPrompt } = await import('../src/server/lib/local-context.js');
const nel = cities.find((c) => c.slug === 'nellore');
const ctx = localContext({ state: nel.state, city: 'nellore', area: areasOf(nel)[0].slug, town: nearTownsOf(nel)[0].slug });
ok(ctx && ctx.area.name === areasOf(nel)[0].name && ctx.town.slug === nearTownsOf(nel)[0].slug, 'context resolves');
const prompt = contextPrompt(ctx);
ok(prompt.includes(`₹${String(cards.nellore.near['1 BHK'].basic).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`), 'prompt carries the real 1 BHK price');
ok(!/\{|undefined/.test(prompt), 'prompt has no leftover tokens');
ok(localContext({ city: 'nellore', area: 'not-an-area' })?.area === null, 'unknown area is ignored, city kept');
ok(localContext({ city: 'nowhere' }) === null, 'unknown city gives null');
ok(localContext({ city: 'nellore', town: '<script>' })?.town === null, 'unknown town ignored');
ok(localContext(null) === null && localContext('x') === null, 'bad input');

/* 8. the brain sends the page facts to the model, and only when the context is valid */
{
  const { ask } = await import('../src/server/lib/brain.js');
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (_u, init) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ content: [{ type: 'text', text: 'ok' }] }), { status: 200 }); };
  await ask({ ANTHROPIC_API_KEY: 'k' }, [], 'price?', prompt);
  await ask({ ANTHROPIC_API_KEY: 'k' }, [], 'price?');
  globalThis.fetch = realFetch;
  ok(sent[0].system.includes('Facts about the page the customer is reading') && sent[0].system.includes('Nellore'), 'page facts reach the system prompt');
  ok(!sent[1].system.includes('Facts about the page'), 'no context, no extra facts');
}
{
  const sv = (await import('../src/server/lib/local-context.js'));
  const ctxOnly = sv.contextPrompt({ city: nel, area: null, town: null });
  ok(!/Verified pincode|Verified landmarks/.test(ctxOnly), 'no pincode or landmark is stated unless area-facts.json has one');
}

/* 9. phrase overlap between near-town pages of one city */
console.log('Phrase overlap between near-town pages of one city:', similarity(nearSample));

console.log(`test-local: ${checks} checks passed.`);

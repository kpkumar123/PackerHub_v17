// Fails the build early if the data files are inconsistent.
// JSON imports (areas.js, local.js) need an import attribute in plain Node; Vite and wrangler do not. One-line loader hook.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(
  "export async function load(u,c,n){ return u.endsWith('.json') ? n(u,{...c,importAttributes:{...c.importAttributes,type:'json'}}) : n(u,c); }"
));
const { states } = await import('../src/data/states.js');
const { cities } = await import('../src/data/cities.js');
const { SITE } = await import('../src/config/site.js');
import { readFileSync, readdirSync } from 'node:fs';
import { parseRates, isComplete } from '../src/lib/rate-parse.js';
import { itemList } from '../src/data/items.js';
import { trust } from '../src/data/trust.js';
import { partners } from '../src/data/partners.js';

const errors = [];
const err = (m) => errors.push(m);
const reserved = new Set(['contact', 'blog', 'about', 'services', 'privacy', 'terms', '404', 'llms', 'rss', 'sitemap', 'robots', 'admin', '_astro', 'trust', 'track-your-move', 'moving-cost-estimator', 'ai-video-survey', 'driver', 'staff', 'facts', 'api']);

if (states.length !== 5) err(`expected 5 states, found ${states.length}`);
if (cities.length !== 100) err(`expected 100 cities, found ${cities.length}`);

const stateSlugs = new Set(states.map((s) => s.slug));
if (stateSlugs.size !== states.length) err('duplicate state slug');
for (const s of states) {
  if (reserved.has(s.slug)) err(`state slug "${s.slug}" collides with a reserved route`);
  const n = cities.filter((c) => c.state === s.slug).length;
  if (n !== 20) err(`${s.name} has ${n} cities, expected 20`);
}

const seen = new Set();
for (const c of cities) {
  const id = `${c.state}/${c.slug}`;
  if (seen.has(id)) err(`duplicate city page ${id}`);
  seen.add(id);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug)) err(`bad slug "${c.slug}"`);
  if (!stateSlugs.has(c.state)) err(`${c.name}: unknown state ${c.state}`);
  if (!(c.lat > 7 && c.lat < 20 && c.lng > 73 && c.lng < 85)) err(`${c.name}: coordinates ${c.lat},${c.lng} are outside South India`);
}
// Our Service Locations: every city needs at least 15 unique areas (Bengaluru has 40, Hyderabad, Chennai and Nellore 30), and no area data may exist for a city that is not on the site.
const areas = JSON.parse(readFileSync(new URL('../src/data/local-areas.json', import.meta.url), 'utf8'));
for (const c of cities) {
  const a = areas[c.slug];
  if (!a) { err(`${c.name}: no entry in src/data/local-areas.json`); continue; }
  if (a.length < 15) err(`${c.name}: ${a.length} areas in local-areas.json, expected at least 15`);
  if (new Set(a.map((x) => x.slug)).size !== a.length) err(`${c.name}: duplicate area slug in local-areas.json`);
  if (a.some((x) => !x.name || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(x.slug))) err(`${c.name}: bad area name or slug in local-areas.json`);
}
for (const k of Object.keys(areas)) if (!cities.some((c) => c.slug === k)) err(`local-areas.json has "${k}", which is not a city on the site`);

// Estimator: every city's price table must parse into a complete rate card (30 km rows for 6 move types + 1 BHK long distance).
const cityDir = new URL('../src/copy/cities/', import.meta.url);
for (const c of cities) {
  let card;
  try { card = parseRates(readFileSync(new URL(`${c.slug}.md`, cityDir), 'utf8')); } catch { err(`${c.name}: src/copy/cities/${c.slug}.md is missing`); continue; }
  if (!isComplete(card)) err(`${c.name}: price tables in ${c.slug}.md do not give the estimator all six 30 km rows plus the 1 BHK 100/500 km row`);
}
const itemIds = itemList.map((i) => i.id);
if (new Set(itemIds).size !== itemIds.length) err('src/data/items.js has a duplicate item id');
if (itemList.some((i) => !(i.cft > 0))) err('src/data/items.js: every item needs a positive cft');

// Trust data: only well-formed facts may be published.
if (trust.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(trust.gstin)) err('src/data/trust.js: gstin is not a valid 15-character GSTIN');
if (trust.gstVerified && !trust.gstin) err('src/data/trust.js: gstVerified is true but gstin is empty');
if (trust.iba.status === 'approved' && !trust.iba.memberNo) err('src/data/trust.js: iba.status is approved but iba.memberNo is empty');
const pSlugs = new Set();
for (const p of partners) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug || '')) err(`partner "${p.name}": bad slug`);
  if (pSlugs.has(p.slug)) err(`partner slug "${p.slug}" is used twice`);
  pSlugs.add(p.slug);
  if (!/^[6-9]\d{9}$/.test(String(p.phone || '').replace(/\D/g, '').slice(-10))) err(`partner ${p.slug}: phone must be a 10-digit Indian mobile`);
  for (const s of p.cities || []) if (!cities.some((c) => c.slug === s)) err(`partner ${p.slug}: unknown city "${s}"`);
}

// Area pages without their own copy file are noindex; a copy file that matches no area would never be used.
const areaFiles = readdirSync(new URL('../src/copy/areas/', import.meta.url)).filter((f) => f.endsWith('.md') && !f.startsWith('_'));
for (const f of areaFiles) {
  const [cs, as] = f.replace(/\.md$/, '').split('--');
  if (!areas[cs]?.some((a) => a.slug === as)) err(`src/copy/areas/${f}: no area "${as}" in city "${cs}" (file name must be <city-slug>--<area-slug>.md)`);
}

if (!/^\+91[6-9]\d{9}$/.test(SITE.phone)) err('SITE.phone must look like +91XXXXXXXXXX');
if (!SITE.url.startsWith('https://')) err('SITE.url must be https');
for (const [k, v] of Object.entries({ navy: '#003366', red: '#EA1F23', blue: '#0065C1', cloud: '#F0F3FC', sky: '#C6E2FF' })) {
  if (SITE.palette[k].toUpperCase() !== v) err(`palette ${k} must be ${v}`);
}

// Entity sentence and content date must stay true and valid.
if (!SITE.entity.includes(`${cities.length} cities`)) err(`SITE.entity must mention "${cities.length} cities"`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(SITE.contentUpdated)) err('SITE.contentUpdated must be YYYY-MM-DD');
// Two city pages for the same place compete with each other in search: warn (not fail) when two cities are within 2 km.
const rad = (d) => (d * Math.PI) / 180;
for (let i = 0; i < cities.length; i++) for (let j = i + 1; j < cities.length; j++) {
  const a = cities[i], b = cities[j];
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  if (2 * 6371 * Math.asin(Math.sqrt(h)) < 2) console.warn(`WARN  ${a.name} and ${b.name} are within 2 km: check that their pages do not compete for the same searches.`);
}

// City-to-city route pages: 30 routes, both ends on the site, price copy in step with the origin city's rate card.
{
  const routes = JSON.parse(readFileSync(new URL('../src/data/routes.json', import.meta.url), 'utf8'));
  const { estimate, inr, straightKm } = await import('../src/lib/estimator.js');
  const { parseRates } = await import('../src/lib/rate-parse.js');
  if (routes.length !== 30) err(`expected 30 routes in src/data/routes.json, found ${routes.length}`);
  const slugSet = new Set();
  const taken = new Set([...reserved, ...states.map((s) => s.slug), 'packers-and-movers-routes']);
  const pageKeys = readdirSync(new URL('../src/copy/pages/', import.meta.url)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.replace(/\.md$/, ''));
  pageKeys.forEach((k) => taken.add(k));
  for (const r of routes) {
    const from = cities.find((c) => c.name === r.origin);
    const to = cities.find((c) => c.name === r.destination);
    if (!from || !to) { err(`route ${r.slug}: "${r.origin}" or "${r.destination}" is not a city on the site`); continue; }
    if (from.slug === to.slug) err(`route ${r.slug}: origin and destination are the same city`);
    if (r.slug !== `packers-and-movers-${from.slug}-to-${to.slug}`) err(`route ${r.slug}: slug must be packers-and-movers-${from.slug}-to-${to.slug}`);
    if (slugSet.has(r.slug)) err(`duplicate route slug ${r.slug}`);
    slugSet.add(r.slug);
    if (taken.has(r.slug)) err(`route slug ${r.slug} collides with a reserved route, state or information page`);
    if (r.originState !== from.stateName || r.destinationState !== to.stateName) err(`route ${r.slug}: state names do not match the city data`);
    if (!(r.distanceKm > 0)) err(`route ${r.slug}: distanceKm must be positive`);
    else {
      const line = straightKm(from, to);
      if (r.distanceKm < line || r.distanceKm > line * 1.8) err(`route ${r.slug}: ${r.distanceKm} km by road is not plausible against ${Math.round(line)} km in a straight line`);
    }
    if (!r.transitTime || !r.highwayCorridor) err(`route ${r.slug}: transitTime and highwayCorridor are required`);
    if (!Array.isArray(r.faqs) || r.faqs.length < 4) err(`route ${r.slug}: needs at least 4 FAQs in routes.json`);
    let md;
    try { md = readFileSync(new URL(`../src/copy/routes/${r.slug}.md`, import.meta.url), 'utf8'); } catch { err(`route ${r.slug}: src/copy/routes/${r.slug}.md missing (run npm run build:routes)`); continue; }
    // Price drift: the copy must carry the figures the origin city's rate card gives today.
    const card = parseRates(readFileSync(new URL(`../src/copy/cities/${from.slug}.md`, import.meta.url), 'utf8'));
    if (!isComplete(card)) continue;
    const one = estimate({ size: '1 BHK', km: r.distanceKm }, card).plans;
    const car = estimate({ size: 'Car', km: r.distanceKm }, card).plans;
    for (const must of [`${inr(one.basic.low)} to ${inr(one.basic.high)}`, `| 1 BHK | ${inr(one.basic.low)} | ${inr(one.full.low)} | ${inr(one.premium.low)} |`, `| Car (per vehicle) | ${inr(car.basic.low)} |`]) {
      if (!md.includes(must)) err(`route ${r.slug}: copy is out of step with ${from.name}'s rate card (expected "${must}"). Run npm run build:routes.`);
    }
    if (/\{\{|EMAIL_PLACEHOLDER/.test(md)) err(`route ${r.slug}: unfilled token or placeholder in the copy`);
    const words = md.split(/^---$/m).slice(2).join(' ').split(/\s+/).filter(Boolean).length;
    if (words < 900) err(`route ${r.slug}: only ${words} words of body copy (need 900 or more)`);
  }
}

// Blog posts (src/copy/blog/*.md): the same rules scripts/audit.mjs enforces on the built pages, checked before the build.
{
  const dir = new URL('../src/copy/blog/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_'));
  const seenTitle = new Map(), seenDesc = new Map(), seenSeo = new Map();
  const cityState = new Map(cities.map((c) => [c.slug, c.state]));
  const parse = (txt) => {
    const m = txt.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    if (!m) return null;
    const fm = {};
    for (const line of m[1].split('\n')) {
      const k = line.match(/^([A-Za-z]+):\s*(.*)$/);
      if (!k) continue;
      let v = k[2].trim();
      try { v = JSON.parse(v); } catch { /* plain scalar */ }
      fm[k[1]] = v;
    }
    return { fm, body: m[2] };
  };
  for (const f of files) {
    const slug = f.replace(/\.md$/, '');
    const at = `blog/${f}`;
    const doc = parse(readFileSync(new URL(f, dir), 'utf8'));
    if (!doc) { err(`${at}: no frontmatter`); continue; }
    const { fm, body } = doc;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) err(`${at}: file name must be a lowercase slug`);
    if (['page', 'state'].includes(slug)) err(`${at}: slug \"${slug}\" collides with /blog/${slug}/`);
    if (!fm.title) err(`${at}: title missing`);
    const tag = fm.seoTitle ?? fm.title ?? '';
    if (tag.length > 60) err(`${at}: <title> text is ${tag.length} chars (max 60). Add a shorter seoTitle.`);
    const d = fm.description ?? '';
    if (d.length < 70 || d.length > 160) err(`${at}: description is ${d.length} chars (need 70-160)`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fm.date ?? ''))) err(`${at}: date must be YYYY-MM-DD`);
    if (fm.state && !stateSlugs.has(fm.state)) err(`${at}: unknown state \"${fm.state}\"`);
    if (fm.citySlug && cityState.get(fm.citySlug) !== fm.state) err(`${at}: citySlug \"${fm.citySlug}\" is not a city of state \"${fm.state}\"`);
    for (const [map, val, label] of [[seenTitle, fm.title, 'title'], [seenDesc, d, 'description'], [seenSeo, tag, 'seoTitle']]) {
      if (!val) continue;
      if (map.has(val)) err(`${at}: duplicate ${label} (also in ${map.get(val)})`);
      map.set(val, f);
    }
    if (/^# /m.test(body)) err(`${at}: body must not contain an H1 (the page title is the H1)`);
    if (/\{\{|EMAIL_PLACEHOLDER|info@packershub\.in|BV Nagar|524004/.test(body)) err(`${at}: placeholder, wrong email or street address in the body (blog posts carry only phone, WhatsApp, email and website)`);
    const words = body.split(/\s+/).filter(Boolean).length;
    if (words < 600) err(`${at}: only ${words} words of body copy`);
  }
}

// area pages + near-town pages ("Near our service locations": /{state}/{city}/near/{town}/, 15 towns per city).
{
  const { allNearPages, nearTownsOf } = await import('../src/data/nearby.js');
  const nearRaw = JSON.parse(readFileSync(new URL('../src/data/nearby-towns.json', import.meta.url), 'utf8'));
  const { areaFacts } = await import('../src/lib/local.js');
  const factsRaw = JSON.parse(readFileSync(new URL('../src/data/area-facts.json', import.meta.url), 'utf8'));
  const reviewsRaw = JSON.parse(readFileSync(new URL('../src/data/local-reviews.json', import.meta.url), 'utf8'));
  const routesN = JSON.parse(readFileSync(new URL('../src/data/routes.json', import.meta.url), 'utf8')).length;
  const areaN = Object.values(areas).reduce((n, l) => n + l.length, 0);
  const citySlugs = new Set(cities.map((c) => c.slug));
  for (const [cs, list] of Object.entries(nearRaw)) {
    if (!citySlugs.has(cs)) { err(`nearby-towns.json: \"${cs}\" is not a city of this site`); continue; }
    if (list.length < 1 || list.length > 16) err(`nearby-towns.json ${cs}: ${list.length} towns, expected 1 to 16 (15 is the target; Anantapur has 16 because Hindupur was added )`);
    const seenSlug = new Set();
    for (const t of list) {
      if (!t.name || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.slug ?? '')) err(`nearby-towns.json ${cs}: bad entry ${JSON.stringify(t)}`);
      if (seenSlug.has(t.slug)) err(`nearby-towns.json ${cs}: duplicate town slug \"${t.slug}\"`);
      seenSlug.add(t.slug);
    }
  }
  // Near-town PIN codes (src/data/near-pincodes.json, supplied by the owner): <city>--<town> of a real near town, 6 digits, and every near town has one.
  // A town can lie across a state border from its city (Kasaragod near Mangaluru, Chintamani near Madanapalle), so the PIN only has to be a real
  // PIN of one of the regions the site's towns lie in: Maharashtra 41-44, Andhra Pradesh and Telangana 50-53, Karnataka 56-59, Tamil Nadu 60-64, Kerala 67-69.
  {
    const pinsRaw = JSON.parse(readFileSync(new URL('../src/data/near-pincodes.json', import.meta.url), 'utf8'));
    const nearKeys = new Set(Object.entries(nearRaw).flatMap(([cs, list]) => list.map((t) => `${cs}--${t.slug}`)));
    for (const [k, v] of Object.entries(pinsRaw)) {
      if (!nearKeys.has(k)) err(`near-pincodes.json: \"${k}\" is not <city>--<town> of a near town`);
      if (!/^[1-9]\d{5}$/.test(String(v)) || !/^(4[1-4]|5[0-3]|5[6-9]|6[0-4]|6[7-9])/.test(String(v))) err(`near-pincodes.json ${k}: \"${v}\" is not a valid PIN code for these five states or their border towns`);
    }
    for (const k of nearKeys) if (!pinsRaw[k]) err(`near-pincodes.json: no PIN code for near town \"${k}\"`);
    // A PIN code written into a hand-written near-town text must be the same one the page shows from near-pincodes.json.
    try {
      const nd = new URL('../src/copy/near/', import.meta.url);
      for (const f of readdirSync(nd).filter((x) => x.endsWith('.md') && !x.startsWith('_'))) {
        const key = f.replace(/\.md$/, '');
        const txt = readFileSync(new URL(f, nd), 'utf8');
        // A text may name another place's PIN on purpose (Lingsugur's text also gives Hutti's), so it only fails when it names PINs and not the page's own.
        const named = [...txt.matchAll(/pin ?code[^.\n]{0,40}?\b([1-9]\d{5})\b|\b([1-9]\d{5})\b[^.\n]{0,20}?pin ?code|\bPIN\b[^.\n]{0,12}?\b([1-9]\d{5})\b/gi)].map((m) => m[1] ?? m[2] ?? m[3]);
        if (pinsRaw[key] && named.length && !new RegExp(`\\b${pinsRaw[key]}\\b`).test(txt)) err(`src/copy/near/${f}: text says PIN ${[...new Set(named)].join(', ')} but near-pincodes.json has ${pinsRaw[key]}`);
      }
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  // Hand-written near-town copy (src/copy/near/<city>--<town>.md): the file must match a real town, and its front matter must be complete.
  {
    const nearDir = new URL('../src/copy/near/', import.meta.url);
    let nearFiles = [];
    try { nearFiles = readdirSync(nearDir).filter((f) => f.endsWith('.md') && !f.startsWith('_')); } catch {}
    const seenTitle = new Map();
    for (const f of nearFiles) {
      const [cs, ts] = f.replace(/\.md$/, '').split('--');
      if (!nearRaw[cs]?.some((t) => t.slug === ts)) { err(`src/copy/near/${f}: no near town \"${ts}\" in city \"${cs}\" (file name must be <city-slug>--<town-slug>.md)`); continue; }
      const txt = readFileSync(new URL(f, nearDir), 'utf8');
      const fmBlock = (txt.match(/^---\n([\s\S]*?)\n---/) ?? [])[1] ?? '';
      for (const k of ['title', 'description', 'h1', 'faq']) if (!new RegExp(`^${k}:`, 'm').test(fmBlock)) err(`src/copy/near/${f}: front matter has no \"${k}\"`);
      const title = (fmBlock.match(/^title:\s*\"(.*)\"/m) ?? [])[1] ?? '';
      if (title.length > 90) err(`src/copy/near/${f}: title is ${title.length} characters (90 or fewer; 60 is what Google usually shows)`);
      if (title && seenTitle.has(title)) err(`src/copy/near/${f}: same title as ${seenTitle.get(title)}`);
      seenTitle.set(title, f);
      for (const m of txt.matchAll(/\]\((\/[^)]*)\)/g)) {
        const parts = m[1].split('/').filter(Boolean);
        if (parts.length === 4 && parts[2] === 'near' && !nearRaw[parts[1]]?.some((t) => t.slug === parts[3])) err(`src/copy/near/${f}: link ${m[1]} points to a near town that does not exist`);
      }
    }
    console.log(`Near-town copy files: ${nearFiles.length} of ${allNearPages.length} near-town pages have hand-written text.`);
  }
  for (const c of cities) if (nearTownsOf(c).length && nearTownsOf(c).length < 15) console.warn(`check-data: ${c.name} has ${nearTownsOf(c).length} near towns (15 is the target)`);
  const total = 1 + states.length + cities.length + routesN + areaN + allNearPages.length;
  // Verified facts: key must be <city>--<area>; a pincode must be 6 digits and belong to the city's state.
  const pinOk = { 'andhra-pradesh': /^5[0-3]/, telangana: /^5[0-3]/, 'tamil-nadu': /^6[0-4]/, karnataka: /^5[6-9]/, kerala: /^6[7-9]/ };
  for (const [k, f] of Object.entries(factsRaw)) {
    const [cs, as] = k.split('--');
    const city = cities.find((c) => c.slug === cs);
    if (!city || !areas[cs]?.some((a) => a.slug === as)) { err(`area-facts.json: "${k}" is not <city>--<area> of a real area`); continue; }
    if (f.pincode && (!/^[1-9]\d{5}$/.test(String(f.pincode)) || !pinOk[city.state].test(String(f.pincode)))) err(`area-facts.json ${k}: pincode ${f.pincode} is not a valid ${city.stateName} pincode`);
    if (f.landmarks && !(Array.isArray(f.landmarks) && f.landmarks.every((x) => typeof x === 'string' && x.trim()))) err(`area-facts.json ${k}: landmarks must be a list of names`);
    if (f.pincode === undefined && !(f.landmarks?.length || f.note || f.faq?.length)) err(`area-facts.json ${k}: empty entry`);
  }
  // Reviews must be real: every one needs a name, 1-5 stars, a date, 40+ characters of text and a source.
  for (const [k, list] of Object.entries(reviewsRaw)) {
    const [cs, as] = k.split('--');
    if (!cities.some((c) => c.slug === cs) || (as && !areas[cs]?.some((a) => a.slug === as))) err(`local-reviews.json: "${k}" is not a city or <city>--<area>`);
    for (const r of list) if (!r.name || !Number.isInteger(r.rating) || r.rating < 1 || r.rating > 5 || !r.date || String(r.text ?? '').trim().length < 40 || !r.source) err(`local-reviews.json ${k}: a review needs name, rating 1-5, date, source and 40+ characters of text`);
  }
  // rate-facts.json (read by the AI assistant in the Worker) must match the city price tables.
  const rf = JSON.parse(readFileSync(new URL('../src/data/rate-facts.json', import.meta.url), 'utf8'));
  for (const c of cities) {
    const card = parseRates(readFileSync(new URL(`../src/copy/cities/${c.slug}.md`, import.meta.url), 'utf8'));
    if (JSON.stringify(rf[c.slug]) !== JSON.stringify({ near: card.near, far: card.far, store: card.store })) err(`rate-facts.json is out of step with ${c.slug}.md (run npm run build:facts)`);
  }
  const withFacts = Object.keys(factsRaw).length;
  console.log(`Local pages: ${areaN} areas, ${allNearPages.length} near-town pages, ${total} pages in total. Verified facts for ${withFacts} areas, real reviews for ${Object.keys(reviewsRaw).length} areas/cities.`);
  // `areaFacts` is imported so a broken facts file fails here, not at build time
  for (const k of Object.keys(factsRaw)) { const [cs, as] = k.split('--'); const city = cities.find((c) => c.slug === cs); const area = areas[cs]?.find((a) => a.slug === as); if (city && area) areaFacts(city, area); }
}

// Service pages (src/data/service-pages.js): unique slugs that cannot collide with another route, complete fields, valid links,
// and none of the promises the site has retired (insurance on every move, no hidden charges, GST-compliant billing, guaranteed slots, pan-India).
{
  const { servicePages } = await import('../src/data/service-pages.js');
  const pageSlugs = new Set(readdirSync(new URL('../src/copy/pages/', import.meta.url)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.replace(/\.md$/, '')));
  const bad = /100\s?%|insured on every|on every move|every move|no hidden|hidden charge|all-inclusive|gst[- ]compliant|pan[- ]india|same-day|next-day|(same|next) day (slot|booking|service|shift|delivery|move)|guarantee/i;
  const slugs = new Set(servicePages.map((s) => s.slug));
  if (slugs.size !== servicePages.length) err('service-pages.js has a duplicate slug');
  for (const s of servicePages) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.slug)) err(`service page: bad slug "${s.slug}"`);
    if (reserved.has(s.slug) || stateSlugs.has(s.slug) || pageSlugs.has(s.slug) || s.slug.startsWith('packers-and-movers-')) err(`service page "${s.slug}" collides with another route`);
    for (const f of ['name', 'shortName', 'icon', 'updated', 'metaTitle', 'metaDescription', 'h1', 'lede', 'definition']) if (!String(s[f] ?? '').trim()) err(`service page ${s.slug}: missing ${f}`);
    if (s.metaTitle.length > 65) err(`service page ${s.slug}: metaTitle is ${s.metaTitle.length} characters (max 65)`);
    if (s.metaDescription.length < 90 || s.metaDescription.length > 175) err(`service page ${s.slug}: metaDescription is ${s.metaDescription.length} characters (90-175)`);
    if (!Array.isArray(s.highlights) || s.highlights.length < 4) err(`service page ${s.slug}: needs at least 4 highlights`);
    if (!Array.isArray(s.process) || s.process.length < 3 || s.process.some((p) => !p.title || !p.desc)) err(`service page ${s.slug}: needs at least 3 complete process steps`);
    if (!Array.isArray(s.quoteInputs) || s.quoteInputs.length < 3) err(`service page ${s.slug}: needs at least 3 quoteInputs`);
    if (!Array.isArray(s.faqs) || s.faqs.length < 3 || s.faqs.some((f) => !f.q || !f.a)) err(`service page ${s.slug}: needs at least 3 complete FAQs`);
    for (const r of s.related ?? []) if (!slugs.has(r) || r === s.slug) err(`service page ${s.slug}: related "${r}" is not another service page`);
    const text = JSON.stringify([s.metaTitle, s.metaDescription, s.h1, s.lede, s.definition, s.highlights, s.process, s.quoteInputs, s.faqs]);
    const m = bad.exec(text);
    if (m) err(`service page ${s.slug}: contains the retired promise "${m[0]}"`);
  }
  if (servicePages.length !== 9) err(`expected 9 service pages, found ${servicePages.length}`);
}

if (errors.length) {
  console.error('Data check failed:\n - ' + errors.join('\n - '));
  process.exit(1);
}
console.log(`Data check passed: ${states.length} states, ${cities.length} cities, ${seen.size} unique city URLs, 30 route pages, 9 service pages, ${readdirSync(new URL('../src/copy/blog/', import.meta.url)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).length} blog posts.`);

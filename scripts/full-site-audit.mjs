// Full-site audit for the page structure (1 home + 5 states + 100 cities + 30 routes + area pages + near-town pages).   npm run audit:full           (checks an existing dist/)
//                                                 npm run audit:full -- --build (runs npm run build first, with a 4 GB heap, and reports time and memory errors)
// Exits 1 on any ERROR. It checks what scripts/audit.mjs does not: page counts per type, thin content, the collapsible footer,
// breadcrumb depth, the split sitemaps, and that every page is unique. Run scripts/audit.mjs as well (npm run audit:full does both).
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, relative } from 'node:path';

const ROOT = new URL('../', import.meta.url).pathname;
const DIST = join(ROOT, 'dist/');
const ORIGIN = 'https://www.packershub.in';
const NEAR = JSON.parse(readFileSync(new URL('../src/data/nearby-towns.json', import.meta.url), 'utf8')); // { city slug: [{ name, slug }] }
const nearCount = Object.values(NEAR).reduce((n, l) => n + l.length, 0);
const EXPECT = { home: 1, states: 5, cities: 100, routes: 30, areas: 1570, near: nearCount };
const EXPECT_TOTAL = Object.values(EXPECT).reduce((a, b) => a + b, 0);
const MIN_WORDS = { area: 450, near: 450, city: 800, route: 800 };
const errors = [], warns = [];
const E = (u, m) => errors.push(`${u}: ${m}`);
const W = (u, m) => warns.push(`${u}: ${m}`);

/* ---- optional: build first */
if (process.argv.includes('--build')) {
  const t0 = Date.now();
  const r = spawnSync('npm', ['run', 'build'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --max-old-space-size=4096`.trim() }, maxBuffer: 1 << 28 });
  const out = `${r.stdout}\n${r.stderr}`;
  const secs = Math.round((Date.now() - t0) / 1000);
  console.log(`npm run build: exit ${r.status}, ${secs} s`);
  const built = /(\d[\d,]*)\s+page\(s\)\s+built/i.exec(out);
  if (built) console.log(`Astro reports ${built[1]} page(s) built.`);
  if (r.status !== 0) { console.error(out.split('\n').slice(-40).join('\n')); E('build', `npm run build failed (exit ${r.status})`); }
  if (/heap out of memory|ERR_WORKER_OUT_OF_MEMORY|FATAL ERROR/i.test(out)) E('build', 'out-of-memory error during the build: raise --max-old-space-size or split the build');
  if (/\b(ENOENT|route collision|conflicting routes|Could not render)\b/i.test(out)) E('build', 'routing error reported by Astro: ' + (out.match(/.*(ENOENT|collision|conflicting routes|Could not render).*/i) || [''])[0].slice(0, 160));
  if (built && Number(built[1].replace(/,/g, '')) < EXPECT_TOTAL) W('build', `Astro reports ${built[1]} pages; the structure alone is ${EXPECT_TOTAL} plus blog, tools and information pages`);
}

if (!existsSync(DIST)) { console.error('dist/ not found. Run npm run build first (or pass --build).'); process.exit(1); }
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(DIST);
const pages = files.filter((f) => f.endsWith('index.html'));
const urlOf = (f) => '/' + relative(DIST, f).replace(/index\.html$/, '').replace(/\\/g, '/');
const read = (f) => readFileSync(f, 'utf8');

/* ---- data the pages were built from */
const states = [...read(join(ROOT, 'src/data/states.js')).matchAll(/slug: '([a-z-]+)'/g)].map((m) => m[1]);
const routeSlugs = new Set(JSON.parse(read(join(ROOT, 'src/data/routes.json'))).map((r) => r.slug));
const stateSet = new Set(states);
const reserved = new Set(['blog', 'contact', 'trust', 'driver', 'staff', 'pay', 'offline', 'moving-cost-estimator', 'ai-video-survey', 'track-your-move', 'about', 'services', 'privacy', 'terms', 'franchise', 'packers-and-movers-routes']);

/* ---- classify every built page */
const kind = {};
const byKind = { home: [], states: [], cities: [], routes: [], areas: [], near: [] };
for (const f of pages) {
  const u = urlOf(f);
  const seg = u.split('/').filter(Boolean);
  let k = null;
  if (u === '/') k = 'home';
  else if (seg.length === 1 && stateSet.has(seg[0])) k = 'states';
  else if (seg.length === 1 && routeSlugs.has(seg[0])) k = 'routes';
  else if (stateSet.has(seg[0]) && seg.length === 2) k = 'cities';
  else if (stateSet.has(seg[0]) && seg.length === 3) k = 'areas';
  else if (stateSet.has(seg[0]) && seg.length === 4 && seg[2] === 'near') k = 'near';
  if (k) { kind[u] = k; byKind[k].push(f); }
}
const got = Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, v.length]));
let total = 0;
for (const [k, want] of Object.entries(EXPECT)) {
  total += got[k];
  if (got[k] !== want) E(`page count ${k}`, `${got[k]} built, expected ${want}`);
}
console.log('Pages built:', got, `=> ${total} of ${EXPECT_TOTAL}`);
if (new Set(Object.keys(kind)).size !== total) E('urls', 'URL collision: two pages share an output path');

/* ---- sitemaps */
const sm = (f) => (existsSync(join(DIST, f)) ? read(join(DIST, f)) : '');
const locs = (x) => [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(ORIGIN, ''));
const index = sm('sitemap.xml');
if (!/<sitemapindex/.test(index)) E('sitemap.xml', 'must be a <sitemapindex>');
const subFiles = locs(index).map((u) => u.replace(/^\//, ''));
for (const need of ['sitemap-core.xml', 'sitemap-areas.xml', 'sitemap-near.xml']) {
  if (!subFiles.includes(need)) E('sitemap.xml', `index does not list ${need}`);
  if (!sm(need)) E(need, 'missing from dist');
}
const inSitemap = {};
for (const f of subFiles) {
  // sitemap-images.xml (v17.42) repeats page URLs on purpose: it only attaches images to pages that sit in the other sitemaps.
  if (f === 'sitemap-images.xml') {
    for (const m of sm(f).matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) if (!/^\d{4}-\d{2}-\d{2}$/.test(m[1])) E(f, `bad lastmod ${m[1]}`);
    continue;
  }
  const urls = locs(sm(f));
  if (urls.length > 50000) E(f, `${urls.length} URLs (max 50,000)`);
  if (new Set(urls).size !== urls.length) E(f, 'duplicate URL');
  for (const u of urls) {
    (inSitemap[u] ??= []).push(f);
    if (!existsSync(join(DIST, u.replace(/^\//, ''), 'index.html')) && u !== '/') E(f, `lists a page that was not built: ${u}`);
  }
  for (const m of sm(f).matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) if (!/^\d{4}-\d{2}-\d{2}$/.test(m[1])) E(f, `bad lastmod ${m[1]}`);
}
for (const [u, list] of Object.entries(inSitemap)) if (list.length > 1) E('sitemaps', `${u} is in more than one sitemap: ${list.join(', ')}`);
const expectFile = { areas: 'sitemap-areas.xml', near: 'sitemap-near.xml' };

/* ---- per page checks */
const text = (html) => {
  const main = (html.match(/<main[\s\S]*?<\/main>/) || [''])[0];
  return main.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').split(/\s+/).filter(Boolean);
};
const seen = { title: {}, desc: {}, h1: {} };
const words = { area: [], near: [], city: [], route: [] };
let indexableLocal = 0, noindexLocal = 0;
const depth = { cities: 3, areas: 4, near: 4 };
for (const [u, k] of Object.entries(kind)) {
  const f = join(DIST, u.replace(/^\//, ''), 'index.html');
  const html = read(f);
  const get = (re) => (html.match(re) || [])[1];
  const title = get(/<title>([^<]*)<\/title>/), desc = get(/<meta name="description" content="([^"]*)"/);
  const h1 = (get(/<h1[^>]*>([\s\S]*?)<\/h1>/) || '').replace(/<[^>]+>/g, '').trim();
  const noindex = /noindex/.test(get(/<meta name="robots" content="([^"]*)"/) || '');
  for (const [m, v] of [['title', title], ['desc', desc], ['h1', h1]]) if (v) (seen[m][v] ??= []).push(u);

  // thin content (visible words inside <main>)
  const n = text(html).length;
  const gate = k === 'areas' ? 'area' : k === 'near' ? 'near' : k === 'cities' ? 'city' : k === 'routes' ? 'route' : null;
  if (gate) { words[gate].push(n); if (n < MIN_WORDS[gate]) E(u, `thin content: ${n} words in <main> (minimum ${MIN_WORDS[gate]})`); }

  if (k === 'areas' || k === 'near') {
    noindex ? noindexLocal++ : indexableLocal++;
    if (!noindex && !(inSitemap[u] ?? []).includes(expectFile[k])) E(u, `indexable but not in ${expectFile[k]}`);
    if (noindex && inSitemap[u]) E(u, 'noindex page is listed in a sitemap');
    const faqs = (html.match(/<details>\s*<summary>/g) || []).length;
    const wantFaqs = k === 'near' ? 5 : 4;
    if (faqs !== wantFaqs) E(u, `${faqs} FAQ questions, need exactly ${wantFaqs}`);
    if (!/class="qa"/.test(html)) E(u, 'no .qa answer-first paragraph');
    if (!/data-local-agent/.test(html)) W(u, 'AI assistant card missing');
  }
  if (k === 'cities' || k === 'areas' || k === 'near') {
    // collapsible footer: panel A (15 area links) and, for a city with a near-town list, panel B ("Near Our Service Locations", up to 15 links); no link to itself
    const foot = (html.match(/<section[^>]*id="service-locations"[\s\S]*?<\/section>/) || [''])[0];
    const dets = [...foot.matchAll(/<details[^>]*>([\s\S]*?)<\/details>/g)].map((m) => m[1]);
    const nearN = (NEAR[u.split('/').filter(Boolean)[1]] ?? []).length;
    const wantPanels = nearN ? 2 : 1;
    if (dets.length !== wantPanels) E(u, `local footer has ${dets.length} <details> panels, need ${wantPanels}`);
    for (const [i, d] of dets.entries()) {
      const hrefs = [...d.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)"/g)].map((m) => m[1]);
      const wantLinks = i ? Math.min(15, nearN) : 15;
      if (hrefs.length !== wantLinks) E(u, `footer section ${i ? 'B' : 'A'} has ${hrefs.length} links, need ${wantLinks}`);
      if (hrefs.includes(u)) E(u, 'footer links to the page it is on');
      if (new Set(hrefs).size !== hrefs.length) E(u, `footer section ${i ? 'B' : 'A'} repeats a link`);
      for (const h of hrefs) if (!existsSync(join(DIST, h.replace(/^\//, ''), 'index.html'))) E(u, `footer link does not resolve: ${h}`);
    }
    if (!/<summary[^>]*>/.test(foot)) E(u, 'footer has no <summary>');
    // breadcrumb: visible trail and BreadcrumbList JSON-LD of the right depth, last item = this page
    const crumbs = (html.match(/<nav class="crumbs[\s\S]*?<\/nav>/) || [''])[0];
    const visible = (crumbs.match(/<li>/g) || []).length;
    if (visible !== depth[k]) E(u, `breadcrumb shows ${visible} levels, need ${depth[k]}`);
    let ok = false;
    for (const b of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try {
        const bl = (JSON.parse(b[1])['@graph'] ?? []).find((x) => x['@type'] === 'BreadcrumbList');
        if (bl) {
          ok = true;
          if (bl.itemListElement.length !== depth[k]) E(u, `BreadcrumbList has ${bl.itemListElement.length} items, need ${depth[k]}`);
          if (bl.itemListElement.at(-1)?.item !== ORIGIN + u) E(u, 'BreadcrumbList last item is not this page');
          bl.itemListElement.forEach((it, i) => it.position !== i + 1 && E(u, 'BreadcrumbList positions are not 1..n'));
        }
      } catch { E(u, 'JSON-LD does not parse'); }
    }
    if (!ok) E(u, 'no BreadcrumbList JSON-LD');
  }
  if (/\{[a-zA-Z0-9]+\}|undefined|NaN|\[object/.test(text(html).join(' '))) E(u, 'unfilled token, undefined or NaN in visible text');
}
for (const [m, label] of [['title', 'title'], ['desc', 'meta description'], ['h1', 'h1']]) {
  for (const [v, urls] of Object.entries(seen[m])) if (urls.length > 1) E(urls[0], `duplicate ${label} on ${urls.length} pages: ${urls.slice(0, 3).join(', ')}`);
}
const stat = (a) => (a.length ? `min ${Math.min(...a)}, avg ${Math.round(a.reduce((x, y) => x + y, 0) / a.length)}` : 'none');
console.log(`Words in <main>: areas ${stat(words.area)}; near-town pages ${stat(words.near)}; cities ${stat(words.city)}; routes ${stat(words.route)}.`);
console.log(`Area + near-town pages: ${indexableLocal} indexable, ${noindexLocal} noindex.`);

/* ---- llms files */
const llms = sm('llms.txt'), llmsFull = sm('llms-full.txt');
if (!llms) E('llms.txt', 'missing');
else {
  for (const need of ['Andhra Pradesh', 'Telangana', 'Tamil Nadu', 'Karnataka', 'Kerala', 'Moving routes', 'sitemap-near.xml']) if (!llms.includes(need)) E('llms.txt', `missing "${need}"`);
  const cityLines = (llms.match(/^- \[Packers and movers in .+\]\(https:\/\/www\.packershub\.in\/[a-z-]+\/[a-z0-9-]+\/\)/gm) || []).length;
  if (cityLines !== 100) E('llms.txt', `${cityLines} city lines, expected 100`);
  const routeLines = (llms.match(/^- \[Packers and movers [^\]]+ to [^\]]+\]\(https:\/\/www\.packershub\.in\/packers-and-movers-[a-z0-9-]+-to-[a-z0-9-]+\/\)/gm) || []).length;
  if (routeLines !== 30) E('llms.txt', `${routeLines} route lines, expected 30`);
}
if (!llmsFull) E('llms-full.txt', 'missing'); else if (llmsFull.length < 50000) W('llms-full.txt', 'looks too short');

/* ---- verdict */
console.log(`Audited ${total} structure pages.`);
warns.slice(0, 30).forEach((w) => console.log('WARN  ' + w));
if (warns.length > 30) console.log(`... ${warns.length - 30} more warnings`);
if (errors.length) {
  errors.slice(0, 80).forEach((e) => console.error('ERROR ' + e));
  if (errors.length > 80) console.error(`... ${errors.length - 80} more errors`);
  console.error(`\n${errors.length} error(s).`);
  process.exit(1);
}
console.log('Full-site audit passed with no errors.');

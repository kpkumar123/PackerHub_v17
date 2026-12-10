// Post-build SEO/GEO/AEO audit of dist/. Run:  npm run build && npm run audit
// Exits 1 on any ERROR. WARN lines are advisory.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const ORIGIN = 'https://packershub.in';
if (!existsSync(DIST)) { console.error('dist/ not found. Run npm run build first.'); process.exit(1); }

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(DIST);
const pages = files.filter((f) => f.endsWith('index.html') || f.endsWith('404.html'));
const errors = [], warns = [];
const seen = { title: {}, desc: {}, h1: {} };
const inbound = {};
const E = (p, m) => errors.push(`${p}: ${m}`);
const W = (p, m) => warns.push(`${p}: ${m}`);

const urlOf = (f) => {
  const rel = '/' + relative(DIST, f).replace(/index\.html$/, '').replace(/\\/g, '/');
  return rel;
};
const resolves = (href) => {
  const p = decodeURIComponent(href.split('#')[0].split('?')[0]);
  if (!p || p === '/') return true;
  const clean = p.replace(/^\//, '');
  return existsSync(join(DIST, clean)) && !statSync(join(DIST, clean)).isDirectory()
    ? true
    : existsSync(join(DIST, clean, 'index.html')) || existsSync(join(DIST, clean.replace(/\/$/, '') + '.html'));
};

// sitemap.xml is an index; the URLs live in sitemap-core / areas / near / blog. `sitemap` below is all of them together.
const readIf = (f) => (existsSync(join(DIST, f)) ? readFileSync(join(DIST, f), 'utf8') : '');
const sitemapIndex = readIf('sitemap.xml');
const sitemap = [...sitemapIndex.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => readIf(m[1].split('/').pop())).join('\n');
for (const need of ['sitemap.xml', 'sitemap-all.xml', 'sitemap-core.xml', 'sitemap-areas.xml', 'sitemap-near.xml', 'robots.txt', 'llms.txt', 'llms-full.txt', 'facts.json', 'og-image.png', 'manifest.webmanifest', '_headers', '_redirects', 'moving-cost-estimator/index.html', 'ai-video-survey/index.html', 'track-your-move/index.html', 'trust/index.html', 'driver/index.html', 'staff/index.html', 'pay/index.html', 'offline/index.html', 'sw.js', 'icon-maskable-512.png']) {
  if (!existsSync(join(DIST, need))) E(need, 'missing from dist');
}

let indexable = 0;
for (const f of pages) {
  const url = urlOf(f);
  const html = readFileSync(f, 'utf8');
  // Images: every <img> needs alt text and width/height (no layout jump); /uploads/ images must exist in dist/.
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0];
    if (!/\balt=/.test(tag)) E(urlOf(f), `image without alt text: ${tag.slice(0, 80)}`);
    if (!/\bwidth=/.test(tag) || !/\bheight=/.test(tag)) W(urlOf(f), `image without width/height: ${tag.slice(0, 80)}`);
    const u = /\bsrc="(\/uploads\/[^"]+)"/.exec(tag);
    if (u && !existsSync(join(DIST, u[1]))) E(urlOf(f), `image file missing from the build: ${u[1]}`);
  }
  const is404 = f.endsWith('404.html');
  const get = (re) => (html.match(re) || [])[1];

  const title = get(/<title>([^<]*)<\/title>/);
  const desc = get(/<meta name="description" content="([^"]*)"/);
  const canon = get(/<link rel="canonical" href="([^"]*)"/);
  const robots = get(/<meta name="robots" content="([^"]*)"/) || '';
  const noindex = /noindex/.test(robots);

  if (!title) E(url, 'missing <title>'); else {
    // City landing pages (/state/city/) use one fixed title pattern, so the 16 longest city names are allowed up to 70.
    const max = /^\/[a-z-]+\/[a-z0-9-]+\/$/.test(url) && !url.startsWith('/blog/') ? 70 : 60;
    if (title.length > max) E(url, `title is ${title.length} chars (max ${max})`);
  }
  if (!desc) E(url, 'missing meta description'); else if (desc.length < 70 || desc.length > 160) E(url, `description is ${desc.length} chars (need 70-160)`);
  if (title) (seen.title[title] ??= []).push(url);
  if (desc) (seen.desc[desc] ??= []).push(url);
  const h1text = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1]?.replace(/<[^>]+>/g, '').trim();
  if (h1text) (seen.h1[h1text] ??= []).push(url);
  const h1s = (html.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) E(url, `${h1s} <h1> elements (need exactly 1)`);
  if (!/<html lang="en-IN"/.test(html)) E(url, 'html lang is not en-IN');
  if (!/name="viewport"/.test(html)) E(url, 'missing viewport meta');
  if ((html.match(/<main[\s>]/g) || []).length !== 1) E(url, 'need exactly one <main>');
  if (!/class="skip"/.test(html)) E(url, 'missing skip link');
  if (!is404) {
    const expect = ORIGIN + url;
    if (canon !== expect) E(url, `canonical is ${canon}, expected ${expect}`);
    if (!/hreflang="en-IN"/.test(html)) E(url, 'missing hreflang');
  }
  for (const prop of ['og:title', 'og:description', 'og:image', 'og:url']) {
    if (!html.includes(`property="${prop}"`)) E(url, `missing ${prop}`);
  }
  if (!html.includes('name="twitter:card"')) E(url, 'missing twitter:card');
  for (const m of html.matchAll(/<img\b[^>]*>/g)) if (!/\balt=/.test(m[0])) E(url, 'img without alt');

  // JSON-LD must parse and contain the business entity
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (!blocks.length) E(url, 'no JSON-LD');
  for (const b of blocks) {
    try {
      const data = JSON.parse(b[1]);
      const types = JSON.stringify(data['@graph'] ?? data);
      if (!types.includes('MovingCompany')) E(url, 'JSON-LD has no MovingCompany');
      if (/"ratingValue"/.test(types) && !/"reviewCount"/.test(types)) E(url, 'rating without reviewCount');
    } catch { E(url, 'JSON-LD does not parse'); }
  }

  // answer-first block, visible freshness, speakable target
  if (!is404) {
    if (!/class="qa"/.test(html) && !/class="qa /.test(html) && url !== '/contact/' && !/\/(privacy|terms)\/$/.test(url)) W(url, 'no .qa answer-first paragraph');
    if (!/<time datetime="\d{4}-\d{2}-\d{2}"/.test(html)) E(url, 'no visible <time> last-updated date');
    for (const m of html.matchAll(/<img\b[^>]*>/g)) if (!/\bwidth=/.test(m[0]) || !/\bheight=/.test(m[0])) E(url, 'img without width/height');
    for (const m of html.matchAll(/<table\b[\s\S]*?<\/table>/g)) if (!/<th\b/.test(m[0])) E(url, 'table without header cells');
  }
  // JSON-LD integrity: every {"@id": ...} reference must be defined in the same graph; no rating without real reviews
  for (const b of blocks) {
    try {
      const data = JSON.parse(b[1]);
      const json = JSON.stringify(data);
      const ids = new Set((data['@graph'] ?? []).map((n) => n['@id']).filter(Boolean));
      for (const r of new Set([...json.matchAll(/"@id":"([^"]+)"/g)].map((m) => m[1]))) if (!ids.has(r)) E(url, `JSON-LD @id not defined: ${r}`);
      if (!/"hasMap"/.test(json)) E(url, 'JSON-LD business has no hasMap');
      // FAQPage must match the visible questions
      const faqNode = (data['@graph'] ?? []).find((n) => n['@type'] === 'FAQPage');
      if (faqNode) {
        const visible = [...html.matchAll(/<summary>([\s\S]*?)<\/summary>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim());
        for (const q of faqNode.mainEntity) if (!visible.some((v) => v === q.name.trim())) E(url, `FAQ schema question not visible on page: ${q.name.slice(0, 50)}`);
      }
      // Offer prices in schema must appear on the page
      for (const o of (data['@graph'] ?? []).flatMap((n) => [].concat(n.offers ?? []))) {
        const min = o?.priceSpecification?.minPrice;
        if (min != null && !html.includes('₹' + Number(min).toLocaleString('en-US'))) E(url, `schema price ${min} not shown on page`);
      }
    } catch { /* already reported above */ }
  }
  // count inbound internal links for the orphan check
  for (const m of html.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)/g)) inbound[m[1]] = (inbound[m[1]] ?? 0) + 1;

  // the three action buttons
  for (const need of ['data-chat-open', 'fab-wa', 'fab-call']) if (!html.includes(need)) E(url, `missing action button (${need})`);

  // internal links must resolve to a built file
  for (const m of html.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)/g)) {
    if (!resolves(m[1])) E(url, `broken internal link ${m[1]}`);
  }
  // og:image file must exist
  const og = get(/property="og:image" content="([^"]*)"/);
  if (og && !existsSync(join(DIST, og.replace(ORIGIN, '')))) E(url, `og:image file missing (${og})`);

  if (!is404 && !noindex) {
    indexable++;
    if (!sitemap.includes(`<loc>${ORIGIN}${url}</loc>`)) E(url, 'not listed in sitemap.xml');
  }
}

for (const [k, label] of [['title', 'title'], ['desc', 'meta description'], ['h1', 'h1']]) {
  for (const [text, urls] of Object.entries(seen[k])) if (urls.length > 1) E(urls[0], `duplicate ${label} on ${urls.length} pages: ${urls.slice(0, 3).join(', ')}`);
}
// every indexable page must receive at least one internal link, and the sitemap must carry real lastmod dates
for (const m of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
  const path = m[1].replace(ORIGIN, '');
  if (path !== '/' && !inbound[path]) E(path, 'orphan page: no internal link points to it');
}
if (/<changefreq>|<priority>/.test(sitemap)) W('sitemap.xml', 'changefreq/priority present (Google ignores them)');
for (const m of sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) if (!/^\d{4}-\d{2}-\d{2}$/.test(m[1])) E('sitemap.xml', `bad lastmod ${m[1]}`);

// robots.txt: every group must keep the private paths closed
const robots = existsSync(join(DIST, 'robots.txt')) ? readFileSync(join(DIST, 'robots.txt'), 'utf8') : '';
for (const g of robots.split(/\n\s*\n/).filter((x) => /User-agent/i.test(x))) {
  if (!/Disallow: \/admin\//.test(g)) E('robots.txt', `group without Disallow /admin/: ${g.split('\n')[0]}`);
}
if (!/Sitemap: https:\/\/packershub\.in\/sitemap\.xml/.test(robots)) E('robots.txt', 'Sitemap line missing');
if (!/Sitemap: https:\/\/packershub\.in\/sitemap-all\.xml/.test(robots)) E('robots.txt', 'sitemap-all.xml line missing');

// llms.txt / llms-full.txt
const llms = existsSync(join(DIST, 'llms.txt')) ? readFileSync(join(DIST, 'llms.txt'), 'utf8') : '';
if (!/^# /.test(llms) || !/^> /m.test(llms)) E('llms.txt', 'needs an H1 and a blockquote summary');
if (!llms.includes('llms-full.txt')) E('llms.txt', 'does not link llms-full.txt');
if (!existsSync(join(DIST, 'llms-full.txt'))) E('llms-full.txt', 'missing from dist');
else if (readFileSync(join(DIST, 'llms-full.txt'), 'utf8').length < 50000) W('llms-full.txt', 'looks too short');

// v14: every area page must be built, the private pages must stay noindex, the tools must be wired in.
const built = (rel) => existsSync(join(DIST, rel, 'index.html')) ? readFileSync(join(DIST, rel, 'index.html'), 'utf8') : '';
const areaPages = pages.filter((f) => /^\/[a-z-]+\/[a-z0-9-]+\/[a-z0-9-]+\/$/.test(urlOf(f)) && !/^\/(blog)\//.test(urlOf(f)));
const expectedAreas = Object.values(JSON.parse(readFileSync(new URL('../src/data/local-areas.json', import.meta.url), 'utf8'))).reduce((n, l) => n + l.length, 0);
if (areaPages.length !== expectedAreas) E('area pages', `${areaPages.length} built, expected ${expectedAreas} (one per entry in src/data/local-areas.json)`);
for (const rel of ['driver', 'staff', 'pay', 'offline']) if (!/noindex/.test(built(rel))) E(`/${rel}/`, 'must be noindex');
if (!/data-houses/.test(built('moving-cost-estimator')) || !/est-data/.test(built('moving-cost-estimator'))) E('/moving-cost-estimator/', 'estimator markup or rate data missing');
if (!/data-survey/.test(built('ai-video-survey')) || !/est-data/.test(built('ai-video-survey'))) E('/ai-video-survey/', 'video survey tool markup missing');
if (!/media-src[^;]*blob:/.test(readFileSync(join(DIST, '_headers'), 'utf8'))) E('_headers', 'media-src blob: missing: the video survey cannot read the customer video');
const estHtml = built('moving-cost-estimator');
try { const est = JSON.parse((estHtml.match(/<script type="application\/json" id="est-data">([\s\S]*?)<\/script>/) || [])[1]); if (Object.keys(est.cards).length !== 100) E('/moving-cost-estimator/', `rate cards for ${Object.keys(est.cards).length} cities, expected 100`); } catch { E('/moving-cost-estimator/', 'est-data JSON does not parse'); }
if (!/geolocation=\(self\)/.test(readFileSync(join(DIST, '_headers'), 'utf8'))) E('_headers', 'geolocation=(self) missing: the driver page cannot share position');
// PWA and payments
{
  const sw = existsSync(join(DIST, 'sw.js')) ? readFileSync(join(DIST, 'sw.js'), 'utf8') : '';
  if (!/const BUILD = '\d{14}'/.test(sw)) E('sw.js', 'build stamp missing (the __BUILD__ placeholder was not replaced)');
  if (!sw.includes("'/offline/'")) E('sw.js', 'does not precache /offline/');
  const mf = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8'));
  for (const need of ['any', 'maskable']) if (!mf.icons.some((i) => i.purpose === need && i.sizes === '512x512')) E('manifest.webmanifest', `no 512 ${need} icon`);
  for (const i of mf.icons) if (!existsSync(join(DIST, i.src.replace(/^\//, '')))) E('manifest.webmanifest', `icon file missing ${i.src}`);
  for (const k of ['name', 'short_name', 'start_url', 'scope', 'display', 'theme_color', 'background_color', 'id']) if (!mf[k]) E('manifest.webmanifest', `missing ${k}`);
  const hdr = readFileSync(join(DIST, '_headers'), 'utf8');
  for (const need of ['https://checkout.razorpay.com', 'https://api.razorpay.com', "worker-src 'self'", 'Service-Worker-Allowed']) if (!hdr.includes(need)) E('_headers', `missing ${need}`);
  for (const rel of ['', 'contact', 'pay']) {
    const h = rel ? built(rel) : readFileSync(join(DIST, 'index.html'), 'utf8');
    if (!/data-pwa-install/.test(h)) E(`/${rel}`, 'PWA component missing');
    if (!/rel="manifest"/.test(h)) E(`/${rel}`, 'manifest link missing');
  }
  if (!/api\/pay\/order/.test(built('pay'))) W('/pay/', 'pay script does not call /api/pay/order');
}
// the 30 city-to-city route pages and their hub.
{
  const routes = JSON.parse(readFileSync(new URL('../src/data/routes.json', import.meta.url), 'utf8'));
  const hub = built('packers-and-movers-routes');
  if (!hub) E('/packers-and-movers-routes/', 'routes hub missing from dist');
  for (const r of routes) {
    const h = built(r.slug);
    const u = `/${r.slug}/`;
    if (!h) { E(u, 'route page missing from dist'); continue; }
    if (/noindex/.test(h)) E(u, 'route page must be indexable');
    if (!hub.includes(`href="${u}"`)) E(u, 'not linked from the routes hub');
    if (!h.includes('Fully Packing') || !/<td>₹[\d,]+<\/td>/.test(h)) E(u, 'price table missing');
    if ((h.match(/<summary>/g) || []).length < 5) E(u, 'fewer than 5 FAQ questions');
    if (!/"@type":"Service"[^}]*Packers and movers from /.test(h) && !h.includes(`Packers and movers from ${r.origin} to ${r.destination}`)) E(u, 'route Service schema missing');
    if (!h.includes(`href="/moving-cost-estimator/?from=`)) E(u, 'no pre-filled estimator link');
    if (/EMAIL_PLACEHOLDER|\{\{/.test(h)) E(u, 'unfilled placeholder on page');
    const words = h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    if (words < 1500) W(u, `only ${words} visible words`);
  }
  const from = (slug) => built(`andhra-pradesh/${slug}`) || built(`telangana/${slug}`) || built(`tamil-nadu/${slug}`) || built(`karnataka/${slug}`) || built(`kerala/${slug}`);
  for (const c of new Set(routes.flatMap((r) => [r.origin, r.destination]))) {
    const html = from(c.toLowerCase());
    if (html && !/class="rt-list"/.test(html)) E(`/…/${c.toLowerCase()}/`, 'city page does not list its moving routes');
  }
}
const indexableAreas = areaPages.filter((f) => !/noindex/.test(readFileSync(f, 'utf8'))).length;
console.log(`Area pages: ${areaPages.length} built, ${indexableAreas} indexable.`);

const locCount = (sitemap.match(/<loc>/g) || []).length;
if (locCount !== indexable) W('sitemap.xml', `${locCount} URLs vs ${indexable} indexable pages built`);

console.log(`Audited ${pages.length} pages (${indexable} indexable).`);
warns.slice(0, 40).forEach((w) => console.log('WARN  ' + w));
if (warns.length > 40) console.log(`... ${warns.length - 40} more warnings`);
if (errors.length) {
  errors.slice(0, 80).forEach((e) => console.error('ERROR ' + e));
  console.error(`\n${errors.length} error(s).`);
  process.exit(1);
}
console.log('Audit passed with no errors.');

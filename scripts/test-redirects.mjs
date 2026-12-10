// Checks public/_redirects: every target is a real page of the new site, no source is listed twice, no redirect chains or loops,
// and the file stays under Cloudflare's limit of 2,000 static rules. Run: npm run test:redirects
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { cities } from '../src/data/cities.js';
import { states } from '../src/data/states.js';
import { servicePages } from '../src/data/service-pages.js';

const ROOT = new URL('../', import.meta.url);
const rules = readFileSync(new URL('public/_redirects', ROOT), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
const nearTowns = JSON.parse(readFileSync(new URL('src/data/nearby-towns.json', ROOT), 'utf8'));
const routes = JSON.parse(readFileSync(new URL('src/data/routes.json', ROOT), 'utf8')).map((r) => r.slug);
const posts = readdirSync(new URL('src/copy/blog/', ROOT)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.slice(0, -3));
const pages = readdirSync(new URL('src/copy/pages/', ROOT)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.slice(0, -3));

const ok = new Set(['/', '/blog/', '/franchise/', '/contact/', '/moving-cost-estimator/', '/ai-video-survey/', '/track-your-move/', '/trust/', '/packers-and-movers-routes/', '/sitemap.xml', '/sitemap-all.xml',
  ...states.map((s) => `/${s.slug}/`), ...states.map((s) => `/blog/state/${s.slug}/`), ...cities.map((c) => `/${c.state}/${c.slug}/`),
  ...routes.map((r) => `/${r}/`), ...posts.map((p) => `/blog/${p}/`), ...pages.map((p) => `/${p}/`), ...servicePages.map((s) => `/${s.slug}/`),
  // near-town pages (/{state}/{city}/near/{town}/) are real pages too; sends old town URLs (Munnar, Hindupur ...) to them
  ...Object.entries(nearTowns).flatMap(([cs, list]) => { const c = cities.find((x) => x.slug === cs); return c ? list.map((t) => `/${c.state}/${cs}/near/${t.slug}/`) : []; })]);

let bad = 0; const fail = (m) => { bad++; console.error('FAIL ' + m); };
const src = new Map();
let dynamic = 0;
for (const [s, t, code] of rules) {
  if (code !== '301') fail(`${s}: status ${code}, expected 301`);
  if (src.has(s)) fail(`${s}: listed twice`);
  // Dynamic rules (placeholders such as :state) are limited to 100 by Cloudflare and are checked on their own: the target must reuse the source's placeholders.
  if (s.includes(':')) {
    dynamic++;
    const names = (s.match(/:[a-z]+/g) ?? []);
    if (!names.every((n) => t.includes(n))) fail(`${s} -> ${t}: target does not reuse the source placeholders`);
    continue;
  }
  src.set(s, t);
}
if (dynamic > 100) fail(`${dynamic} dynamic rules, Cloudflare allows 100`);
for (const [s, t] of src) {
  if (!ok.has(t)) fail(`${s} -> ${t}: target is not a page of the new site`);
  if (src.has(t) && t !== '/') fail(`${s} -> ${t}: target is itself redirected (chain)`);
  if (s === t) fail(`${s}: redirects to itself`);
}
if (rules.length - dynamic > 2000) fail(`${rules.length} rules, Cloudflare allows 2000 static rules`);
console.log(bad ? `test-redirects: ${bad} problem(s)` : `test-redirects: ${rules.length} redirect rules OK (${dynamic} dynamic)`);
process.exit(bad ? 1 : 0);

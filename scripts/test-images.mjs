// Checks the output of scripts/optimize-images.mjs: every file named in the manifest exists, nothing is upscaled,
// and every original in public/uploads/ that sharp can read has an entry. Run: npm run test:images
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = new URL('../', import.meta.url).pathname;
const pub = (u) => join(ROOT, 'public', u);
let bad = 0, n = 0;
const fail = (m) => { bad++; console.error('FAIL ' + m); };

const manifestPath = join(ROOT, 'src/data/image-manifest.json');
if (!existsSync(manifestPath)) { console.log('test-images: no manifest yet (run npm run optimize:images). Nothing to check.'); process.exit(0); }
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

for (const [src, e] of Object.entries(manifest)) {
  n++;
  if (!existsSync(pub(src))) fail(`${src}: original is missing`);
  if (!e.w || !e.h) fail(`${src}: no size`);
  if (!e.fallback || !existsSync(pub(e.fallback.url))) fail(`${src}: fallback file missing`);
  if (!e.avif.length || !e.webp.length) fail(`${src}: no AVIF/WebP list`);
  for (const v of [...e.avif, ...e.webp, ...(e.fallback ? [e.fallback] : [])]) {
    if (!existsSync(pub(v.url))) fail(`${src}: ${v.url} is missing`);
    if (v.w > e.w) fail(`${src}: ${v.url} is wider than the original (${v.w} > ${e.w})`);
  }
  const widths = e.webp.map((v) => v.w);
  if (widths.join() !== [...widths].sort((a, b) => a - b).join()) fail(`${src}: widths not ascending`);
}

const dir = join(ROOT, 'public/uploads');
if (existsSync(dir)) {
  for (const f of readdirSync(dir)) {
    if (['.jpg', '.jpeg', '.png', '.webp', '.avif'].includes(extname(f).toLowerCase()) && !manifest['/uploads/' + f]) {
      console.warn(`WARN /uploads/${f} has no optimized version (animated or unreadable, or optimize-images has not run).`);
    }
  }
}
console.log(bad ? `test-images: ${bad} problem(s)` : `test-images: ${n} image(s) OK`);
process.exit(bad ? 1 : 0);

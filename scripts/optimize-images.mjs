// Image optimizer. Runs before every dev start and build (see package.json), and by hand: npm run optimize:images
//
// Reads every original in public/uploads/ (jpg, jpeg, png, webp, avif) and writes, for each one:
//   public/uploads/_opt/<name>-<width>w-<hash>.avif   (smallest, modern browsers)
//   public/uploads/_opt/<name>-<width>w-<hash>.webp   (small, all current browsers)
//   public/uploads/_opt/<name>-<fallback>w-<hash>.jpg (or .webp when the picture has transparency; old browsers)
// at widths 480, 800, 1200 and 1600 px (never larger than the original: nothing is upscaled).
// <hash> is taken from the original file's content, so a changed photo gets new file names and the files can be cached for a year.
//
// It also writes src/data/image-manifest.json, which src/components/Img.astro reads to build <picture> with srcset.
// The original stays in public/uploads/ untouched, so every existing link to /uploads/<name>.webp keeps working.
//
// Safe by design: if sharp is not installed, or one photo is broken, the build goes on and the site simply shows the
// original image the way it did before. Animated GIFs are left alone (they get no manifest entry).
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SRC_DIR = join(ROOT, 'public/uploads');
const OUT_DIR = join(SRC_DIR, '_opt');
const MANIFEST = join(ROOT, 'src/data/image-manifest.json');

const WIDTHS = [480, 800, 1200, 1600];
const FALLBACK_MAX = 1200;
const QUALITY = { avif: 50, webp: 78, jpg: 80 };
const INPUT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

const kb = (n) => `${Math.round(n / 1024)} KB`;
const writeManifest = (obj) => {
  mkdirSync(join(ROOT, 'src/data'), { recursive: true });
  writeFileSync(MANIFEST, JSON.stringify(obj, null, 1) + '\n');
};
// Leave a previous manifest alone when we cannot rebuild it; make sure one exists so imports never fail.
const keepOrEmpty = () => { if (!existsSync(MANIFEST)) writeManifest({}); };

let sharp;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.warn('optimize-images: sharp is not installed (run npm install). Images will be served as uploaded.');
  keepOrEmpty();
  process.exit(0);
}

if (!existsSync(SRC_DIR)) { writeManifest({}); console.log('optimize-images: no public/uploads folder, nothing to do.'); process.exit(0); }

const originals = readdirSync(SRC_DIR)
  .filter((f) => INPUT.has(extname(f).toLowerCase()) && statSync(join(SRC_DIR, f)).isFile())
  .sort();

mkdirSync(OUT_DIR, { recursive: true });

const manifest = {};
const keep = new Set();
let made = 0, reused = 0, failed = 0, bytesIn = 0, bytesOut = 0;

for (const file of originals) {
  const srcPath = join(SRC_DIR, file);
  try {
    const buf = readFileSync(srcPath);
    const hash = createHash('sha1').update(buf).digest('hex').slice(0, 10);
    const name = basename(file, extname(file)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'image';

    // .rotate() applies the EXIF orientation first, so phone photos are not sideways and the sizes below are the real ones.
    const base = () => sharp(buf, { failOn: 'none' }).rotate();
    const meta = await base().metadata();
    const rotated = (meta.orientation ?? 1) >= 5; // 5-8 swap width and height
    const ow = rotated ? meta.height : meta.width;
    const oh = rotated ? meta.width : meta.height;
    if (!ow || !oh) throw new Error('cannot read the size');
    if ((meta.pages ?? 1) > 1) { console.log(`optimize-images: ${file} is animated, left as it is.`); continue; }

    const widths = [...new Set(WIDTHS.filter((w) => w < ow).concat(ow <= WIDTHS[WIDTHS.length - 1] ? [ow] : []))].sort((a, b) => a - b);
    if (!widths.length) widths.push(ow);
    const hasAlpha = Boolean(meta.hasAlpha) && (await base().stats()).isOpaque === false;
    const fbFormat = hasAlpha ? 'webp' : 'jpg';
    const fbWidth = Math.max(...widths.filter((w) => w <= FALLBACK_MAX), widths[0]);

    const entry = { w: ow, h: oh, avif: [], webp: [], fallback: null };
    const jobs = [];
    for (const w of widths) {
      jobs.push(['avif', w], ['webp', w]);
    }
    jobs.push([fbFormat, fbWidth]);

    for (const [fmt, w] of jobs) {
      const outName = `${name}-${w}w-${hash}.${fmt}`;
      const outPath = join(OUT_DIR, outName);
      keep.add(outName);
      let size;
      if (existsSync(outPath)) { reused++; size = statSync(outPath).size; }
      else {
        let p = base().resize({ width: w, withoutEnlargement: true });
        if (fmt === 'avif') p = p.avif({ quality: QUALITY.avif, effort: 4 });
        else if (fmt === 'webp') p = p.webp({ quality: hasAlpha && fmt === fbFormat && w === fbWidth ? 90 : QUALITY.webp, effort: 5 });
        else p = p.flatten({ background: '#ffffff' }).jpeg({ quality: QUALITY.jpg, mozjpeg: true });
        const out = await p.toBuffer();
        writeFileSync(outPath, out);
        size = out.length; made++;
      }
      const url = `/uploads/_opt/${outName}`;
      const h = Math.round((oh * w) / ow);
      if (fmt === fbFormat && w === fbWidth && !entry.fallback) entry.fallback = { url, w, h, type: fmt === 'jpg' ? 'image/jpeg' : 'image/webp' };
      if (fmt === 'avif') entry.avif.push({ url, w });
      if (fmt === 'webp') entry.webp.push({ url, w });
      if (w === widths[widths.length - 1] && fmt === 'webp') bytesOut += size;
    }
    bytesIn += buf.length;
    manifest[`/uploads/${file}`] = entry;
  } catch (e) {
    failed++;
    console.warn(`optimize-images: skipped ${file}: ${e.message}`);
  }
}

// Remove optimized files whose original was deleted or replaced, so the folder does not grow forever.
for (const f of readdirSync(OUT_DIR)) if (!keep.has(f)) { try { unlinkSync(join(OUT_DIR, f)); } catch { /* ignore */ } }

writeManifest(Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b))));
console.log(
  `optimize-images: ${Object.keys(manifest).length} image(s), ${made} file(s) made, ${reused} reused` +
    (failed ? `, ${failed} skipped` : '') +
    (bytesIn ? `. Largest WebP total ${kb(bytesOut)} vs originals ${kb(bytesIn)}.` : '.')
);

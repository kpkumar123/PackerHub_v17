// Submit every sitemap URL to IndexNow (Bing, Yandex, Seznam, Naver and others).
// Usage: npm run build && npm run indexnow   (run after deploying)
import { readFileSync, existsSync } from 'node:fs';

const HOST = 'www.packershub.in';
const keyFile = new URL('../.indexnow-key', import.meta.url);
const key = process.env.INDEXNOW_KEY || (existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : '');
if (!key) { console.error('Set INDEXNOW_KEY or keep the .indexnow-key file.'); process.exit(1); }

// sitemap.xml is an index since read every sub-sitemap it lists.
const read = (f) => readFileSync(new URL(`../dist/${f}`, import.meta.url), 'utf8');
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const files = locs(read('sitemap.xml')).map((u) => u.split('/').pop());
const urlList = files.flatMap((f) => locs(read(f)));
if (!urlList.length) { console.error('No URLs in dist/sitemap.xml and its sub-sitemaps'); process.exit(1); }

const res = await fetch('https://api.indexnow.org/IndexNow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList }),
});
console.log(`IndexNow: submitted ${urlList.length} URLs, HTTP ${res.status}`);
// Note: Google does not use IndexNow. For Google, submit the sitemap in Search Console.

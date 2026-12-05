/* PackersHub service worker. Served as /sw.js by src/pages/sw.js.js, which replaces __BUILD__ with the build time,
   so every deploy gets fresh caches and the old ones are deleted.

   Rules:
   - /api/, /staff/, /driver/, /admin/, /pay/ and the tracking data are NEVER cached (live, private or payment pages).
   - /_astro/* files have a hash in their name, so they are cached for good (cache-first).
   - Pages: network first with a 4-second patience, then the last copy that was seen, then /offline/.
   - Images, CSS, JS: show the saved copy at once and refresh it in the background.
   - A quote request sent while the phone has no internet is kept in IndexedDB and sent by Background Sync (the page
     replays it itself on browsers without Background Sync, such as iPhone Safari). /api/lead drops duplicates by cid. */
const BUILD = '__BUILD__';
const PAGES = 'ph-pages-' + BUILD;
const STATIC = 'ph-static-' + BUILD;
const MEDIA = 'ph-media-' + BUILD;
const KEEP = [PAGES, STATIC, MEDIA];
const PRECACHE = ['/offline/', '/', '/contact/', '/moving-cost-estimator/', '/track-your-move/'];
const PRECACHE_FILES = ['/favicon.svg', '/logo.svg', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest'];
const PRIVATE = /^\/(api|staff|driver|admin|pay)(\/|$)/;
const MAX_PAGES = 60;
const MAX_MEDIA = 80;
const PATIENCE_MS = 4000;
const SYNC_TAG = 'ph-lead-outbox';

// ---------- install: keep the shell and the offline page ready ----------
self.addEventListener('install', (event) => {
  event.waitUntil(precache());
  // No skipWaiting here: the page shows "New version ready" and the visitor chooses when to refresh.
});

async function precache() {
  const pages = await caches.open(PAGES);
  const statics = await caches.open(STATIC);
  const assets = new Set(PRECACHE_FILES);
  await Promise.allSettled(
    PRECACHE.map(async (path) => {
      const res = await fetch(path, { cache: 'reload' });
      if (!res.ok) throw new Error(path);
      const html = await res.clone().text();
      for (const m of html.matchAll(/(?:href|src)="(\/_astro\/[^"]+)"/g)) assets.add(m[1]);
      await pages.put(path, res);
    })
  );
  await Promise.allSettled(
    [...assets].map(async (u) => {
      const res = await fetch(u);
      if (res.ok) await statics.put(u, res);
    })
  );
  if (!(await pages.match('/offline/'))) throw new Error('offline page missing'); // retry the install rather than ship without it
}

// ---------- activate: remove old caches, speed up navigations ----------
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith('ph-') && !KEEP.includes(k)) await caches.delete(k);
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })()
  );
});

// ---------- fetch ----------
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Google Fonts, analytics and Razorpay are left to the browser
  if (url.pathname === '/sw.js') return;

  if (PRIVATE.test(url.pathname)) {
    if (req.mode === 'navigate') event.respondWith(offlineOnly(event)); // always live; only show /offline/ when there is no network
    return;
  }
  if (url.pathname.startsWith('/_astro/')) return event.respondWith(cacheFirst(req, STATIC));
  if (req.mode === 'navigate') return event.respondWith(navigate(event, url));
  if (/\.(?:png|jpe?g|webp|avif|svg|ico|gif|woff2?)$/i.test(url.pathname)) return event.respondWith(staleWhileRevalidate(event, MEDIA, MAX_MEDIA));
  if (/\.(?:css|js)$/i.test(url.pathname) || url.pathname === '/manifest.webmanifest') return event.respondWith(staleWhileRevalidate(event, STATIC, 120));
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function offlineOnly(event) {
  try {
    return (await event.preloadResponse) || (await fetch(event.request));
  } catch {
    return (await caches.match('/offline/')) || Response.error();
  }
}

async function navigate(event, url) {
  const key = url.pathname; // one saved copy per path; ?utm= and ?from= variants share it
  const net = Promise.resolve(event.preloadResponse).then((r) => r || fetch(event.request));
  const first = await Promise.race([net.then((r) => ({ r })).catch(() => ({ failed: true })), sleep(PATIENCE_MS).then(() => ({ slow: true }))]);

  if (first.r) {
    if (first.r.ok && first.r.type === 'basic') event.waitUntil(put(PAGES, key, first.r.clone(), MAX_PAGES));
    return first.r;
  }
  const saved = await caches.match(key, { cacheName: PAGES });
  if (first.slow) {
    // Slow network: use the saved copy if there is one, otherwise keep waiting for the real page.
    if (saved) {
      event.waitUntil(net.then((r) => r.ok && r.type === 'basic' && put(PAGES, key, r.clone(), MAX_PAGES)).catch(() => {}));
      return saved;
    }
    try {
      const r = await net;
      if (r.ok && r.type === 'basic') event.waitUntil(put(PAGES, key, r.clone(), MAX_PAGES));
      return r;
    } catch { /* fall through to offline */ }
  }
  return saved || (await caches.match('/offline/')) || Response.error();
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

function staleWhileRevalidate(event, name, max) {
  return caches.open(name).then(async (cache) => {
    const hit = await cache.match(event.request);
    const refresh = fetch(event.request)
      .then(async (res) => {
        if (res.ok && res.type === 'basic') { await cache.put(event.request, res.clone()); await trim(cache, max); }
        return res;
      })
      .catch(() => null);
    event.waitUntil(refresh);
    return hit || (await refresh) || Response.error();
  });
}

async function put(name, key, res, max) {
  const cache = await caches.open(name);
  await cache.put(key, res);
  await trim(cache, max);
}
async function trim(cache, max) {
  const keys = await cache.keys();
  let extra = keys.length - max;
  for (const k of keys) { // oldest first; the offline page and the home page are never evicted
    if (extra <= 0) break;
    const p = new URL(k.url).pathname;
    if (p === '/offline/' || p === '/') continue;
    await cache.delete(k);
    extra--;
  }
}

// ---------- messages from the page ----------
self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') self.skipWaiting();
  if (type === 'FLUSH_OUTBOX') event.waitUntil(flushOutbox());
});

// ---------- offline quote requests (Background Sync) ----------
const DB = 'ph-pwa';
const STORE = 'outbox';
const MAX_TRIES = 8;
const MAX_AGE_MS = 3 * 86400 * 1000;

function db() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'cid' });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
const tx = (d, mode, fn) =>
  new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out && out.result);
    t.onerror = () => reject(t.error);
  });

self.addEventListener('sync', (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(flushOutbox());
});

async function flushOutbox() {
  const d = await db();
  const items = (await tx(d, 'readonly', (s) => s.getAll())) || [];
  let retry = false;
  for (const it of items) {
    if (Date.now() - it.at > MAX_AGE_MS || it.tries >= MAX_TRIES) { await tx(d, 'readwrite', (s) => s.delete(it.cid)); continue; }
    try {
      const res = await fetch('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...it.payload, cid: it.cid }) });
      const done = res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429); // a request the server will never accept is dropped
      if (done) {
        const body = res.ok ? await res.json().catch(() => ({})) : {};
        await tx(d, 'readwrite', (s) => s.delete(it.cid));
        const clients = await self.clients.matchAll({ includeUncontrolled: true });
        for (const c of clients) c.postMessage({ type: 'LEAD_SENT', ok: res.ok, id: body.id || '' });
      } else {
        it.tries += 1;
        await tx(d, 'readwrite', (s) => s.put(it));
        retry = true;
      }
    } catch {
      retry = true; // still offline
    }
  }
  d.close();
  if (retry) throw new Error('outbox not empty'); // makes the browser schedule another sync
}

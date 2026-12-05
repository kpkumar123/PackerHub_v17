// /sw.js : the service worker. The source lives in src/pwa/sw.source.js; the build time is stamped in so each deploy
// replaces the caches of the previous one. Cloudflare serves it with Cache-Control: no-cache (see public/_headers),
// which is what lets browsers notice a new version quickly.
import source from '../pwa/sw.source.js?raw';

const BUILD = new Date().toISOString().replace(/\D/g, '').slice(0, 14); // e.g. 20261117093045

export function GET() {
  return new Response(source.replace("'__BUILD__'", `'${BUILD}'`), {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
}

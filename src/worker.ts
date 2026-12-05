// Cloudflare Worker entrypoint (wrangler.jsonc > main). A plain Worker, no Astro adapter.
//   fetch      -> Hono app. Only /api/* reaches it (run_worker_first); the routing itself lives in src/server/router.js.
//   scheduled  -> Cron Trigger (wrangler.jsonc > triggers.crons, hourly).
// Everything else (pages, sitemap.xml, llms.txt, sw.js, images) is served by Workers Static Assets from dist/ before any code runs.
import { Hono } from 'hono';
import { handleApi } from './server/router.js';
import { runFollowups } from './server/lib/followup.js';

type Bindings = { ASSETS: { fetch(request: Request): Promise<Response> }; PH_KV?: KVNamespace; [secret: string]: unknown };

const app = new Hono<{ Bindings: Bindings }>();

app.all('/api/*', (c) => handleApi(c.req.raw, c.env, c.executionCtx));

// Safety net: if this Worker is ever reached for a non-API path, hand it to the static assets instead of failing.
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

// An unexpected crash answers JSON (the site's forms expect JSON) and is logged to Workers observability.
app.onError((err, c) => {
  console.error('api_error', err?.message || err);
  return c.json({ error: 'server_error' }, 500, { 'Cache-Control': 'no-store' });
});

export default {
  fetch: app.fetch,

  // Hourly job. It clears an optional scratch key, then sends the WhatsApp follow-ups that are due (src/server/lib/followup.js).
  // Leads, rate-limit counters and tracking records expire on their own through KV `expirationTtl`.
  async scheduled(_controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(
      (async () => {
        if (env.PH_KV) await env.PH_KV.delete('temp_stats');
        try {
          const r = await runFollowups(env as any);
          console.log('followups', JSON.stringify(r));
        } catch (err: any) {
          console.error('followups_error', err?.message || err);
        }
      })(),
    );
  },
} satisfies ExportedHandler<Bindings>;

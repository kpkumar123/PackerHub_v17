# Cloudflare Workers setup

PackersHub deploys as one Cloudflare Worker with Static Assets: the built site (`dist/`) comes from the CDN, and only `/api/*` runs code (`src/worker.ts`).
Node 22.22.0 or newer (Node 22 LTS or Node 24 LTS) is required (`.nvmrc`, `engines` in `package.json`).

## 1. Install
```bash
npm install
npm test            # offline checks: data logic, payments, service worker, API routing
```

## 2. Log in
```bash
npx wrangler login
```
There is no KV id to paste. `wrangler.jsonc` declares the `PH_KV` binding without an id, and current Wrangler creates the namespace on the first `wrangler deploy` and remembers it. (`package.json` asks for Wrangler 4.168 or newer.)
If you ever need to use an existing namespace instead: `npx wrangler kv namespace create packershub`, then add `"id": "<printed id>"` to the `PH_KV` entry in `wrangler.jsonc`.

## 3. Secrets
Names and meaning: `.env.example`. Set each one you use (each command asks for the value):
```bash
npx wrangler secret put STAFF_TOKEN
npx wrangler secret put ADMIN_PASSWORD     # also SESSION_SECRET, GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH for /admin/
npx wrangler secret put RAZORPAY_KEY_ID    # also RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET (docs/PAYMENTS-PWA-SETUP.md)
```
`wrangler secret put` needs the Worker to exist: run step 4 once first, or use Workers & Pages > packershub > Settings > Variables and Secrets after the first deploy.
`PUBLIC_*` values (analytics, verification tags) are read at build time: put them in the build environment of Workers Builds, or in a local `.env`.

## 4. Build and deploy
```bash
npm run deploy     # = npm run build (data checks + astro build) then wrangler deploy
```
Or connect the GitHub repo (Workers & Pages > packershub > Settings > Builds): build command `npm run build`, deploy command `npx wrangler deploy`. The Worker name in the dashboard must be `packershub` (same as `name` in `wrangler.jsonc`).

## 5. Check it
- `https://packershub.<your-subdomain>.workers.dev/api/health` returns `{"status":"Edge Active","kv":true}`.
- Open `/`, a city page, a wrong URL (should show the 404 page), `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/sw.js`; then `/staff/` with your token.
- A 301 test: `/packers-movers-nellore` should redirect to `/andhra-pradesh/nellore/` (`public/_redirects`).
- `npm run audit` after a build checks every page in `dist/`.

## 6. Move the domain from Pages (only after step 5 passes)
Workers & Pages > packershub > Settings > Domains & Routes > Add custom domain `www.packershub.in` (and `packershub.in`).
The Razorpay and WhatsApp webhook URLs do not change (`/api/pay/webhook`, `/api/whatsapp`). Keep the old Pages project until you have done one test payment.

## Local work
- `npm run dev`: pages with hot reload. `/api/*` is not served here (the enquiry form falls back to its WhatsApp link).
- `npm run dev:edge`: builds, then `wrangler dev` serves the site and the API together. Put local secrets in `.dev.vars` (copy `.dev.vars.example`).

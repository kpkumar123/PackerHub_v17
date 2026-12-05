# PackersHub v14: the 8 features and how to switch each one on

> adds Razorpay payments and the PWA: see `PAYMENTS-PWA-SETUP.md`.

Everything below works after `npm run build` with no setup, except the parts that talk to outside services (WhatsApp, AI, tracking storage). Those stay safely off, and the site falls back to the old WhatsApp-link behaviour, until you add the secrets.

| # | Feature | Where it lives | Needs setup? |
|---|---|---|---|
| 1 | Hyper-local area pages (1,570) | `src/pages/[slug]/[city]/[area].astro`, `src/data/areas.js` | No |
| 2 | Cost estimator + truck size recommender | `/moving-cost-estimator/`, `src/lib/estimator.js`, `src/data/estimator-config.js` | No |
| 3 | Trust and verification | `/trust/`, `src/data/trust.js`, `src/data/partners.js`, `TrustStrip.astro` | Fill in your real facts |
| 4 | GEO / AEO / LLMO | `llms.txt`, `llms-full.txt`, `facts.json`, schema, `robots.txt` | No |
| 5 | WhatsApp AI bot | `src/server/api/whatsapp.js`, `src/server/api/chat.js`, `src/server/lib/brain.js` | Yes |
| 6 | AI room / item scanner | inside the estimator, `src/server/api/scan.js` | `ANTHROPIC_API_KEY` |
| 6b | AI video survey | `/ai-video-survey/`, estimator step 2, `src/server/api/survey.js` | `ANTHROPIC_API_KEY` (same key as the scanner) |
| 6c | AI phone agent | `src/server/api/voice.js`, `src/server/lib/voice.js`, `docs/VOICE-AGENT-SETUP.md` | `TWILIO_AUTH_TOKEN`, `TEAM_PHONE`, `ANTHROPIC_API_KEY`, KV |
| 7 | Smart lead routing | `src/server/api/lead.js`, `src/server/lib/routing.js`, `src/data/partners.js` | WhatsApp + KV |
| 8 | Real-time tracking | `/track-your-move/`, `/driver/`, `/staff/`, `src/server/api/track.js`, `src/server/api/staff.js` | KV + `STAFF_TOKEN` |

## 0. One-time: storage and staff token
1. Cloudflare dashboard > Workers & Pages > KV > Create namespace `packershub`.
2. Deploy once: the `PH_KV` namespace is created automatically (binding name `PH_KV`, no id to paste). Details: `docs/WORKERS-SETUP.md`.
3. Add `STAFF_TOKEN` (a long random text) as a Worker secret: `npx wrangler secret put STAFF_TOKEN`, or Workers > Settings > Variables and Secrets (Secret). Redeploy.
4. Open `/staff/`, enter the token. You can now create tracking bookings and read leads.

## 1. Area pages
All 1,570 pages are built and linked from each city's "Our Service Locations" box. By default they are `noindex` so 1,570 near-identical pages do not dilute the 100 city pages while the site is still being indexed.
To make an area indexable: copy `src/copy/areas/_TEMPLATE.md` to `src/copy/areas/<city-slug>--<area-slug>.md` (for example `nellore--stonehousepeta.md`) and write 150+ words that are true only for that area. That page becomes indexable and enters the sitemap on the next build.
To index all of them at once anyway: set `features.areaPagesIndexable: true` in `src/config/site.js` (not recommended before they carry real text).

## 2. Estimator
Prices come from each city's own price table in `src/copy/cities/*.md`, so the tool and the city page always agree. `npm run check:data` fails if a city's table can no longer be read.
The only assumptions are in `src/data/estimator-config.js`: walk-up surcharge per floor (3%), range width (+12%), road-distance factor (1.3), truck capacities and fill. Change them to your real rules.

## 3. Trust
Edit `src/data/trust.js`: add `gstin`, set `gstVerified: true` only after you have checked it on the GST portal; add `iba.status: 'approved'`, `iba.memberNo`, `iba.validTill`. A badge appears only when its data exists, and an expired IBA date hides the badge. Edit the `checks` list so it describes what you really do before calling a mover verified. Add real reviews to `src/data/reviews.js`.
Add verified movers to `src/data/partners.js` (a commented template is in the file).

## 5 and 7. WhatsApp bot and lead routing (Meta WhatsApp Cloud API)
1. developers.facebook.com > create a Business app > add WhatsApp. Add your business number; copy the permanent token and the phone number ID.
2. Create these message templates in WhatsApp Manager (category Utility) and wait for approval. Variables are {{1}}, {{2}} ... in order.
   - `packershub_welcome`: "Hello {{1}}, thank you for contacting PackersHub for your move from {{2}} to {{3}}. Your request ID is {{4}}. Our team and a verified mover will message you shortly. Call +91 77310 74075 for anything urgent."
   - `packershub_new_lead`: "New move lead {{1}}: {{2}} from {{3}} to {{4}}, {{5}}. Customer {{6}}, mobile {{7}}. Reply ACCEPT {{1}} within 15 minutes to take it."
   - `packershub_owner_alert`: "PackersHub alert {{1}}: {{2}}, {{3}}. {{4}}. {{5}}. Details: {{6}}"
   - `packershub_mover_assigned`: "Your PackersHub request {{1}} has been assigned to {{2}}. They will call you from {{3}} for the free survey."
3. Set the environment variables from `.env.example` (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `OWNER_NOTIFY_WHATSAPP`, `ANTHROPIC_API_KEY`).
4. Meta app > WhatsApp > Configuration > Webhook: callback URL `https://www.packershub.in/api/whatsapp`, verify token = your `WHATSAPP_VERIFY_TOKEN`; subscribe to `messages`.
How a lead flows: form or estimator > `/api/lead` > welcome to the customer + the best 3 movers for that city/area (score: area match, city match, GST verified, valid IBA) + alert to you + stored in KV for 60 days. The first mover to reply `ACCEPT <ID>` gets the lead and the customer is told who will call. With no partners in `partners.js`, every lead goes to your team only.
If neither WhatsApp nor KV is set up, `/api/lead` answers 503 and the form shows the old "send on WhatsApp" button, so no lead is lost.
Cloudflare tip: add a Rate Limiting rule or Turnstile on `/api/lead` if spam appears. The function already has a hidden-field trap, an origin check and 10 requests per hour per IP (when KV is set).

## 6. Scanner
Set `ANTHROPIC_API_KEY`. The scan button appears by itself (the page asks `/api/scan` whether it is on). Photos are shrunk in the browser, checked on the server, sent to the Anthropic API and not stored. The scanner can only answer with ids from `src/data/items.js`.

## 8. Tracking
1. `/staff/` > New tracking booking > the page shows the booking ID and a 4-digit driver PIN once, and a button to WhatsApp the customer their link.
2. Give the driver the ID, the PIN and `https://www.packershub.in/driver/`. The driver taps "Goods loaded", allows location, and keeps the page open.
3. The customer opens `/track-your-move/`, enters the ID and the last 4 digits of their mobile and sees the stages, the truck on a map (refreshed every 15 seconds) and the straight-line distance to the destination city.
Position is accepted only while the stage is Loaded or On the road, hidden after 30 minutes without a ping, and deleted about 3 days after delivery (14 days if never delivered).

## 9. Automatic follow-up of new enquiries (WhatsApp)
Runs from the hourly Cron Trigger already in `wrangler.jsonc` (`src/worker.ts`). It needs the WhatsApp keys (section 5 and 7) and the PH_KV binding.
1. In Meta WhatsApp Manager create up to three message templates (category Utility) and wait for approval. Body of each: `Hello {{1}}, we are following up on your move from {{2}} to {{3}} (request {{4}}). Reply here or call us on +91 77310 74075 and we will help you with the quote.` (reword as you like; keep the four {{ }} values in this order).
2. Set the template names as variables: `WA_TEMPLATE_FOLLOWUP_4H`, `WA_TEMPLATE_FOLLOWUP_24H`, `WA_TEMPLATE_FOLLOWUP_72H`. A step whose variable is empty is off.
3. Rules built in: only leads with status "new" are followed up; mark a lead contacted, booked or lost in `/staff/` (Latest leads > Status) and its follow-ups stop; they also stop when a mover accepts the lead, when the customer writes to the WhatsApp number, or sends STOP; nothing is sent between 9 pm and 8 am India time; an overdue older step is skipped, never sent late; at most 40 messages per hourly run.
4. What each run did is in Workers > Logs (`followups {"checked":..,"sent":..}`).
Test it without WhatsApp: `npm run test:followup`.

## Checks
`npm run build` runs `check:data` first, then Astro. `npm run audit` then checks all pages, including: 1,570 area pages built, `/staff/` and `/driver/` noindex, estimator data present for all 100 cities. `npm run test:logic` runs the estimator and routing unit checks without a build.

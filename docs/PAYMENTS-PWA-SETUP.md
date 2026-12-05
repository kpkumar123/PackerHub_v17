# Razorpay payments and the PWA

Both features are safe to deploy first and configure later. With no Razorpay keys the pay page says "call or WhatsApp us" and nothing breaks. The PWA needs no setup.

## A. Razorpay payments

### How it works
1. Your team agrees the price with the customer, then opens `/staff/` > **Payment requests** and enters name, mobile and the **confirmed quote**.
2. The desk gives a pay link `https://www.packershub.in/pay/?id=PAY-XXXXXX&k=...`. Tap "Send pay link to the customer on WhatsApp".
3. The customer opens the link, picks **20% advance** or **pay in full** (after an advance: **pay the balance**), and pays by UPI, card or net banking in Razorpay Checkout.
4. The server checks the signature, then asks Razorpay's server to confirm the order, amount and status before recording the payment. The Razorpay **webhook** records it too, so a payment is never lost if the customer closes the tab.
5. You get a WhatsApp alert (same owner template as new leads) and the customer a receipt if the `WA_TEMPLATE_PAID` template is approved.

The amount is always taken from your confirmed quote, never from the browser.

### Setup (about 15 minutes, all from a phone)
1. Razorpay dashboard: switch to **Test mode**. Account & Settings > **API keys** > Generate. Copy Key ID and Key Secret.
2. Cloudflare > Workers & Pages > packershub > Settings > Variables and Secrets (or `npx wrangler secret put NAME`). Add (type Secret): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (any long random text you choose). `STAFF_TOKEN` and the `PH_KV` binding from `FEATURES-SETUP.md` section 0 must already exist.
3. Razorpay > Account & Settings > **Webhooks** > Add. URL `https://www.packershub.in/api/pay/webhook`, Secret = the same `RAZORPAY_WEBHOOK_SECRET`. Tick: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, `refund.failed`, `payment_link.paid`.
4. Redeploy (`npm run deploy`, or push to GitHub).
5. **Test**: `/staff/` > create a request for ₹1,000 with your own number > open the link > pay with UPI `success@razorpay` or card `4111 1111 1111 1111`, any future date, any CVV. Check: receipt shows, status becomes "Advance paid", the table at `/staff/` updates, WhatsApp alert arrives. Then try a refund from the desk.
6. Go live: Razorpay completes KYC, switch to Live mode, generate live keys, replace the two key secrets, make a new webhook secret in live mode, redeploy. Do one real ₹1 test.

### Staff desk actions (per request)
Send link on WhatsApp, copy link, **Razorpay link** (a Razorpay-hosted Payment Link for the advance or the balance), **Refund** (whole or part, per payment), Cancel (only when nothing was paid).

### Settings you can change
`src/config/site.js` > `pay`: advance %, minimum advance, largest quote, link expiry days. Env overrides: `PAY_ADVANCE_PCT`, `PAY_MIN_ADVANCE`, `PAY_EXPIRY_DAYS`.

### Good to know
- UPI usually caps one payment at about ₹1 lakh. Larger quotes work by card or net banking, or by paying the advance first and the balance later.
- Payment records live in `PH_KV` for 400 days. The Razorpay dashboard is the official book of record: use it for settlements and GST.
- A failed payment shows the reason on the desk. Money debited on a failed payment is returned by the bank/Razorpay, normally in 5 to 7 working days.
- If the pay popup does not open, open the browser console on `/pay/` and look for a "Refused to ..." line: it means `public/_headers` blocks a Razorpay address; add it to the matching directive.
- WhatsApp message templates need Meta approval. The receipt template text: `Hello {{1}}, we received {{2}} for request {{3}}. {{4}}.`

## B. PWA (installable, offline-ready)

### What visitors get
- **Install**: Android/Chrome/Edge show our "Install the PackersHub app" bar (2nd page view or after 25 s; dismissed = hidden 14 days). iPhone Safari shows the "Add to Home Screen" steps. A footer link "Install the app" is always available when installing is possible.
- **Offline**: pages opened before still open; unknown pages show `/offline/` with call and WhatsApp buttons. Images, CSS and JS load from the phone first.
- **Offline quote requests**: if the form is sent with no internet, it is saved on the phone and sent automatically when the connection returns (Background Sync on Android Chrome, page-based on iPhone). `/api/lead` drops duplicates, so nothing is created twice.
- **Updates**: after each deploy the visitor sees "A new version is ready. Refresh".
- App shortcuts (long-press the icon): Quote, Cost estimator, Track your move, Contact. Maskable icons for Android.

### Never cached
`/api/`, `/staff/`, `/driver/`, `/admin/`, `/pay/`. Payment and tracking data always come live.

### Notes
- `src/pages/sw.js.js` builds `/sw.js` from `src/pwa/sw.source.js` and stamps the build time, so each deploy refreshes the caches.
- After a deploy the very first update can take one extra visit to appear. This is normal for service workers.
- Not included: push notifications (need a Web Push key pair and message encryption) and store listings. Ask if you want them.
- Test: Chrome on Android > open the site > menu > Install app. Then switch on airplane mode and open the app: the home page and visited pages still load.

## C. Check before you push
`npm run test:pay` (needs no build), `npm run build`, `npm run audit`. The audit now also checks `sw.js`, the manifest icons and the Razorpay and worker entries in `_headers`.

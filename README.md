# PackersHub: Astro 7 + Tailwind CSS v4 + Cloudflare Workers

Website for www.packershub.in: 100 city pages, 5 state pages, 340 blog posts, 30 city-to-city route pages, 9 service pages, 1,570 area pages and the "Near our service locations" town pages (1,488 so far, all five states; near-town pages are opened city by city, see `docs/ROLLOUT-PLAN.md`).
The site is static (Astro, no adapter). Only `/api/*` runs code, as one Cloudflare Worker (Hono) with a KV namespace.

## v17.57: All images compressed to WebP (5 Dec 2026)

- **82 photos in `public/uploads/`** (80 city banners + the 2 hero photos) converted from JPG to WebP: 33.4 MB to 11.3 MB (-66%). No banner is over 150 KB (largest 145 KB).
- Method: quality 82, then 76, then 70 until the file fits 150 KB; if q70 is still too big, the picture is made narrower (never below 1040 px wide) instead of lowering quality further. At 100% zoom q70 looks the same as the original. Sizes now run from 1040 to 1440 px wide.
- Every city `.md` (`image:`), `SITE.heroImages` and the city page's social-share type (`image/webp`) now point to the `.webp` files. The old JPGs are deleted. `src/data/banner-sizes.json` holds the exact new width and height of every banner (used for the reserved space, so no layout shift).
- **Not changed on purpose:** icons, logo, `og-image.png`, favicon and PWA icons stay PNG/SVG/ICO (browsers, the install icon and the sitewide share picture need those formats; they were already small and could not be made smaller without changing pixels).
- `src/data/image-manifest.json` and `public/uploads/_opt/` are generated files (git-ignored). `npm run build` regenerates them from the new WebP files (AVIF/WebP at 480, 800, 1200 px and full width), so nothing else is needed.
- To add a banner later: save a WebP (or JPG/PNG, the optimizer reads all three) as `public/uploads/packers-and-movers-{city}.webp`, add `image:` / `imageAlt:` to the city `.md` and its pixel size to `banner-sizes.json`.

## v17.56: Hero photos on the home page and the 5 state pages (5 Dec 2026)

- **Home page** (`/`) shows `public/uploads/packershub-home-hero.webp` (team member with the PackersHub truck and boxes) in the hero, above the "Service network" board.
- **State pages** (`/andhra-pradesh/`, `/telangana/`, `/tamil-nadu/`, `/karnataka/`, `/kerala/`) show `public/uploads/packershub-state-hero.webp` (open truck loaded with packed items) in the same place.
- Both photos are set in one place: `SITE.heroImages` in `src/config/site.js` (path, alt text, size). A page can use another photo with `image:` and `imageAlt:` in its markdown front matter (`src/copy/home.md`, `src/copy/states/*.md`).
- `src/components/Hero.astro` got optional `image` / `imageAlt` props; the board moved to `src/components/HeroBoard.astro`. City, area, near-town, route and service pages pass no image, so their hero is unchanged.
- The photos go through `scripts/optimize-images.mjs` like the other uploads (AVIF/WebP at several widths), and both are listed in `sitemap-images.xml`.
- Styles: last block of `src/styles/global.css` (`.hero-side`, `.hero-fig`).

## v17.55: Automatic follow-up, staff lead status, partner enquiry form (5 Dec 2026)

- **Automatic WhatsApp follow-up of new enquiries** (`src/server/lib/followup.js`, run by the hourly cron in `src/worker.ts`): optional 4-hour, 24-hour and 72-hour steps, each sent only if its approved template name is set (`WA_TEMPLATE_FOLLOWUP_4H / _24H / _72H`, see `.env.example` and `docs/FEATURES-SETUP.md` section 9). Stops when a mover accepts the lead, staff mark it contacted, booked or lost, the customer writes to the WhatsApp number, or sends STOP. No messages from 9 pm to 8 am India time. Nothing is sent until the templates are set.
- **Staff desk:** a Status column on "Latest leads" (`/api/staff/leadstatus`). Any status other than "new" stops that lead's follow-ups.
- **/franchise/:** a partner enquiry form (name, mobile, city, partnership type, background) that opens WhatsApp with the details filled in (`src/components/PartnerForm.astro`). The page text is unchanged. The quote form is not shown on this page.
- **Already in the site, not added again:** live GPS tracking (driver page `/driver/`, customer page `/track-your-move/`, PIN-protected, position shown only while the move is loaded or on the road) and the `/franchise/` page itself (linked in the footer, in the sitemap and in llms.txt).
- New test: `npm run test:followup` (also part of `npm test`).
- Not done on purpose: the old review-request message after delivery. Tracking records keep only the last 4 digits of the customer's mobile and expire 3 days after delivery, so there is no number to send it to. Say if you want to store the full number for this.

## v17.54: Rollout limited to wave 1, repeated FAQ answers fixed (5 Dec 2026)

- `localRolloutCities` is now `nellore, tirupati, bengaluru, hyderabad, chennai, kochi, visakhapatnam`. Near-town pages of the other 93 cities (and area pages without their own copy file) are noindex and out of the sitemaps until you add the city (docs/ROLLOUT-PLAN.md). To open everything again, set the list to `[]`.
- 20 Tamil Nadu city pages (Chennai, Coimbatore, Cuddalore, Dindigul, Erode, Hosur, Kanchipuram, Karur, Kumbakonam, Madurai, Nagercoil, Salem, Sivakasi, Thanjavur, Thoothukudi, Tiruchirappalli, Tirunelveli, Tiruppur, Tiruvannamalai, Vellore): the FAQ "Why choose PackersHub ..." repeated the insurance answer of another question. It now answers with the city's own starting price (1 BHK, Basic, within 30 km, from `rate-facts.json`), the free survey and the written quote.
- Checked: no raw HTML comment inside `{}` and no unbalanced braces in any `.astro` file (the v10.7.36 build-breaking class).
- Not changed (needs your input): pincode 524004 vs 524001, phone display format, `sameAs` links, real reviews, Kerala banners, prices and insurance wording in `docs/POLICY-FACTS-TO-CONFIRM.md`.

## v17.53: Unpublished banners removed (5 Dec 2026)

The folder `docs/pending-banners/` is deleted (7 files: Gadwal, Medak, Narayanpet, Wanaparthy, and the `-alt` pictures of Coimbatore, Madurai and Tirunelveli). They were never published. Older notes below that mention this folder (v17.45, v17.46) are history only. Nothing else changed: 80 city banners in `public/uploads/` and 13 logo/icon files in `public/` remain.

## v17.52: The 13 Kerala city banners removed (5 Dec 2026)

Removed completely: the banners of Thiruvananthapuram, Kochi, Kozhikode, Thrissur, Kollam, Palakkad, Alappuzha, Kannur, Kottayam, Malappuram, Kasaragod, Pathanamthitta and Idukki.
- The 13 files `public/uploads/packers-and-movers-{city}.webp` are deleted.
- In each of the 13 `src/copy/cities/{city}.md` files, `image:` and `imageAlt:` are now empty (`""`), the same as the other 7 Kerala cities. The page shows the designed placeholder again, and the city is left out of `sitemap-images.xml` and the Open Graph / schema image automatically.
- The 13 entries are removed from `src/data/banner-sizes.json` (80 left).
- Banners are now on 80 of the 100 city pages (all of Andhra Pradesh, Telangana, Tamil Nadu and Karnataka). All 20 Kerala city pages are without a banner. Nothing else changed.
- To add one back later: save it as `public/uploads/packers-and-movers-{city}.webp`, fill `image:` and `imageAlt:` in the city's `.md` file and add its size to `banner-sizes.json`.

## v17.51: City banners added to 13 Kerala city pages (4 Dec 2026)

Thiruvananthapuram (Sree Padmanabhaswamy Temple), Kochi (Chinese fishing nets), Kozhikode (lighthouse and spices), Alappuzha (houseboat), Thrissur (Vadakkunnathan Temple and elephant), Kollam (lighthouse and Ashtamudi houseboat), Palakkad (fort), Kannur (sea fort and fishing boat), Kottayam (church and backwaters), Malappuram (mosque), Kasaragod (lighthouse and tiled-roof building), Pathanamthitta (hill temple) and Idukki (arch dam). Each is `public/uploads/packers-and-movers-{city}.webp` (1672 x 941, about 430 to 465 KB, converted from the supplied PNG), set in the city's `image` / `imageAlt` frontmatter, with its size in `src/data/banner-sizes.json`. Same setup as v17.44 to v17.50.

The Alleppey banner is on the `alappuzha` city page. `alleppey-commercial` (a second Kerala entry named Alleppey) has no banner.

Banners are now on 93 of the 100 city pages. Still without one (7, all Kerala): Wayanad, Ernakulam, Manjeri, Thalassery, Thrippunithura, Ponnani and Alleppey (alleppey-commercial). Run `npm run build` and `npm test` before deploying.

## v17.50: City banners added to the last 10 city pages in AP, Telangana and Karnataka (4 Dec 2026)

Andhra Pradesh: Chittoor, Srikakulam, Madanapalle. Telangana: Miryalaguda, Suryapet, Bhongir, Bodhan. Karnataka: Bidar, Udupi, Chitradurga. Each is `public/uploads/packers-and-movers-{city}.webp` (1672 x 941, about 420 to 450 KB, converted from the supplied PNG), set in the city's `image` / `imageAlt` frontmatter, with its size in `src/data/banner-sizes.json`.

All 100 city pages in Andhra Pradesh, Telangana, Tamil Nadu and Karnataka now have a banner (80 of 80). Only Kerala (20) is still without one. Run `npm run build` and `npm test` before deploying.

## v17.49: Kolar banner added, Mandya banner replaced (4 Dec 2026)

Kolar now has its banner (Kolaramma temple). Mandya's banner was replaced with the new gateway-arch and dam picture (the earlier sugarcane picture is in v17.48). Image descriptions (`imageAlt`) of the Karnataka banners were reworded to read cleanly. Karnataka cities still without a banner: Bidar, Udupi, Chitradurga.

## v17.48: City banner images added to 16 Karnataka city pages (4 Dec 2026)

Banner images added for Bengaluru, Mysuru, Hubballi, Mangaluru, Belagavi, Kalaburagi, Davanagere, Ballari, Vijayapura, Shivamogga, Tumakuru, Mandya, Hassan, Hosapete, Gadag and Raichur. Each file is `public/uploads/packers-and-movers-{city}.webp`, set in the city's `image` / `imageAlt` frontmatter, with its size in `src/data/banner-sizes.json`. Still without a banner: Bidar, Udupi, Chitradurga, Kolar.

## v17.47: City banner images added to the last 3 Tamil Nadu city pages (4 Dec 2026)

Kanchipuram (handloom silk weaving), Kumbakonam (Degree Coffee) and Tiruppur (knitwear factory floor). All 20 Tamil Nadu city pages now have a banner. Same setup as v17.44 to v17.46; all three are 1672 x 941 and are listed in `src/data/banner-sizes.json`.

Banners now on 53 city pages. Still without one (47): Andhra Pradesh 3 (Chittoor, Srikakulam, Madanapalle), Telangana 4 (Miryalaguda, Suryapet, Bhongir, Bodhan), Karnataka 20, Kerala 20.

## v17.46: City banner images added to 17 Tamil Nadu city pages (4 Dec 2026)

Cities: Chennai, Coimbatore, Madurai, Tiruchirappalli, Salem, Tirunelveli, Erode, Vellore, Thoothukudi, Dindigul, Thanjavur, Cuddalore, Sivakasi, Karur, Tiruvannamalai, Hosur, Nagercoil. Set up as in v17.44 and v17.45.

- Madurai, Coimbatore and Tirunelveli were each supplied twice. One banner per city is live; the other is kept in `docs/pending-banners/` as `packers-and-movers-{city}-alt.jpg`. To switch, replace the live file with the `-alt` one.
- This batch is mostly 16:9 (1672 x 941), the earlier ones are 3:2 (1536 x 1024). Each banner is now shown in its own proportions, so nothing is cropped. The size of every banner is listed in `src/data/banner-sizes.json` (width, height); add a line there when a banner has a new size. A banner not listed is treated as 1536 x 1024. The same size goes into the Open Graph tags and the schema.
- Banners now on 50 city pages (17 Andhra Pradesh, 16 Telangana, 17 Tamil Nadu). Kanchipuram, Kumbakonam and Tiruppur have none yet.

## v17.45: City banner images added to 16 Telangana city pages (4 Dec 2026)

Cities: Hyderabad, Nirmal, Warangal, Nizamabad, Karimnagar, Khammam, Ramagundam, Mahbubnagar, Nalgonda, Adilabad, Siddipet, Mancherial, Jagtial, Kamareddy, Sangareddy, Kothagudem. Set up exactly as in v17.44 (`image:` and a city-specific `imageAlt:` in each `src/copy/cities/{city}.md`, file `public/uploads/packers-and-movers-{city}.webp`).

Four banners were supplied for towns that are not among the 100 city pages (Medak, Narayanpet, Wanaparthy, Gadwal). They are kept in `docs/pending-banners/` (not published) until those towns get a city page or are used some other way. Miryalaguda, Suryapet, Bhongir and Bodhan, which are city pages, still have no banner.

Banners now on 33 city pages in all (17 Andhra Pradesh + 16 Telangana).

## v17.44: City banner images added to 17 Andhra Pradesh city pages (4 Dec 2026)

Cities with a banner: Visakhapatnam, Vijayawada, Guntur, Nellore, Tirupati, Kurnool, Rajahmundry, Kakinada, Kadapa, Anantapur, Vizianagaram, Eluru, Ongole, Nandyal, Proddatur, Machilipatnam, Bhimavaram. The other 83 cities keep the designed placeholder until their banner is added.

- Files: `public/uploads/packers-and-movers-{city}.webp` (1536 x 1024, about 400 KB each). `npm run build` makes the AVIF/WebP sizes automatically.
- Each city's `.md` file now has `image:` and a city-specific `imageAlt:` (what is really in the banner).
- The picture shows in full at 3:2 (class `is-banner`), not cropped to 4:3, so the logo and the team member are never cut off. No caption is laid over a banner because it already carries the city name.
- The same banner is the Open Graph / Twitter share image of that city page (JPEG, 1536 x 1024) and the page's `primaryImageOfPage` ImageObject in the schema.
- `sitemap-images.xml` lists the banner automatically, because it reads `image:` from the city file.
- To add a banner to another city: save it as `public/uploads/packers-and-movers-{city}.webp` and fill `image:` and `imageAlt:` in `src/copy/cities/{city}.md`. Nothing else is needed.

## v17.43: "100% Insured" removed from the near-town pages (4 Dec 2026)

- **Why:** your own `/transit-insurance-and-claims/` page and `docs/POLICY-FACTS-TO-CONFIRM.md` say transit insurance is arranged on selected moves and the insurer and cover are not yet confirmed. "100% Insured" and "Safe & Insured Shifting" claimed more than that.
- **Meta title (1,483 near-town pages):** `Packers and Movers {Town} | Free Survey — PackersHub` (the town-plus-city form and the 60-character rule are unchanged).
- **H1:** `Best Packers and Movers in {Town} — Safe Shifting, Free Survey`.
- **Meta description (916 pages):** "insured transit" and "insured goods" now read "optional transit insurance" (or "optional insurance" / "insurance option" where the 160-character limit needed it). Nothing else in the descriptions changed.
- **Also updated:** `docs/NEAR-COPY-CHANGES.csv` (new title and H1 columns) and `docs/SEO-100-MODULES-AUDIT.md` (decision 1 marked done).
- **Not touched (still open):** wording inside page bodies and FAQs that says insurance is included, GPS wording, the BV Nagar address in 29 city pages. Run `npm run build` and `npm test` before deploying.

## v17.42: 100-modules SEO pass (4 Dec 2026)

- **Full module-by-module audit:** `docs/SEO-100-MODULES-AUDIT.md` (status of all 100 blueprint modules, four decisions waiting for you).
- **Added:** key-takeaways box, jump links and a lazy map on all 100 city pages; `sitemap-images.xml`; GA4 events `phone_call_click`, `whatsapp_lead_click`, `quote_form_submit` (need `PUBLIC_GA4_ID`); optional Microsoft Clarity (`PUBLIC_CLARITY_ID`); `QuoteAction` schema; tracking-parameter disallows in robots.txt.
- **Not built here (no network):** run `npm run build`, `npm run release` and `npm test` before deploying.

## v17.41: home page and five state pages rewritten (4 Dec 2026)

- **Files changed:** `src/copy/home.md` and `src/copy/states/{andhra-pradesh,telangana,tamil-nadu,karnataka,kerala}.md`. Nothing else.
- **Each page body is about 700 words**, written as bullet points under four headings: what is different about moving there (local roads, ports, IT hubs, weather, lanes and lifts), routes and distances people ask about, why check PackersHub (trust signals), and what to check before booking.
- **Local facts** come from the site's own route data (`routes.json` corridors, distances, transit times), `cities.js` distances from the Nellore office, and general geography. Links go to real city, area and route pages (all checked).
- **Trust signals use only facts already in the code:** BV Nagar, Nellore 524004 office, phone and WhatsApp +91 77310 74075 (listed open all seven days), free survey, written quote, GST on its own line, 20% advance with a ₹500 minimum, insurance asked in writing, published city price lists, move tracking, `/trust/` checks. No reviews, years in business, GST or IBA numbers are claimed, because `trust.js` and `reviews.js` are empty.
- **Meta:** new `title` and `description` for the home page and each state page (titles 52 to 60 characters). `updated` set to 2026-12-04. Hero H1 and lede, the price table, the FAQ and the schema are unchanged.
- **Vehicle rule:** the pages say the Motor Vehicles Act sets a 12-month limit before a vehicle kept in another state must be re-registered, and that a draft change was proposed in July 2026. Re-check this before the next content review.
- **Please confirm:** the page text names no price. Rates stay in the price table, which reads `rate-facts.json`, so the page cannot go out of date when rates change.

## v17.40: official PH logo added (4 Dec 2026)

- New round PH badge (`public/logo.svg`, vector) in the header and footer in place of the old drawn "P" mark.
- Regenerated from the same logo: `favicon.svg`, `favicon.ico`, `favicon-32.png`, `favicon-48.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, `logo.png` (512), `logo-128.png`, and the logo on `og-image.png`.
- `SEOHead.astro` icon links extended (ico + 32px png); service worker precaches `/logo.svg`; `_headers` caches `/logo.svg` and `/favicon.ico`.
- Schema Organization logo, Razorpay checkout image and PWA manifest pick up the new icons through the same file names (no path changes).

## v17.39: 9 service pages added from v10.7.38 (4 Dec 2026)

Built on v17.38. Source: the 9 service pages of `PackersHub_v10_7_38_Footer25.zip` (`src/data/services.json` + `[service].astro`), moved into the v17 structure and rewritten to the v17 honesty rules.

- **New pages (same URLs as v10.7.38):** `/home-shifting-services/`, `/office-relocation-services/`, `/car-transportation/`, `/bike-transportation/`, `/international-relocation/`, `/local-shifting/`, `/intercity-shifting/`, `/industrial-shifting/`, `/packing-services/`. In the sitemap (core), `llms.txt` and `facts.json`, and linked from `/services/`.
- **Each page has:** quick answer, what is included, step-by-step process, packing-plan table (home, local, intercity and packing pages), "what to tell us for a quote" list, state links, related services, trust strip, quote form, FAQ with schema, and a Service schema with no price, rating or offer.
- **Where things live:** text in `src/data/service-pages.js` (edit here only), layout in `src/components/ServicePage.astro`, route in `src/pages/[slug]/index.astro` (kind `service`).
- **Promises removed from the old text:** "100% transit insurance on every move" (now: insurance is on selected moves, ask in writing before you pay), "no hidden charges" and "all-inclusive quote" (now: written quote, GST extra, shown separately), "GST-compliant billing", "same-day and next-day slots" (now: depends on availability, call to check), "pan-India network", "trained crew, not general labour", "dedicated move coordinator", "customs clearance" and "reinstallation" as included services.
- **Check added:** `npm run check:data` fails if a service page has a duplicate or colliding slug, missing fields, a bad title or description length, or any retired promise above.
- **Please decide:** international and industrial moves are not among the five services listed on `/services/`. Their pages promise nothing except "quoted on request, confirmed in writing". Delete the two entries in `service-pages.js` if you do not offer them.

## v17.38: PIN codes on all 1,488 near-town pages (4 Dec 2026)

Built on v17.37. Source: your five Excel files (`near-locations-*-with-pincodes.xlsx`). All 1,488 rows match the 1,488 near towns by city and town name, no gaps, no extras.

- **New data file `src/data/near-pincodes.json`**: `{ "<city-slug>--<town-slug>": "PIN" }`, one per near town. To change a PIN, edit this file only.
- **Every near-town page now shows its PIN** in four places: the quick answer, a new "About {Town}" block (PIN, the city, other towns of the same city with the same PIN), a "What is the PIN code of {Town}?" FAQ (skipped where the hand-written FAQs already ask it, 23 pages), and the Service schema (`PostalAddress.postalCode`). The meta description also gets "(PIN xxxxxx)" after the town name when it stays within 170 characters (1,380 of 1,488 pages).
- **The AI chat** on a near-town page now knows the verified PIN of that town.
- **Border towns:** some listed towns lie outside their city's state (Kasaragod near Mangaluru, Chintamani near Madanapalle, Udgir near Bidar). Their PIN is the town's own, so the text says "the PIN code of {Town}" and never names a state for it, and the schema carries no region.
- **Checks:** `npm run check:data` now fails if a near town has no PIN, a PIN is not 6 digits in the Maharashtra / AP-Telangana / Karnataka / Tamil Nadu / Kerala ranges, or a hand-written text names PINs but not the page's own. `scripts/test-local.mjs` checks the PIN on every page (140,287 checks pass). The keyword check (`check:local-keywords`) still shows 0 problems on both page types.
- **Text fixed to match your Excel (2 pages):** Rajakkamangalam 629503 to 629502, Triprayar 680567 to 680566. Please confirm these two against India Post.
- **Left alone:** `area-facts.json` has Koppam (Palakkad) as 678001, while your Excel has the near town Koppam as 679307. Different pages, but one of them is likely wrong; 679307 looks like the correct Koppam PIN.

## v17.37: near-town and area keyword pass (4 Dec 2026)

Built on v17.36. Changed: the near-town files (`src/copy/near/`), the area files (`src/copy/areas/`), two template lines, and one check script.

- **No keyword twice on a page, counted on what the page really shows** (H1, hand-written body, FAQ, and the text the templates add). Check with `npm run check:local-keywords` (replaces `check:area-keywords`).
- **Near-town pages:** "Best Packers and Movers in {Town}" is the H1. These appear exactly once each: packers and movers {Town}, {Town} packers and movers near me, movers and packers {Town}, house shifting {Town}, local shifting {Town}, and 5 new ones: local packers and movers, packers and movers charges, household shifting, intercity packers and movers, vehicle relocation services. "near me" appears once.
- **Area pages:** same rules as v17.27, now counting template text too. "packers and movers in {Area}" comes from the template's quick answer, so the body no longer repeats it.
- **Template wording:** the "Ask about packers and movers in ..." heading (LocalAgent) is now "Ask about moving from ...", and the near-town quick answer no longer repeats "packers and movers in {Town}". Before this, those two lines printed the phrase twice on every area and near-town page.
- **Tone clean-up:** keyword-list sentences (for example "Home shifting X, office shifting in X, bike and car transport from X ...") were removed, and repeated keywords were rewritten in plain words. Full before/after list is in the Excel change list.
- Also removed 60 stray `<!-- END FILE -->` comments from content files.

## v17.36: Kerala near-town text, 1,483 of 1,488 near pages now have hand-written text (3 Dec 2026)

Built on v17.35 (the enquiry form changes are untouched). Kerala (285 pages, 19 cities) "Near our service locations" pages now carry the supplied town-by-town text, with the same H1 and meta title format as the other four states.

- **H1:** `Best Packers and Movers in {Town} — Safe & Insured Shifting`. **Meta title:** `Packers and Movers {Town} | 100% Insured — PackersHub`. (Both replaced in v17.43, see above.) A town name used under two cities gets the city added (`{Town}, {City}`); titles over 60 characters drop the ` — PackersHub` ending. No two of the 1,483 pages share a title or H1.
- Kerala content came as 3 zips and 2 combined files (60 pages with `=== FILE ===` markers, 45 pages with `FILE n/45` markers); all 285 were split and matched to the site's towns. One slug matched: `kozhikode--mukkam` to `mukkom`.
- 450 links rewritten from `/{state}/{city}/{town}/` to `/{state}/{city}/near/{town}/`; the research tables that came with the files were left out.
- Still on generated text (5 pages): Hindupur (Anantapur), Kanchipuram Sunkuvarchatram, Baindur (Udupi), Naragund (Gadag), V-Kota (Kolar). `alleppey-commercial` has no near list.
- Checked: `npm run check:data` and `node scripts/test-local.mjs` (138,799 checks) pass. A full `astro build` was not run here; run `npm run build` before deploy.

## v17.35: PIN code and floor in the enquiry form, "secure your valuables" request above it (site colours), compact form (3 Dec 2026)

Built on v17.32. The enquiry form (`src/components/QuoteForm.astro`) is one shared component, so every page that carries it changes together: home, 5 state, 100 city, 30 route, 1,570 area and the near-town pages, plus blog, contact, trust, estimator and AI survey pages.

- **New fields:** From PIN code and From floor next to Moving from; To PIN code and To floor next to Moving to. PIN is 6 digits (first digit 1-9, non-digits are stripped as you type). Floors are Ground floor plus 1st to 5th (`floorOptions` in `src/data/services.js`). All four are required in the form.
- **Request above the form:** `src/components/SafeKeepNotice.astro` ("Dear Customer, ...") asks customers to secure money, gold and jewellery, important documents and medicines one day before packing and shifting.
- **Colours:** the request card uses the site palette (white and sky-blue card, navy heading, red lock and accents) instead of orange and cream.
- **Removed:** the phone, WhatsApp and email boxes beside the form. The heading now sits above a full-width form; phone and WhatsApp stay in the header and footer.
- **Where the new fields go:** the WhatsApp message, the `/api/lead` record (`fromPin`, `fromFloor`, `toPin`, `toFloor`), and the partner and owner WhatsApp alerts (added into the existing from/to text, so the approved templates keep the same parameter count). The server treats the four fields as optional, so a request saved on a phone by an older cached page is still accepted.
- Not built or tested with `astro build` here (no network to install packages): run `npm run build` before deploying.

## v17.32: Karnataka near-town text, 1,198 pages in the new title and H1 format (2 Dec 2026)

Built on v17.31. Karnataka (300 pages, 20 cities) "Near our service locations" pages now carry the supplied town-by-town text, with the same H1 and meta title format as the other states. Andhra Pradesh, Telangana, Tamil Nadu and Karnataka together: 1,198 pages with hand-written text.

- **H1:** `Best Packers and Movers in {Town} — Safe & Insured Shifting`. **Meta title:** `Packers and Movers {Town} | 100% Insured — PackersHub`. (Both replaced in v17.43, see above.) A town name used under two cities gets the city added (`{Town}, {City}`); titles over 60 characters drop the ` — PackersHub` ending. No two pages share a title or H1.
- Karnataka slugs matched to the site's: city `hospet` to `hosapete` (all 15 files), `kolar--kgf` to `kgf-kolar-gold-fields`, `shivamogga--nrepur` to `nrepur-narasimharajapura`.
- **3 new towns added to `src/data/nearby-towns.json`** because the supplied files are for towns the site did not have: Dambal (Gadag), Narasapura (Kolar), Barkur (Udupi). Near pages: 1,485 to 1,488; `scripts/test-local.mjs` count raised to match. Gadag, Kolar and Udupi now list 16 towns. The site's Baindur (Udupi), Naragund (Gadag) and V-Kota (Kolar) have no supplied text and stay on generated text.
- 480 links rewritten from `/{state}/{city}/{town}/` to `/{state}/{city}/near/{town}/`; "live tracking" became "milestone tracking" (16 Karnataka pages); a research table that was stuck to the end of `ballari--toranagallu.md` and 60 `<!-- END FILE -->` markers in Tamil Nadu files were removed.
- Still on generated text: Hindupur (Anantapur), Kanchipuram Sunkuvarchatram, Baindur, Naragund, V-Kota and Kerala (290 of 1,488 pages).
- Checked: `npm run check:data` and `node scripts/test-local.mjs` (138,799 checks) pass. A full `astro build` was not run here; run `npm run build` before deploy.

## v17.31: one title and H1 format for 898 near-town pages (2 Dec 2026)

Built on v17.30. Only the `title:` and `h1:` lines in the 898 files of `src/copy/near/` changed (plus the title length limit in `scripts/check-data.mjs`).

- **H1:** `Best Packers and Movers in {Town} — Safe & Insured Shifting`
- **Meta title:** `Packers and Movers {Town} | 100% Insured — PackersHub`
- **Same town under two cities** (289 pages, for example Allagadda under Nandyal and Proddatur): the city is added after the town, `{Town}, {City}`, so no two pages share a title or H1.
- **Longer than 60 characters** (351 pages): the ` — PackersHub` ending is dropped so "100% Insured" stays visible in Google (5 titles are still a little longer because the town name is long). `check-data` now allows near-copy titles up to 90 characters.
- Descriptions, FAQs, body text and the generated pages (Karnataka, Kerala, Hindupur, Sunkuvarchatram) are unchanged. `docs/NEAR-COPY-CHANGES.csv` lists every title and H1.
- Checked: `npm run check:data` and `node scripts/test-local.mjs` pass. A full `astro build` was not run here; run `npm run build` before deploy.

## v17.30: hand-written text for 898 near-town pages (2 Dec 2026)

Built on v17.29. Andhra Pradesh (299), Telangana (300) and now Tamil Nadu (299 pages, 20 cities) "Near our service locations" pages carry the supplied town-by-town text.

- 898 files in `src/copy/near/<city>--<town>.md` (15 per city; Chittoor 14, Kanchipuram 14). Each has its own title, description, H1 and 4 FAQs and about 400 words of local text. On a page with a file, that text replaces the generated intro paragraphs; the generated price question stays first, so every page has 5 FAQs. Rate card, steps, tips, footer, quote form and schema are unchanged.
- Tamil Nadu: three slugs matched to the site's: `karur--panchamadevi` to `panchamadadevi`, `karur--velur` to `velur-namakkal`, `sivakasi--alangulam` to `alangulam-virudhunagar`. Kanchipuram has 15 towns on the site but 14 files: `kanchipuram--sunkuvarchatram` has no text yet.
- 598 links in the Tamil Nadu files were rewritten from `/{state}/{city}/{town}/` to `/{state}/{city}/near/{town}/`. No dead link remains.
- "live tracking" became "milestone tracking" / "milestone updates" (Tamil Nadu pages too). List in `docs/NEAR-COPY-CHANGES.csv`.
- Still on generated text: Hindupur (Anantapur), Kanchipuram Sunkuvarchatram, Karnataka and Kerala near pages (587 of 1,485).
- Checked: `npm run check:data` and `node scripts/test-local.mjs` (138,595 checks) pass. A full `astro build` was not run here (no packages could be installed); run `npm run build` before deploy.

## v17.27: area page keyword pass (1 Dec 2026)

Built on v17.26 (city keyword pass included). Only the 1,570 area files in `src/copy/areas/` changed, plus one new check script.

- **No keyword twice on a page.** Every area page now has "Packers and Movers {Area} {City}" once (the H1) and these 8 keywords exactly once each: packers and movers in {Area}, {Area} packers and movers near me, movers and packers {Area}, house shifting {Area}, local shifting {Area}, local packers and movers {Area}, flat shifting services {Area}, packers and movers charges {Area}. "near me" appears once per page. Check with `npm run check:area-keywords`.
- **Added:** 3 new keywords on every page (local packers and movers, flat shifting services, packers and movers charges) and 7,268 keyword sentences in total.
- **Removed or rewritten:** 1,061 sentences that listed 3 or more keyword forms, 148 sentences that used a keyword as a subject, 59 lowercase fragments, 1,142 repeated keywords rewritten in plain words, 24 "X from X" phrases, 48 list lines. The full before and after list is in the Excel change list.
- **Not changed:** titles, meta descriptions, H1, FAQ questions and answers, price tables, internal links, area facts.

## v17.26: city keyword pass on v17.25 (30 Nov 2026)

Built on v17.25. Only the 100 city files in `src/copy/cities/` changed.

- **42 target keywords, once each.** Every city landing page now carries each of the 42 keywords exactly once in the text that is shown on the page (H1, lede, FAQ and body; the closing "Get a Free Survey" section is not rendered, so it is not counted). Check with `npm run check:city-keywords`.
- **Repeats removed (60).** "Packers and movers in {City}" appeared twice on 40 pages (FAQ question) and "long distance movers" twice on 20 pages (second H2). The second use was swapped for another keyword from the list (professional / local packers and movers, affordable packers and movers, long distance movers near me).
- **Added (3,299 placements).** Three new sections per city page ("Household Shifting {City}", "Cheap Packers and Movers in {City}", "Door to Door Relocation Services from {City}") plus three FAQ entries (office, vehicles, storage). Figures in the new text (1 BHK, 2 BHK, 3 BHK, bike, car, storage) are read from each city's own price table.
- **AI-style wording.** The pages were scanned with the claude-seo phrase table and an invisible-character check. No watermark characters were found. "handle the journey ... end to end" (10 pages), "how long the journey takes" (10 pages) and "bustling" (1 page) were rewritten.
- **Not changed:** titles, meta descriptions, price tables, other files. Overlapping phrases are counted once for the longest keyword, so "relocation services" is not counted again inside "office relocation services".
- **Please confirm before publishing:** the international sentences say PackersHub can pack and move goods inside India for an overseas move and quotes that leg separately. Remove them if you do not offer that.

## v17.25: version upgrade (Astro 7.4.13, Wrangler 4.168)

- `astro` -> `^7.4.13`; `wrangler` -> `^4.168.0`; `engines.node` -> `>=22.22.0` (Astro 7.4 needs Node 22.22.0 or newer; Node 24 LTS also works). `.nvmrc` stays `22` (latest Node 22).
- `wrangler.jsonc`: `compatibility_date` -> `2026-11-23`; `nodejs_compat` flag kept.
- `@cloudflare/workers-types` stays `^4.0.0`, so `npm install` takes the newest 4.x release.
- No code changes needed: the site uses no Astro adapter (`@astrojs/cloudflare` is not a dependency) and `src/worker.ts` is a plain Hono Worker, so the adapter `finalize()` step does not apply. After `npm install`, run `npm run build` and `npm test`.

## Run it
```bash
nvm use            # Node 22.22+ (.nvmrc = 22)
npm install
npm run dev        # http://localhost:4321
npm run build      # checks data, then builds to dist/
npm test           # offline checks: logic, payments, service worker, API, AI, images, redirects, local pages
npm run audit      # after a build: SEO check of every page in dist/
npm run deploy     # build + wrangler deploy
npm run indexnow   # after deploy: submit URLs to IndexNow
```
Deploy details: `docs/WORKERS-SETUP.md`.

## Where things live
| Path | What it is |
|---|---|
| `src/config/site.js` | Phone, WhatsApp, email, address, hours, payment rules, feature switches. Edit here only. |
| `src/data/cities.js`, `states.js` | The 100 cities and 5 states. Pages, sitemap, llms.txt and links follow. |
| `src/data/trust.js`, `partners.js`, `reviews.js`, `faq.js` | Empty or minimal on purpose. Real GST/IBA numbers, verified movers, reviews and FAQs appear on the site only when filled. |
| `src/copy/` | All written content as Markdown: `home.md`, `states/`, `cities/`, `pages/`, `blog/`, `routes/`. Each folder has a `_TEMPLATE.md`. |
| `src/worker.ts`, `src/server/` | The API Worker: lead, whatsapp, chat, scan, pay, track, staff, voice and admin endpoints. |
| `src/pages/`, `src/components/`, `src/layouts/`, `src/styles/global.css` | Templates and design. |
| `public/_headers`, `_redirects` | Security headers, cache rules and 301s from old URLs. |
| `scripts/` | Build helpers and the offline tests. |
| `docs/` | Setup guides and the rollout plan. |

## Content rules
- A city page needs the 10 target keywords once each (`npm run check:keywords`). Do not repeat them more than needed.
- Do not claim IBA approval, insurance cover, guarantees, ratings or reviews unless they are real and written down. `docs/POLICY-FACTS-TO-CONFIRM.md` lists the facts still to confirm.
- Frontmatter in each Markdown file: `title`, `description`, `h1`, `lede`, `faq` (all optional; see `_TEMPLATE.md`).

## Old URLs
`public/_redirects` holds 301 rules for the previous site structure. `npm run test:redirects` checks targets, duplicates, chains and the 2,000-rule limit. Also set a Cloudflare Redirect Rule so `packershub.in/*` goes to `https://www.packershub.in/$1`.

## Admin panel
`/admin/` edits files in your GitHub repo through `src/server/api/admin.js`; each Save is a commit and the site rebuilds. Secrets: `ADMIN_PASSWORD`, `SESSION_SECRET`, `GITHUB_TOKEN` (Contents read/write on this repo only), `GITHUB_REPO`, `GITHUB_BRANCH`.

## Optional features
Payments (Razorpay), WhatsApp bot, AI chat, AI video survey, AI phone agent, live tracking, partner lead routing: each needs its own account or secret. See `docs/FEATURES-SETUP.md`, `docs/PAYMENTS-PWA-SETUP.md`, `docs/VOICE-AGENT-SETUP.md`, `.env.example`.

## తెలుగులో సారాంశం
- IBA approved, Safe Delivery Guarantee, "65% safe" లేబుల్స్, "insurance అన్ని ప్లాన్లలో ఉంది" వాక్యాలు తీసేశాను. కవర్ వివరాలు రాతపూర్వకంగా అడగమని పేజీలు చెబుతాయి.
- టైటిల్స్, H1 నుండి "Insured Transit", "Best" తీసేశాను. Keyword రిపీట్ తగ్గించాను, 10 keywords అన్నీ ఉన్నాయి.
- Drizzle/D1 తీసేశాను. KV id పేస్ట్ చేయాల్సిన అవసరం లేదు, మొదటి deploy లో Wrangler సృష్టిస్తుంది.
- డిప్లాయ్ స్టెప్స్: `docs/WORKERS-SETUP.md`.

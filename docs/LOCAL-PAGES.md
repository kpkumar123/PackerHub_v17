# The page structure

| Pages | Count | URL | Built from |
|---|---|---|---|
| Home | 1 | `/` | `src/pages/index.astro` |
| State hubs | 5 | `/{state}/` | `src/data/states.js`, `src/copy/states/*.md` |
| Cities | 100 (20 per state) | `/{state}/{city}/` | `src/data/cities.js`, `src/copy/cities/*.md` |
| Intercity routes | 30 | `/packers-and-movers-{from}-to-{to}/` | `src/data/routes.json` |
| Local areas | 1,570 | `/{state}/{city}/{area}/` | `src/data/local-areas.json` |
| Near our service locations | 1,488 now (AP 300: 15 per city, Anantapur 16 with Hindupur, Chittoor has 14; Telangana and Tamil Nadu 300 each; Karnataka 303: Gadag, Kolar and Udupi have 16; Kerala 285: 19 cities, alleppey-commercial has no list) | `/{state}/{city}/near/{town}/` | `src/data/nearby-towns.json` |

The 1,500 service pages (`/{state}/{city}/{area}/{service}/`) were removed . Their old URLs redirect to the area page (5 dynamic rules at the top of `public/_redirects`).
Hand-written text for a near-town page lives in `src/copy/near/<city-slug>--<town-slug>.md` (title, description, h1, faq, body). 1,483 of 1,488 near pages have one: Andhra Pradesh 299 (Hindupur has none), Telangana 300, Tamil Nadu 299 (Kanchipuram Sunkuvarchatram has none), Karnataka 300 (Baindur, Naragund and V-Kota have none) and Kerala 285 (every Kerala town). Near-town lists: the 20 Andhra Pradesh cities and the other states are filled. To add a state, add `{ "<city-slug>": [ { "name": "...", "slug": "..." }, ... ] }` entries (15 per city) to `src/data/nearby-towns.json`; pages, footer links, sitemap and llms files follow. The count check in `scripts/test-local.mjs` (`counts.near`) must be raised to the new total.
`npm run check:data` fails the build on a bad entry, a duplicate slug or a city that does not exist.

## What makes each area and near-town page different

All of it is real data or a seeded choice from the copy pools, so a rebuild never changes a page.

- Area name, city, state, the number of areas in the city, the 3 to 5 areas that follow it in the city list.
- The city's own rate card: the price table, the "local shifting price range" (1 BHK Basic to Villa Premium), bike, car and storage prices.
- A seeded pick of 1 intro paragraph pair, 5 tips and 4 FAQs (`src/data/local-copy.js`, picked in `src/lib/local.js`).
- Near-town pages: the town name, the city's rate card (labelled as the city's rate, up to 30 km; a longer move is confirmed in the written quote), 5 tips and 5 FAQs. No distance, landmark or review is invented.

## Pincodes on the area pages

`src/data/area-facts.json` holds the pincode of 1,569 of the 1,570 areas, taken from the six PackersHub pincode directory PDFs (AP, Telangana, Tamil Nadu, Karnataka, Kerala and the 70 expansion areas). Each area page shows it in:
the Quick answer sentence, a "PIN code" line and facts list under "About {area}" (with links to other areas of the city that share the pincode), the first FAQ ("What is the pincode of {area}, {city}?", also in the FAQPage schema), the meta description (right after the place name), the `Service` schema (`PostalAddress.postalCode`), the AI assistant context and `llms-full.txt`.
`nellore--iskcon-city` has no pincode yet: the v2 directory lists "Pinakini Avenue" (524003) in that position, not ISKCON City. Add `"nellore--iskcon-city": { "pincode": "..." }` once it is checked, or replace the area.

## Pincode, landmarks, reviews: only when verified

The site does not invent these.

- **Pincode and nearby landmarks** appear on an area page only after you put them in `src/data/area-facts.json`. Near-town PIN codes live in `src/data/near-pincodes.json` (`<city-slug>--<town-slug>`: PIN); every near town needs one (`npm run check:data` fails without)
  (`"nellore--magunta-layout": { "pincode": "524002", "landmarks": ["...", "..."], "note": "...", "faq": [{ "q": "...", "a": "..." }] }`).
  Fill many at once: `node scripts/area-facts.mjs export nellore`, edit the CSV, `node scripts/area-facts.mjs import file.csv`.
  `check:data` rejects a pincode that is not 6 digits or does not belong to the city's state. A verified pincode also goes into the page's schema.
- **Reviews** appear only from `src/data/local-reviews.json` (key `city--area` or `city`): name, rating 1-5, date, source and at least 40 characters of text. Up to 3 show per page.
  Only real customer reviews belong there. No Review or AggregateRating schema is emitted.

## Footer and breadcrumbs

`src/components/LocalFooter.astro` on every city, area and near-town page: panel A "Popular Areas We Serve in {City}" (15 area links, the set rotates per page) and panel B "Near Our Service Locations" (up to 15 near-town links; left out for a city with no list yet).
Breadcrumbs: Home > State > City > Area, and Home > State > City > Town on near-town pages, with `BreadcrumbList` JSON-LD of the same depth.

## Sitemaps

`/sitemap.xml` is an index. Submit that one URL in Search Console, then the four files appear under it:
`sitemap-core.xml` (home, states, cities, routes, tools, information pages), `sitemap-areas.xml`, `sitemap-near.xml`, `sitemap-blog.xml`.
Only indexable pages are listed.

## Indexing switches (`src/config/site.js > features`)

- `areaPagesIndexable`, `nearPagesIndexable`: `false` puts that group back to noindex and removes it from the sitemap.
- `localRolloutCities: []`: every city's area and near-town pages are indexable. (v17.54 sets the 7 wave-1 cities instead.) Put city slugs in the list to limit indexing to those cities only.

## AI move assistant

A card on every city, area and near-town page ("Ask about ... in {area}") opens the site chat with the page as context.
The browser sends only slugs; `/api/chat` looks up prices and areas itself (`src/server/lib/local-context.js`, `src/data/rate-facts.json`, rebuilt on every build).
Needs `ANTHROPIC_API_KEY` for AI answers; without it the same card answers price, area and survey questions from the page's facts.
Switch off with `features.localAgent: false`.

## Commands

```
npm run check:data        counts, collisions, facts, reviews, rate-facts
npm run test:local        the architecture without a build (58,000+ checks)
npm run build             builds everything
npm run audit:full        counts per page type, thin content (450 words area/near-town, 800 city/route), footer, breadcrumbs, sitemaps, then scripts/audit.mjs
npm run audit:full -- --build    build first with a 4 GB heap and report build errors
```

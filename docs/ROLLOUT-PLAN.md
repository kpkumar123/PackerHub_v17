# Area and near-town page rollout plan

Why: the 1,570 area pages and the near-town pages share copy pools (see docs/LOCAL-PAGES.md). Google can treat many near-identical pages as low value and leave them out of the index. Opening the near-town pages city by city lets you check that each wave gets indexed before adding the next.

Switch: `src/config/site.js > features.localRolloutCities`. Empty list means every city.

**Current setting (v17.54): wave 1 is on. The list holds nellore, tirupati, bengaluru, hyderabad, chennai, kochi and visakhapatnam. Other cities' near-town pages (and area pages without their own copy file) stay noindex and out of the sitemaps until you add them. To open every city again, set the list to `[]`.**

## Waves

| Wave | When | Cities in the list |
|---|---|---|
| 1 | Deploy day | nellore, tirupati, bengaluru, hyderabad, chennai, kochi, visakhapatnam (already set in `localRolloutCities`) |
| 2 | After 3 to 4 weeks, if wave 1 is mostly indexed | add 5 more cities not in wave 1 (for example vijayawada, coimbatore, madurai, mysuru, guntur) |
| 3 | 3 to 4 weeks later | add 10 more cities |
| 4 | 3 to 4 weeks later | the rest |

## Before each wave
1. Fill `src/data/area-facts.json` for the new cities: verified pincode and landmarks only (`node scripts/area-facts.mjs export <city>`, edit the CSV, `import`). Pages with real local facts index far better.
2. Add real customer reviews to `src/data/local-reviews.json` where you have them.
3. `npm run check:data && npm run build`, deploy, then `npm run indexnow`.

## What to check in Search Console (Pages report)
- Area and service URLs of the live cities: how many are "Indexed" and how many "Crawled, currently not indexed".
- If more than about half are not indexed after 4 weeks, do not add the next wave. Add more local facts first.
- Submit only `https://www.packershub.in/sitemap.xml`.

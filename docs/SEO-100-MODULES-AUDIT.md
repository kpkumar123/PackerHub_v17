# PackersHub: 100-modules SEO audit (v17.42)

Checked `packershub-astro-v17-41` against `PackersHub_100_Modules_Complete_Master_Blueprint.html`, module by module, in the source code and content files.
**Not possible in the build environment:** `npm install` and `astro build` (no network), so nothing below was checked on rendered pages. Run `npm run build`, then `npm run release` (full-site audit) and `npm test` before deploying.

Legend: ✅ already in v17.41 · 🆕 added in v17.42 · ↔ site deliberately differs from the blueprint (reason given) · 🔍 check on the live site after deploy · 🔑 needs your account, real data or monthly manual work · ⛔ not applied (reason given)

## What changed in v17.42

| File | Change | Modules |
|---|---|---|
| `src/components/KeyTakeaways.astro` (new), `src/pages/[slug]/[city].astro` | "Key takeaways" box on all 100 city pages: starting price, how a quote works, distance from the Nellore office, number of area and near-town pages. Every line is read from the site's own data; a line with no data is left out. | 32, 61 |
| `src/pages/[slug]/[city].astro`, `src/components/FAQ.astro` (`id="faq"`), `global.css` | Jump-link bar on city pages (first six sections, Free quote, FAQ). Real anchors in the HTML. | 27 |
| `src/components/CityMap.astro` (new) | Lazy-loaded Google Map (`loading="lazy"`) on city pages, below the fold, so no LCP cost. `frame-src` already allowed it. | 97 |
| `src/lib/sitemaps.js`, `src/pages/sitemap-images.xml.js` (new), robots.txt, llms.txt, facts.json | `sitemap-images.xml`: home images now, and a city's photo automatically once that city's `.md` has `image:`. | 37 |
| `src/components/Telemetry.astro` (new), `QuoteForm.astro`, `BaseLayout.astro` | GA4 events `phone_call_click`, `whatsapp_lead_click`, `quote_form_submit`. Silent unless `PUBLIC_GA4_ID` is set. No personal data sent. | 60 |
| `SEOHead.astro`, `.env.example`, `public/_headers` | Optional Microsoft Clarity: set `PUBLIC_CLARITY_ID`. CSP entries added. Off by default. | 60 |
| `src/lib/schema.js` | `QuoteAction` in the `WebSite` node, pointing to `/contact/#quote`. | 45 |
| `src/pages/robots.txt.js` | `Disallow` for `?utm_`, `?fbclid=`, `?gclid=` in every bot group; image sitemap line. | 01 |
| `scripts/full-site-audit.mjs` | The image sitemap is allowed to repeat page URLs (the audit flagged any URL in two sitemaps). | 37, 90 |

## Decisions for you (nothing changed until you say so)

1. **DONE in v17.43: "100% Insured" in 1,483 near-town page titles** (also "Safe & Insured Shifting" in their H1s). Your own `/transit-insurance-and-claims/` page says cover depends on the policy and may be charged separately, and module 49 calls transit insurance optional. Modules 15 and 70 forbid claims a customer cannot verify. Suggested: replace with a factual title such as "Packers and Movers {Town}, {City} | Free Survey". This changes 1,483 live titles, so it should be a deliberate step.
2. **Postal code:** the blueprint (module 91) says 524001; the site, README and schema use **524004**. Confirm which is correct, then make every directory match.
3. **Phone format:** blueprint `+91 7731074075`; site shows `+91 77310 74075` (schema and `tel:` use `+917731074075`). Pick one display format for NAPW.
4. **Website `sameAs`** holds only the WhatsApp link. Add Google Business Profile, Facebook, LinkedIn, YouTube, Justdial, Sulekha, IndiaMART URLs in `src/config/site.js` once they exist (modules 84, 85).

## Module by module

### Pillar 1: Technical and on-page (1 to 10)
| # | Status | Note |
|---|---|---|
| 01 | ✅🆕 | All named AI bots allowed (plus Claude-SearchBot, Perplexity-User and others). Tracking-parameter disallows added. `/*.json$` is **not** blocked: `/facts.json` is a public, linked file. |
| 02 | ↔🆕 | Sitemap index with core / areas / near / blog (+ images). States, cities, routes and services sit inside `core`. `sitemap-news.xml` not built (module 80). |
| 03 | ↔ | Real `lastmod` from content dates. `priority` is left out on purpose (Google ignores it; the audit warns if present). |
| 04 | ↔ | Canonicals are self-referencing and clean (`trailingSlash: always`). URL pattern is `/{state}/{city}/`, not `/packers-and-movers-{city}`. Do not switch: 3,200 pages and 1,035 redirects are built on this structure. |
| 05 | ✅🔍 | Titles are held to 60 characters (`fitTitle`). Descriptions: 34 city, 107 area and 17 near-town descriptions are under 120 characters (blueprint asks 150 to 160); none exceed 160. Optional copy work. |
| 06 | 🔍 | One `<h1>` per template in the code. The built-output audit checks duplicates; confirm heading levels after build. |
| 07 | ✅ | `<header>`, `<nav aria-label>`, `<main id="main">`, `<article>`, `<section>`, `<footer>`. The skip link targets `#main` (blueprint says `main-content`; same function). |
| 08 | ⛔ | No Telugu, Tamil, Kannada or Malayalam pages exist, so hreflang to them would point at 404s. Only `en-IN` and `x-default` are output. Needs the vernacular pages first (module 100). |
| 09 | ✅ | `og:*` with 1200x630 image and `twitter:card=summary_large_image`. |
| 10 | ✅🔍 | HSTS, `nosniff`, frame and referrer headers, `security.txt` (expires 2027-12-31). HTTP-to-HTTPS, non-www-to-www and Brotli are Cloudflare settings: verify with `curl -I`. |

### Pillar 2: GEO (11 to 20)
| # | Status | Note |
|---|---|---|
| 11 | 🔑 | Monthly log check in Cloudflare analytics. |
| 12 | ✅ | `/llms.txt` generated from data, with the entity sentence. |
| 13 | ✅ | `/llms-full.txt`. |
| 14 | ✅ | A "Quick answer" (`.qa`) opens every city page (81 written, 19 built from the price table), route page and blog post. Not under every `<h2>`. |
| 15 | ✅ | `trust.js` publishes only filled fields; rating schema only from 5 or more real reviews. **Exception: decision 1 above.** |
| 16 | 🔑 | Off-site: directories, PR, social. |
| 17 | 🔑 | Monthly 25-prompt citation check. |
| 18 | ✅ | Price tables on city pages and a price table component on route pages. |
| 19 | ✅ | Visible `<time datetime>` ("Last updated") tied to `dateModified`. |
| 20 | ✅ | © line in footer; one entity sentence reused in footer, About, llms.txt and schema. |

### Pillar 3: AEO (21 to 30)
| # | Status | Note |
|---|---|---|
| 21, 22 | ✅ | Question headings and answer-first paragraphs in city, route and blog copy. |
| 23 | ✅ | `Steps.astro` renders the process as `<ol>`. |
| 24, 25 | 🔍 | Content-level (bold lead-ins, table captions). Spot-check after build. |
| 26 | ✅ | City pages 8 to 14 FAQs, route pages 6, area and near-town pages 4, each with matching FAQPage JSON-LD (confirmed in code on city, area, near-town, route, state and service templates). Note: Google now shows FAQ rich results only for a few site types, so this helps answer engines, not SERP snippets. |
| 27 | 🆕 | Jump links on city pages. |
| 28 | ✅ | `SpeakableSpecification` on `h1` and `.qa`. |
| 29 | 🔑 | Monthly People Also Ask mining. |
| 30 | ⛔ | QAPage is meant for pages with user-submitted answers; route pages already carry FAQPage. Not a fit. |

### Pillar 4: AIO (31 to 40)
| # | Status | Note |
|---|---|---|
| 31 | ✅ | City copy covers cost, packing, transit, GST, storage, vehicles. |
| 32 | 🆕 | Key takeaways box (city pages). Not added to blog or route pages. |
| 33 | ⛔ | "Who is this best for" block not added: the same block on 100 city pages would be shared text and works against module 64. Better written per city by hand. |
| 34 | ✅ | `<figure>` on city pages. No per-city photos yet, so a designed placeholder shows (see 68). |
| 35 | ✅ | `ImageObject` primary image linked by `@id`. Per-city images get schema once photos exist. |
| 36 | ✅ | `scripts/optimize-images.mjs` (sharp). 0 uploaded images today. |
| 37 | 🆕 | Image sitemap. |
| 38 | 🔑 | No videos yet; add VideoObject when real videos exist. |
| 39 | 🔑 | Infographics are a design asset. |
| 40 | ✅ | `max-image-preview:large` on every indexable page. |

### Pillar 5: AXO (41 to 50)
| # | Status | Note |
|---|---|---|
| 41, 42, 44 | ✅ | Native `button`, `a`, `form`, `select`; `<label for>`, `autocomplete`, `aria-describedby`, `role="alert"`, `aria-expanded`. |
| 43 | ✅ | No timed or exit-intent popups; chat opens only on click. |
| 45 | 🆕 | `QuoteAction`. |
| 46 | ⛔ | There is no `/search` page, and Google retired the sitelinks search box in 2024. |
| 47 | ✅🔑 | Privacy, Terms, Transit insurance and claims pages exist. No separate cancellation and refund page: add one with your real policy. |
| 48 | ✅ | `tel:` and `wa.me` links. |
| 49 | 🔍 | Inclusions and exclusions are in city copy and the policy page; confirm wording after build. |
| 50 | ✅ | Honeypot field, server check, and 10 leads per hour per IP (needs the KV binding). |

### Pillar 6: SXO / CRO (51 to 60)
| # | Status | Note |
|---|---|---|
| 51 to 55 | ✅🔍 | Hero, quote form (it asks for more than 3 fields: name, mobile, type, cities, PINs, floors), floating Call / WhatsApp / AI chat bar. Module 53 (3 fields) is a conversion decision for you; the survey needs the extra fields. |
| 56 | 🔍 | Astro inlines small stylesheets, fonts load with `display=swap`, the font stylesheet is non-blocking. Measure LCP, INP, CLS in PageSpeed Insights after deploy. |
| 57 | ✅🆕 | Lazy iframes and images. |
| 58 | ✅ | `manifest.webmanifest` and `sw.js` (tested). |
| 59 | 🔍 | Palette is navy on white; run a contrast check on the live pages. |
| 60 | 🆕🔑 | GA4 events and optional Clarity added. You must supply `PUBLIC_GA4_ID` and optionally `PUBLIC_CLARITY_ID`. |

### Pillar 7: LLMO (61 to 70)
| # | Status | Note |
|---|---|---|
| 61 | ✅🆕 | Takeaways name PackersHub and the city in each line. Older copy still uses "we" in places. |
| 62, 63 | ✅ | One entity sentence from `SITE.entity`. One stray variant, "Packers Hub", is the schema `alternateName` (intentional). |
| 64 | ✅ | `test-local` measures overlap between sibling pages (avg 0.15 areas, 0.23 near-towns) and unique words per page. |
| 65 | 🔑 | Needs real customer reviews (`reviews.json` is still empty). |
| 66 | ⛔ | Local-vs-PackersHub comparison table not added: it needs claims you can prove. |
| 67 | 🔑 | Person author schema only with a real named person and bio. Blog posts are bylined to the PackersHub desk. |
| 68 | 🔑 | Real photos. |
| 69 | 🔑 | Real, dated shift logs. |
| 70 | ✅ | `npm run release` plus `check-data`. **Does not catch decision 1.** |

### Pillar 8: AISO (71 to 80)
| # | Status | Note |
|---|---|---|
| 71 | ✅ | Static Astro output: copy, tables, FAQ and JSON-LD are in the HTML. |
| 72, 73 | ✅ | Home, 5 states, 100 cities, areas, near towns, routes, services, blog; contextual links and footer link panels (15 areas and up to 15 towns per page). |
| 74 | 🔑 | Anchor-text mix needs a crawl (Screaming Frog). |
| 75 | ✅ | 30 route pages (blueprint lists 5 corridors). |
| 76 | ✅🔍 | 9 service pages (blueprint says 10: Transit insurance is a policy page). |
| 77 | ✅ | 340 blog posts. |
| 78, 79 | 🔑 | Monthly GSC regex, quarterly crawl. The audit script already reports orphan pages. |
| 80 | ⛔ | News sitemap needs real dated launch announcements. |

### Pillar 9: AGI / knowledge graph (81 to 90)
| # | Status | Note |
|---|---|---|
| 81 | ✅ | Connected `@graph` with `@id` nodes: business, WebSite, WebPage, Service, FAQPage, BreadcrumbList. |
| 82 | ✅ | `knowsAbout`, `areaServed`. `hasCredential` is not output: GST, Udyam and IBA fields in `trust.js` are empty. Fill them and `taxID` appears automatically. |
| 83 to 85 | 🔑 | Wikidata, Knowledge Panel, `sameAs` and citations need your live profiles. |
| 86 | ✅ | `BreadcrumbList` on all templates. |
| 87 | ✅ | `MovingCompany` and `Service`; no Product schema. |
| 88 | 🔑 | Quarterly competitor matrix (you already run these). |
| 89 | ✅ | README version notes. Add the v17.42 entry (done in this release). |
| 90 | 🔑 | Monthly scorecard. |

### Pillar 10: LSEO (91 to 100)
| # | Status | Note |
|---|---|---|
| 91 | 🔑 | See decisions 2 and 3. |
| 92 | ✅ | `<address>` in the footer and contact page; `tel:` links. |
| 93 | 🔑 | Google Business Profile work. |
| 94 | ✅ | 1,570 area pages (Bengaluru 40, Hyderabad, Chennai and Nellore 30 each, others 15), 365+ words each. |
| 95 | ✅ | City coordinates in `Service.areaServed`; verified PIN codes on area pages only where known. |
| 96 | ✅ | Straight-line distance from the Nellore office (haversine) on every city page, now also in the takeaways. |
| 97 | 🆕 | Lazy city map. |
| 98, 99 | ✅🔑 | WhatsApp automation exists in the Worker; review links and replies need your Google and Justdial URLs and daily handling. |
| 100 | ⛔ | Vernacular pages are a separate content project (and the prerequisite for module 08). |

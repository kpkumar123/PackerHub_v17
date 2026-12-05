// Page models for the area pages and the "near our service locations" town pages, plus the two footer link blocks.
// Plain JavaScript with no Vite-only imports, so scripts/test-local.mjs can run every function in Node.
//
// Every page gets its own text from three sources, all of them real:
//   1. its own address (state / city / area / service) and the city's own rate card,
//   2. a seeded pick from the copy pools in data/local-copy.js (the seed is the page address, so builds never change),
//   3. verified facts and real reviews, only when someone has put them in data/area-facts.json or data/local-reviews.json.
// Nothing is guessed: no pincodes, landmarks or reviews are generated.
import { SITE } from '../config/site.js';
import { areasOf, areaPath } from '../data/areas.js';
import { cityUrl } from './paths.js';
import { km } from './geo.js';
import { nearTownsOf, nearPath, nearPin } from '../data/nearby.js';
import { AREA_INTRO_A, AREA_INTRO_B, AREA_PRICE_NOTE, TIPS, STEPS, AREA_PRICE_FAQ, FAQ_POOL, NEAR_INTRO_A, NEAR_INTRO_B, NEAR_WHY, NEAR_INCLUDES, NEAR_LOCAL, NEAR_TIPS, NEAR_FAQ } from '../data/local-copy.js';
import facts from '../data/area-facts.json';
import reviewStore from '../data/local-reviews.json';

/* ------------------------------------------------------------ small helpers */

/** FNV-1a, 32 bit: the same string always gives the same number, on every machine. */
export function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** Up to n distinct items of `pool`, chosen by walking it with a stride that depends on the seed. Items failing ok() are skipped. */
export function pickN(pool, seed, n, ok = () => true) {
  const len = pool.length;
  if (!len) return [];
  let stride = 1 + (Math.floor(seed / len) % Math.max(1, len - 1));
  while (gcd(stride, len) !== 1) stride++;
  const out = [];
  let i = seed % len;
  for (let k = 0; k < len && out.length < n; k++) {
    if (ok(pool[i])) out.push(pool[i]);
    i = (i + stride) % len;
  }
  return out;
}

/** Fill {tokens}. An undefined token throws (a typo must never reach a page); an empty string is allowed. */
export function fill(tpl, ctx) {
  return tpl.replace(/\{([A-Za-z0-9]+)\}/g, (_, k) => {
    if (ctx[k] === undefined || ctx[k] === null) throw new Error(`local copy: no value for {${k}} in "${tpl.slice(0, 60)}"`);
    return String(ctx[k]);
  });
}

/** Rupee text with Indian grouping: 6500 -> "₹6,500" (the same format lib/pricing.js and lib/estimator.js print). */
export const inr = (n) => `₹${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
const joinList = (arr) => (arr.length < 3 ? arr.join(' and ') : `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/* ------------------------------------------------------------ prices (from the city's own rate card) */

/** Flat token set built from one city rate card (see lib/rate-parse.js for the card shape). */
export function priceTokens(card) {
  const n = card.near;
  const store = card.store;
  const storeLine = store
    ? `One 1 BHK-size load on the Basic plan costs ${inr(store[0])} for 1 month, ${inr(store[1])} for 3 months, ${inr(store[2])} for 6 months and ${inr(store[3])} for 12 months, total for the period, GST extra.`
    : 'Storage is quoted after the free survey, because the price depends on the size of the load and the period. GST is extra.';
  return {
    basic: inr(n['1 BHK'].basic), full: inr(n['1 BHK'].full), premium: inr(n['1 BHK'].premium),
    b2: inr(n['2 BHK'].basic), b3: inr(n['3 BHK'].basic), villa: inr(n.Villa.basic),
    bike: inr(n.Bike.basic), bikeFull: inr(n.Bike.full), bikePremium: inr(n.Bike.premium),
    car: inr(n.Car.basic), carFull: inr(n.Car.full), carPremium: inr(n.Car.premium),
    low: inr(n['1 BHK'].basic), high: inr(n.Villa.premium),
    store1: store ? inr(store[0]) : '', store3: store ? inr(store[1]) : '', storeLine,
  };
}

/* ------------------------------------------------------------ verified facts and real reviews */

const PIN = /^[1-9]\d{5}$/;
/** Verified local facts for one area, or null. Shape in docs/LOCAL-PAGES.md. A bad pincode is dropped here and fails check-data. */
export function areaFacts(city, area) {
  const f = facts[`${city.slug}--${area.slug}`];
  if (!f) return null;
  const pincode = PIN.test(String(f.pincode ?? '')) ? String(f.pincode) : '';
  const landmarks = Array.isArray(f.landmarks) ? f.landmarks.map(String).filter(Boolean).slice(0, 8) : [];
  const note = typeof f.note === 'string' ? f.note.trim() : '';
  const faq = Array.isArray(f.faq) ? f.faq.filter((x) => x?.q && x?.a) : [];
  if (!pincode && !landmarks.length && !note && !faq.length) return null;
  return { pincode, landmarks, note, faq };
}

/** Up to 3 real customer reviews: the area's own first, then the city's. Empty until real ones are added. */
export function localReviews(city, area) {
  const ok = (r) => r && r.name && Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 5 && String(r.text ?? '').trim().length >= 40 && r.date;
  const own = (reviewStore[`${city.slug}--${area.slug}`] ?? []).filter(ok);
  const cityWide = (reviewStore[city.slug] ?? []).filter(ok);
  return [...own, ...cityWide].slice(0, 3);
}

/* ------------------------------------------------------------ neighbours and routes */

/** The n areas that follow `area` in the city's list, wrapping round. Different for every area, so link equity and text vary. */
export function neighbours(city, area, n = 8) {
  const list = areasOf(city);
  const i = list.findIndex((a) => a.slug === area.slug);
  const out = [];
  for (let k = 1; k < list.length && out.length < n; k++) out.push(list[(i + k) % list.length]);
  return out;
}

const routesTouching = (routes, city) => routes.filter((r) => r.from.slug === city.slug || r.to.slug === city.slug);

/** Sentence about moves out of the city. Names the published route pages when the city has any. */
export function routesLine(city, routes) {
  const mine = routesTouching(routes, city).slice(0, 4);
  if (!mine.length) return 'The cost estimator on this site prices a move between any two of the 100 cities from the same rate cards.';
  const names = mine.map((r) => `${r.origin} to ${r.destination} (${r.distanceKm} km)`);
  return `Route pages with distance and delivery time are published for ${joinList(names)}.`;
}

/* ------------------------------------------------------------ area page model */

const baseCtx = (city, area, near, price, extra = {}) => ({
  area: area.name, city: city.name, state: city.stateName, n: areasOf(city).length,
  near: near[0]?.name ?? city.name, near2: near[1]?.name ?? city.name, near3: near[2]?.name ?? city.name,
  nearList: joinList(near.slice(0, 5).map((a) => a.name)),
  phone: SITE.phoneDisplay, advance: SITE.pay.advancePct, minAdvance: SITE.pay.minAdvance,
  ...price, ...extra,
});

export function areaModel({ city, area, card, routes = [] }) {
  const key = `${city.slug}/${area.slug}`;
  const near = neighbours(city, area, 8);
  const price = priceTokens(card);
  const ctx = baseCtx(city, area, near, price, { routesLine: routesLine(city, routes) });
  const seed = (salt) => hash32(`${key}:${salt}`);
  const pick1 = (pool, salt) => pickN(pool, seed(salt), 1)[0];

  const intro = [fill(pick1(AREA_INTRO_A, 'a'), ctx), fill(pick1(AREA_INTRO_B, 'b'), ctx)];
  const priceNote = fill(pick1(AREA_PRICE_NOTE, 'n'), ctx);
  const tips = pickN(TIPS, seed('tips'), 5).map((t) => fill(t, ctx));
  const steps = STEPS.map(([h, t]) => [h, fill(t, ctx)]);

  const f = areaFacts(city, area);
  const own = (f?.faq ?? []).slice(0, 2).map((x) => ({ q: x.q, a: x.a }));
  const generated = [pick1(AREA_PRICE_FAQ, 'pf'), ...pickN(FAQ_POOL, seed('faq'), 3, (x) => (x.needs ?? []).every((k) => ctx[k]))]
    .map((x) => ({ q: fill(x.q, ctx), a: fill(x.a, ctx) }));
  const faqs = [...own, ...generated].slice(0, 4);

  // Pincode details: only when the area has a verified pincode in area-facts.json.
  const pin = f?.pincode ?? '';
  const samePin = pin
    ? areasOf(city).filter((a) => a.slug !== area.slug && String(facts[`${city.slug}--${a.slug}`]?.pincode ?? '') === pin).slice(0, 8)
    : [];
  const pinFaq = pin
    ? {
        q: `What is the pincode of ${area.name}, ${city.name}?`,
        a: `The pincode of ${area.name} in ${city.name}, ${city.stateName} is ${pin}.${samePin.length ? ` The same PIN code also covers ${joinList(samePin.slice(0, 5).map((a) => a.name))}.` : ''} Use it in your pickup address when you book packers and movers in ${area.name}. For a move to another pincode, the written quote after a free survey fixes the price.`,
      }
    : null;

  return {
    key, near, ctx, intro, priceNote, tips, steps, faqs, facts: f, pin, samePin, pinFaq,
    reviews: localReviews(city, area),
    priceRows: ['1 BHK', '2 BHK', '3 BHK', 'Villa', 'Bike', 'Car'].map((k) => [k, card.near[k]]),
    priceRange: { low: price.low, high: price.high },
    quickAnswer: `PackersHub provides packers and movers in ${area.name}, ${city.name}. A 1 BHK move up to 30 km starts at ${price.basic} on the Basic plan, ${price.full} with Fully Packing and ${price.premium} with Premium. GST is extra, and the written quote follows a free survey.${pin ? ` The PIN code of ${area.name} is ${pin}.` : ''}`,
  };
}

/* ------------------------------------------------------------ near-town page model */

/** Model for /{state}/{city}/near/{town}/ : a town around the city. Uses the city's own rate card; no distance or landmark is ever invented. */
export function nearModel({ city, town, card, routes = [] }) {
  const key = `${city.slug}/near/${town.slug}`;
  const others = nearTownsOf(city).filter((t) => t.slug !== town.slug);
  const price = priceTokens(card);
  const ctx = {
    town: town.name, area: town.name, city: city.name, state: city.stateName,
    near: others[0]?.name ?? city.name, near2: others[1]?.name ?? city.name, near3: others[2]?.name ?? city.name,
    nearList: joinList(others.slice(0, 5).map((t) => t.name)),
    phone: SITE.phoneDisplay, advance: SITE.pay.advancePct, minAdvance: SITE.pay.minAdvance,
    routesLine: routesLine(city, routes), ...price,
  };
  const seed = (salt) => hash32(`${key}:${salt}`);
  const pick1 = (pool, salt) => pickN(pool, seed(salt), 1)[0];

  const intro = [fill(pick1(NEAR_INTRO_A, 'a'), ctx), fill(pick1(NEAR_INTRO_B, 'b'), ctx)];
  const why = fill(pick1(NEAR_WHY, 'why'), ctx);
  const localNote = fill(pick1(NEAR_LOCAL, 'loc'), ctx);
  const includes = NEAR_INCLUDES.slice();
  const tips = pickN(NEAR_TIPS, seed('tips'), 5).map((t) => fill(t, ctx));
  const steps = STEPS.map(([h, t]) => [h, fill(t, ctx)]);
  const [first, ...rest] = NEAR_FAQ;
  const faqs = [first, ...pickN(rest, seed('faq'), 4, (x) => (x.needs ?? []).every((k) => ctx[k]))]
    .map((x) => ({ q: fill(x.q, ctx), a: fill(x.a, ctx) }));

  // PIN code: only the one the owner supplied (src/data/near-pincodes.json). A town can be across a state border from its city,
  // so the text names the town's PIN and never says which state it is in.
  const pin = nearPin(city, town);
  const samePin = pin ? others.filter((t) => nearPin(city, t) === pin).slice(0, 8) : [];
  const pinFaq = pin
    ? {
        q: `What is the PIN code of ${town.name}?`,
        a: `The PIN code of ${town.name}, near ${city.name}, is ${pin}.${samePin.length ? ` The same PIN code also covers ${joinList(samePin.slice(0, 5).map((t) => t.name))}.` : ''} Put it in your pickup address on the quote form so the free survey is booked for the right place.`,
      }
    : null;

  return {
    key, others, ctx, intro, why, localNote, includes, tips, steps, faqs, pin, samePin, pinFaq,
    priceRows: ['1 BHK', '2 BHK', '3 BHK', 'Villa', 'Bike', 'Car'].map((k) => [k, card.near[k]]),
    quickAnswer: `PackersHub moves households and offices from ${town.name}, near ${city.name}. The ${city.name} rate card starts at ${price.basic} for a 1 BHK on the Basic plan up to 30 km, ${price.full} with Fully Packing and ${price.premium} with Premium. GST is extra, and the written quote after a free survey is the price you pay.${pin ? ` The PIN code of ${town.name} is ${pin}.` : ''}`,
  };
}

/** Every visible word the generated models carry, for the thin-content check in scripts/test-local.mjs. */
export function modelWords(m) {
  const parts = [m.quickAnswer, m.lead, m.why, m.localNote, m.priceNote, ...(m.intro ?? []), ...(m.includes ?? []), ...(m.tips ?? []),
    ...(m.steps ?? []).flat(), ...m.faqs.flatMap((f) => [f.q, f.a]), ...(m.priceRows ?? []).flat().map((c) => (typeof c === 'object' ? '' : String(c)))];
  return parts.filter(Boolean).join(' ').split(/\s+/).filter(Boolean).length;
}

/* ------------------------------------------------------------ titles for near-town pages */

const clip = (text, max) => (text.length <= max ? text : text.slice(0, max - 1).replace(/\s+\S*$/, '').trimEnd() + '…');
/** Title <= 60 characters, never cut mid-name: tries shorter wordings first. */
export function nearTitle(town, city) {
  const tries = [
    `Packers and Movers ${town.name} Near ${city.name} | ${SITE.name}`,
    `Packers and Movers ${town.name} Near ${city.name}`,
    `${town.name} Packers and Movers, ${city.name}`,
    `${town.name} Packers Movers, ${city.name}`,
  ];
  // The city is always in the title, so the same town listed under two cities never gets the same title.
  return tries.find((x) => x.length <= 60) ?? clip(`${town.name} Packers, ${city.name}`, 60);
}
export function nearDescription(town, city, card) {
  const n = card?.near;
  return clip(`Packers and movers in ${town.name}, near ${city.name}, by PackersHub: 1 BHK rates from ${inr(n['1 BHK'].basic)} on the ${city.name} card, free survey, written quote, GST extra. Call ${SITE.phoneDisplay} or WhatsApp.`, 158);
}

/* ------------------------------------------------------------ footer link blocks */

const AREA_TEXT = [
  (a) => `Packers and Movers in ${a}`,
  (a) => `Packers & Movers ${a}`,
  (a) => `Home Shifting in ${a}`,
  (a) => `${a} Packers and Movers`,
  (a) => `Movers and Packers in ${a}`,
  (a) => `House Shifting Services in ${a}`,
];
const NEAR_TEXT = [
  (t) => `Packers and Movers in ${t}`,
  (t) => `${t} Packers and Movers`,
  (t) => `Movers and Packers ${t}`,
  (t) => `House Shifting in ${t}`,
];
const FOOTER_TOTAL = 15;

/** Section A: 15 area links in this city, starting after the current area so every page links to a different set. */
export function footerAreaLinks(city, area = null) {
  const list = areasOf(city);
  const i = area ? list.findIndex((a) => a.slug === area.slug) : -1;
  const ordered = i >= 0 ? [...list.slice(i + 1), ...list.slice(0, i)] : list.slice();
  const seed = hash32(`${city.slug}/${area?.slug ?? ''}:fa`);
  const links = ordered.slice(0, FOOTER_TOTAL).map((a, k) => ({
    href: areaPath(city, a), text: AREA_TEXT[(k + seed) % AREA_TEXT.length](a.name), title: `Packers and movers in ${a.name}, ${city.name}`,
  }));
  // A 15-area city has only 14 other areas on an area page: the 15th link goes to the city page.
  if (links.length < FOOTER_TOTAL && area) links.push({ href: cityUrl(city), text: `All areas in ${city.name}`, title: `Packers and movers in ${city.name}, ${city.stateName}` });
  return links;
}

/** Section B, "Near Our Service Locations": up to 15 links to the near-town pages of this city (empty when the city has none yet).
 *  On a near-town page the page itself is left out and the 15th link goes to the city page. */
export function footerNearLinks(city, town = null) {
  const list = nearTownsOf(city).filter((t) => !town || t.slug !== town.slug);
  if (!list.length) return [];
  const seed = hash32(`${city.slug}/${town?.slug ?? ''}:fn`);
  const links = list.slice(0, FOOTER_TOTAL).map((t, k) => ({
    href: nearPath(city, t), text: NEAR_TEXT[(k + seed) % NEAR_TEXT.length](t.name), title: `Packers and movers in ${t.name}, near ${city.name}`,
  }));
  if (links.length < FOOTER_TOTAL && town) links.push({ href: cityUrl(city), text: `Packers and Movers in ${city.name}`, title: `Packers and movers in ${city.name}, ${city.stateName}` });
  return links;
}

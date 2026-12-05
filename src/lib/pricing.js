// Starting prices are read from the city markdown files themselves (the first "| 1 BHK | Basic | Fully | Premium |" row),
// so the home page, state pages, FAQs and llms-full.txt can never disagree with the city pages.
const raw = import.meta.glob('/src/copy/cities/[!_]*.md', { query: '?raw', import: 'default', eager: true });

const num = (s) => Number(String(s).replace(/,/g, ''));
const ROW = /\|\s*1 BHK\s*\|\s*₹([\d,]+)\s*\|\s*₹([\d,]+)\s*\|\s*₹([\d,]+)\s*\|/;

const rows = {};
for (const [path, text] of Object.entries(raw)) {
  const slug = path.split('/').pop().replace(/\.md$/, '');
  const m = ROW.exec(text);
  if (m) rows[slug] = { basic: num(m[1]), full: num(m[2]), premium: num(m[3]) };
}

/** Rupee text with Indian digit grouping, e.g. 6500 -> "₹6,500". */
export const inr = (n) => `₹${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

/** { basic, full, premium } for a 1 BHK move up to 30 km, or null when the city file has no price row. */
export const cityPrice = (city) => rows[city.slug] ?? null;

/** Lowest and highest Basic 1 BHK price (and the cities they belong to) over a list of cities. */
export function priceRange(list) {
  const priced = list.map((c) => ({ c, p: cityPrice(c) })).filter((x) => x.p);
  if (!priced.length) return null;
  priced.sort((a, b) => a.p.basic - b.p.basic || a.c.name.localeCompare(b.c.name));
  const lo = priced[0];
  const hi = priced[priced.length - 1];
  return { min: lo.p.basic, max: hi.p.basic, minCity: lo.c, maxCity: hi.c, count: priced.length };
}

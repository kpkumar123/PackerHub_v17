import { SITE } from '../config/site.js';
import { cities } from '../data/cities.js';
import { cityDisplay } from '../data/city-aliases.js';
import rateFacts from '../data/rate-facts.json';

/** Trim to a length without cutting a word. */
export function clip(text, max) {
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/\s+\S*$/, '').trimEnd() + '…';
}

/** Title <= 60 chars: drop the brand suffix first, then clip. */
export function fitTitle(main, brand = SITE.name) {
  const full = `${main} | ${brand}`;
  return full.length <= 60 ? full : main.length <= 60 ? main : clip(main, 60);
}

// Fallback meta text. Override any of it per page with `title:` / `description:`
// in that page's markdown frontmatter.
export const homeMeta = () => ({
  title: fitTitle('Packers and Movers in South India'),
  description: clip(
    `Packers and movers across Andhra Pradesh, Telangana, Tamil Nadu, Karnataka and Kerala, with pages for ${cities.length} cities. Call ${SITE.phoneDisplay} or WhatsApp for a free quote.`,
    158
  ),
});

export const stateMeta = (s) => ({
  title: fitTitle(`Packers and Movers in ${s.name}`),
  description: clip(
    `PackersHub packers and movers in ${s.name}. Browse all ${cities.filter((c) => c.state === s.slug).length} city pages, then call ${SITE.phoneDisplay} or WhatsApp for a free quote.`,
    158
  ),
});

/** Title of a city landing page: "Packers and Movers {City} - From Rs {1 BHK price} | PackersHub".
 *  {City} is written as in src/data/city-aliases.js (for example "Mysore (Mysuru)"). The price is the city's own 1 BHK Basic rate from
 *  rate-facts.json (the same figure as its price table). fitTitle drops " | PackersHub" when the title would pass 60 characters.
 *  Nellore keeps the older "Price List" title on purpose (best-performing page in Search Console, Nov 2026).
 *  Any city can still override this with `title:` in its markdown. */
export const cityTitle = (c) => {
  const price = rateFacts[c.slug]?.near?.['1 BHK']?.basic;
  if (!price || c.slug === 'nellore') return `Packers and Movers ${c.name} | Price List — ${SITE.name}`;
  return fitTitle(`Packers and Movers ${cityDisplay(c)} – From ₹${price.toLocaleString('en-IN')}`);
};

export const cityMeta = (c) => ({
  title: cityTitle(c),
  description: clip(
    `PackersHub packers and movers in ${c.name}, ${c.stateName}. Call ${SITE.phoneDisplay} or send your move details on WhatsApp for a free quote.`,
    158
  ),
});

/** Title for an area page, 60 characters or fewer, never clipped mid-name: tries shorter wordings before cutting. */
export function areaTitle(area, city) {
  const tries = [
    `Packers and Movers in ${area.name}, ${city.name} | ${SITE.name}`,
    `Packers and Movers in ${area.name}, ${city.name}`,
    `Packers Movers ${area.name}, ${city.name} | ${SITE.name}`,
    `${area.name}, ${city.name} Packers and Movers`,
    `${area.name}, ${city.name} Movers | ${SITE.name}`,
    `${area.name}, ${city.name} Movers`,
  ];
  return tries.find((t) => t.length <= 60) ?? clip(`${area.name}, ${city.name}`, 60);
}

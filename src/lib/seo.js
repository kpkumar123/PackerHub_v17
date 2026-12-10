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

/** Title of a city landing page: "Packers and Movers in {CityName} | 1 BHK from {StartPrice}". */
export const cityTitle = (c) => {
  const price = rateFacts[c.slug]?.near?.['1 BHK']?.basic;
  if (!price) return fitTitle(`Packers and Movers in ${c.name}`);
  return `Packers and Movers in ${c.name} | 1 BHK from ₹${price.toLocaleString('en-IN')}`;
};

export const cityMeta = (c) => {
  const price = rateFacts[c.slug]?.near?.['1 BHK']?.basic;
  const startPrice = price ? `₹${price.toLocaleString('en-IN')}` : '₹6,000';
  const full = `Best Packers & Movers in ${c.name}, ${c.stateName}. 1 BHK local shifting starts ${startPrice} + GST. Free survey, written quote & live tracking. Call +91 77310 74075`;
  const description =
    full.length <= 156
      ? full
      : `Best Packers & Movers in ${c.name}, ${c.stateName}. 1 BHK shifting starts ${startPrice} + GST. Free survey, written quote & live tracking. Call +91 77310 74075`;
  return {
    title: cityTitle(c),
    description: clip(description, 156),
  };
};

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

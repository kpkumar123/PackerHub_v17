// Hyper-local area data: the areas of each city (15 for most cities, 30 for Hyderabad, Chennai and Nellore, 40 for Bengaluru) from local-areas.json, with the URL of each area page.
import raw from './local-areas.json';
import { cities } from './cities.js';

export const areaPath = (city, area) => `/${city.state}/${city.slug}/${area.slug}/`;

/** All areas of one city: [{ name, slug }] */
export const areasOf = (city) => raw[city.slug] ?? [];

/** Flat list for getStaticPaths: [{ city, area, siblings }] (1,570 entries) */
export const allAreas = cities.flatMap((city) => {
  const list = areasOf(city);
  return list.map((area) => ({ city, area, siblings: list.filter((a) => a.slug !== area.slug) }));
});

export const areaKey = (city, area) => `${city.slug}--${area.slug}`;

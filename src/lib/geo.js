import { SITE } from '../config/site.js';
import { cities } from '../data/cities.js';

const R = 6371;
const rad = (d) => (d * Math.PI) / 180;

/** Straight-line distance in km (haversine). */
export function km(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const fromHq = (city) => Math.round(km(SITE.hq, city));

/** Nearest cities across all states, closest first. */
export function nearest(city, n = 6) {
  return cities
    .filter((c) => c.slug !== city.slug || c.state !== city.state)
    .map((c) => ({ city: c, km: Math.round(km(city, c)) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}

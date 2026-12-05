// Smart lead routing: pick the best verified movers for a lead.
// Score: city match 25, area match 30, state match 8, GST verified 40, valid IBA approval 20, then partner.priority.
// A mover with no city, area or state match is never offered the lead. With no partners every lead stays with PackersHub.
import { cities } from '../../data/cities.js';
import { partners } from '../../data/partners.js';

const today = () => new Date().toISOString().slice(0, 10);
const norm = (s) => String(s || '').toLowerCase();

/** Find the city a free-text place belongs to ("Madhurawada, Visakhapatnam" -> visakhapatnam). Longest city name wins. */
export function cityOf(text) {
  const t = norm(text);
  return [...cities].sort((a, b) => b.name.length - a.name.length).find((c) => t.includes(norm(c.name))) || null;
}

export function scorePartner(p, city, areaSlug) {
  if (p.active === false) return -1;
  let s = 0;
  let matched = false;
  if (city && (p.cities || []).includes(city.slug)) { s += 25; matched = true; }
  if (city && areaSlug && (p.areas || []).includes(`${city.slug}/${areaSlug}`)) { s += 30; matched = true; }
  if (city && (p.states || []).includes(city.state)) { s += 8; matched = true; }
  if (!matched) return -1;
  if (p.gstVerified) s += 40;
  if (p.ibaMemberNo && (!p.ibaValidTill || p.ibaValidTill >= today())) s += 20;
  return s + (p.priority || 0) / 100;
}

/** Top `limit` partners for a lead, best first. */
export function routeLead(lead, limit = 3, list = partners) {
  const city = cityOf(lead.from);
  return list
    .map((p) => ({ p, s: scorePartner(p, city, lead.area) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || (b.p.since ? -b.p.since : 0) - (a.p.since ? -a.p.since : 0) || a.p.name.localeCompare(b.p.name))
    .slice(0, limit)
    .map((x) => x.p);
}

// "Near our service locations": the towns around each city, one page per town.
//   Source of truth: src/data/nearby-towns.json  { "<city slug>": [ { name, slug }, ... ] }  (15 per city, names supplied by the owner).
//   URL:  /{state}/{city}/near/{town}/     e.g. /andhra-pradesh/visakhapatnam/near/anakapalle/
//   The /near/ segment keeps these pages apart from the city's own area pages (/{state}/{city}/{area}/), so a town that is also an
//   area name (for example Gajuwaka) can never clash with an existing URL.
//   Pincodes: src/data/near-pincodes.json  { "<city slug>--<town slug>": "6-digit PIN" }  (supplied by the owner, one per town; shown on the town's page, in its schema and in the chat context).
// Cities that have no entry yet simply have no near pages and no "Near Our Service Locations" footer block.
import raw from './nearby-towns.json';
import pins from './near-pincodes.json';
import { cities } from './cities.js';

export const nearPath = (city, town) => `/${city.state}/${city.slug}/near/${town.slug}/`;
export const nearKey = (city, town) => `${city.slug}--${town.slug}`;

/** The near towns of one city: [{ name, slug }] (empty until the city's list is added). */
export const nearTownsOf = (city) => raw[city.slug] ?? [];

/** Flat list for getStaticPaths: [{ city, town, others }] where `others` are the city's other near towns. */
export const allNearPages = cities.flatMap((city) => {
  const list = nearTownsOf(city);
  return list.map((town) => ({ city, town, others: list.filter((t) => t.slug !== town.slug) }));
});

/** The owner-supplied PIN code of one near town, or '' when none is on file. */
export const nearPin = (city, town) => pins[nearKey(city, town)] ?? '';

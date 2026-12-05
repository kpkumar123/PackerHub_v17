// One place that decides whether an area or near-town page is indexable (and so listed in the sitemaps).
// Pages, sitemap endpoints and the audit all call these, so they can never disagree.
import { SITE } from '../config/site.js';

export const inRollout = (city) => {
  const only = SITE.features.localRolloutCities ?? [];
  return !only.length || only.includes(city.slug);
};
/** hasOwnCopy: a hand-written file exists in src/copy/areas/ for this area. */
export const areaIndexable = (city, hasOwnCopy = false) => hasOwnCopy || (SITE.features.areaPagesIndexable && inRollout(city));
/** "Near our service locations" town pages follow the same staged rollout as the area pages. */
export const nearIndexable = (city) => SITE.features.nearPagesIndexable && inRollout(city);

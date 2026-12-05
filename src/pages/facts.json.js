import { SITE } from '../config/site.js';
import { states } from '../data/states.js';
import { cities } from '../data/cities.js';
import { services } from '../data/services.js';
import { trust } from '../data/trust.js';
import { abs } from '../lib/paths.js';
import { companyBadges } from '../lib/trust.js';
import { priceRange } from '../lib/pricing.js';
import { routes, routesHubPath } from '../lib/routes.js';
import { servicePages } from '../data/service-pages.js';
import { allAreas } from '../data/areas.js';
import { allNearPages } from '../data/nearby.js';

// Machine-readable company facts for AI assistants and crawlers (answer engines, LLM agents). Generated from site data only.
export function GET() {
  const a = SITE.address;
  const r = priceRange(cities);
  const body = {
    name: SITE.name,
    description: SITE.entity,
    url: `${SITE.url}/`,
    updated: SITE.contentUpdated,
    contact: { phone: SITE.phone, whatsapp: `https://wa.me/${SITE.whatsapp}`, email: SITE.email, hours: 'Every day, all day' },
    address: { street: a.street, locality: a.locality, region: a.region, postalCode: a.postalCode, country: 'India' },
    coordinates: { latitude: SITE.hq.lat, longitude: SITE.hq.lng },
    services: services.map((s) => s.name),
    coverage: {
      states: states.map((s) => ({ name: s.name, url: abs(`/${s.slug}/`), cities: cities.filter((c) => c.state === s.slug).length })),
      cityCount: cities.length,
      areaPagePattern: `${SITE.url}/{state}/{city}/{area}/`,
      areaPageCount: allAreas.length,
      nearPagePattern: `${SITE.url}/{state}/{city}/near/{town}/`,
      nearPageCount: allNearPages.length,
      totalPages: 1 + states.length + cities.length + routes.length + servicePages.length + allAreas.length + allNearPages.length,
    },
    pricing: {
      currency: 'INR',
      basis: 'Each city page publishes its own rate table. GST is extra. A free survey comes first and the written quote after it is final.',
      oneBhkUpTo30kmBasicFrom: r ? r.min : null,
      oneBhkUpTo30kmBasicTo: r ? r.max : null,
    },
    routes: {
      count: routes.length,
      hub: abs(routesHubPath),
      pages: routes.map((r) => ({ from: r.origin, to: r.destination, distanceKm: r.distanceKm, transit: r.transitTime, url: abs(r.path) })),
    },
    tools: {
      costEstimator: abs('/moving-cost-estimator/'),
      aiVideoSurvey: abs('/ai-video-survey/'),
      tracking: abs('/track-your-move/'),
      trust: abs('/trust/'),
    },
    verification: {
      published: companyBadges().map((b) => ({ label: b.label, detail: b.detail })),
      moverChecks: trust.checks,
    },
    references: { llms: abs('/llms.txt'), llmsFull: abs('/llms-full.txt'), sitemap: abs('/sitemap.xml'), sitemaps: ['core', 'areas', 'near', 'blog', 'images'].map((g) => abs(`/sitemap-${g}.xml`)) },
  };
  return new Response(JSON.stringify(body, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

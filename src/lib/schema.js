import { SITE, mapHref } from '../config/site.js';
import { abs } from './paths.js';
import { reviews } from '../data/reviews.js';
import { services } from '../data/services.js';
import { cityPrice } from './pricing.js';
import { isoDate } from './dates.js';
import { trust } from '../data/trust.js';
import { cityAlias } from '../data/city-aliases.js';

const BIZ = `${SITE.url}/#business`;
const SITE_ID = `${SITE.url}/#website`;
const IMG = `${SITE.url}/#primaryimage`;

const postal = {
  '@type': 'PostalAddress',
  streetAddress: SITE.address.street,
  addressLocality: SITE.address.locality,
  addressRegion: SITE.address.region,
  postalCode: SITE.address.postalCode,
  addressCountry: SITE.address.country,
};

export function business() {
  const node = {
    '@type': ['MovingCompany', 'LocalBusiness'],
    '@id': BIZ,
    name: SITE.name,
    alternateName: 'Packers Hub',
    description: SITE.entity,
    url: `${SITE.url}/`,
    image: { '@id': IMG },
    logo: { '@type': 'ImageObject', url: `${SITE.url}/icon-512.png`, width: 512, height: 512 },
    telephone: SITE.phone,
    email: SITE.email,
    address: postal,
    geo: { '@type': 'GeoCoordinates', latitude: SITE.hq.lat, longitude: SITE.hq.lng },
    areaServed: ['Andhra Pradesh', 'Telangana', 'Tamil Nadu', 'Karnataka', 'Kerala'].map((name) => ({
      '@type': 'State',
      name,
      containedInPlace: { '@type': 'Country', name: 'India' },
    })),
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: SITE.hours.days,
      opens: SITE.hours.opens,
      closes: SITE.hours.closes,
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: SITE.phone,
        contactType: 'customer service',
        areaServed: 'IN',
        availableLanguage: ['English', 'Telugu', 'Tamil', 'Kannada', 'Malayalam', 'Hindi'],
      },
    ],
    hasMap: mapHref(),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: `${SITE.name} services`,
      itemListElement: services.map((sv) => ({
        '@type': 'Offer',
        itemOffered: { '@type': 'Service', name: sv.name },
      })),
    },
    ...(trust.gstin ? { taxID: trust.gstin } : {}),
    ...(trust.legalName ? { legalName: trust.legalName } : {}),
    sameAs: SITE.sameAs,
    knowsAbout: ['Household shifting', 'Office relocation', 'Packing and unpacking', 'Vehicle transport', 'Warehouse storage'],
  };
  // Rating data is emitted only from real reviews, never hard-coded.
  if (reviews.length >= 5) {
    const avg = reviews.reduce((t, r) => t + r.rating, 0) / reviews.length;
    node.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: avg.toFixed(1),
      reviewCount: reviews.length,
      bestRating: 5,
      worstRating: 1,
    };
    node.review = reviews.slice(0, 10).map((r) => ({
      '@type': 'Review',
      author: { '@type': 'Person', name: r.name },
      datePublished: r.date,
      reviewBody: r.text,
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
    }));
  }
  return node;
}

export const website = () => ({
  '@type': 'WebSite',
  '@id': SITE_ID,
  url: `${SITE.url}/`,
  name: SITE.name,
  description: SITE.entity,
  inLanguage: SITE.locale,
  publisher: { '@id': BIZ },
  about: { '@id': BIZ },
  // Tells assistants and booking agents where a quote is requested (blueprint module 45). The form is a plain HTML form on /contact/.
  potentialAction: {
    '@type': 'QuoteAction',
    name: `Get a free packers and movers quote from ${SITE.name}`,
    target: { '@type': 'EntryPoint', urlTemplate: `${SITE.url}/contact/#quote`, actionPlatform: ['http://schema.org/DesktopWebPlatform', 'http://schema.org/MobileWebPlatform'] },
    provider: { '@id': BIZ },
  },
});

// The one social/Open Graph image, defined once so every page can point at it with an @id.
export const primaryImage = () => ({
  '@type': 'ImageObject',
  '@id': IMG,
  url: `${SITE.url}${SITE.ogImage}`,
  contentUrl: `${SITE.url}${SITE.ogImage}`,
  width: 1200,
  height: 630,
  caption: `${SITE.name} packers and movers`,
});

export function breadcrumbs(items) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${abs(items[items.length - 1].path)}#breadcrumb`,
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: abs(it.path),
    })),
  };
}

export function webpage({ path, title, description, type = 'WebPage', about, crumbs, modified, mainEntity, image }) {
  const url = abs(path);
  return {
    '@type': type,
    '@id': `${url}#webpage`,
    url,
    name: title,
    description,
    inLanguage: SITE.locale,
    isPartOf: { '@id': SITE_ID },
    about: about ? { '@id': about } : { '@id': BIZ },
    // A page with its own photo (a city banner) points at that photo; every other page keeps the shared brand image.
    primaryImageOfPage: { '@id': image ? `${url}#primaryimage` : IMG },
    dateModified: isoDate(modified),
    ...(mainEntity ? { mainEntity: { '@id': mainEntity } } : {}),
    ...(crumbs ? { breadcrumb: { '@id': `${url}#breadcrumb` } } : {}),
    // .qa is the answer-first paragraph at the top of the page; h1 is the page name.
    speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1', '.qa'] },
  };
}

/** The city banner as an ImageObject, referenced by webpage({ image: true }). src is a site path such as /uploads/x.webp. */
export function pageImage(path, { src, alt, width = 1536, height = 1024 }) {
  const url = abs(path);
  return {
    '@type': 'ImageObject',
    '@id': `${url}#primaryimage`,
    url: src.startsWith('http') ? src : `${SITE.url}${src}`,
    contentUrl: src.startsWith('http') ? src : `${SITE.url}${src}`,
    width,
    height,
    caption: alt,
    inLanguage: SITE.locale,
  };
}

// Starting prices come from the city's own price table (see lib/pricing.js), so the schema matches the visible page.
function offers(city) {
  const p = cityPrice(city);
  if (!p) return null;
  return [
    ['Basic plan', p.basic],
    ['Fully Packing plan', p.full],
    ['Premium plan', p.premium],
  ].map(([name, min]) => ({
    '@type': 'Offer',
    name: `${name}: 1 BHK move up to 30 km in ${city.name}`,
    priceCurrency: 'INR',
    priceSpecification: { '@type': 'PriceSpecification', minPrice: min, priceCurrency: 'INR', valueAddedTaxIncluded: false },
  }));
}

export function cityService(city) {
  const url = abs(`/${city.state}/${city.slug}/`);
  return {
    '@type': 'Service',
    '@id': `${url}#service`,
    name: `Packers and movers in ${city.name}`,
    ...(cityAlias[city.slug] ? { alternateName: `Packers and movers in ${cityAlias[city.slug]}` } : {}),
    description: `Packing, loading, transport and unloading for house, office, bike and car moves in ${city.name}, ${city.stateName}, by ${SITE.name}.`,
    url,
    serviceType: 'Packing and moving',
    provider: { '@id': BIZ },
    ...(offers(city) ? { offers: offers(city) } : {}),
    areaServed: {
      '@type': 'City',
      name: city.name,
      ...(cityAlias[city.slug] ? { alternateName: cityAlias[city.slug] } : {}),
      geo: { '@type': 'GeoCoordinates', latitude: city.lat, longitude: city.lng },
      containedInPlace: { '@type': 'State', name: city.stateName },
    },
    availableChannel: {
      '@type': 'ServiceChannel',
      servicePhone: { '@type': 'ContactPoint', telephone: SITE.phone, contactType: 'customer service' },
      serviceUrl: url,
    },
  };
}

/** Service node for one neighbourhood page. Offers are the city's own price table, which the page shows. */
export function areaService(city, area, path, pincode = '') {
  const url = abs(path);
  return {
    '@type': 'Service',
    '@id': `${url}#service`,
    name: `Packers and movers in ${area.name}, ${city.name}`,
    description: `Packing, loading, transport and unloading for house, office, bike and car moves from ${area.name} in ${city.name}, ${city.stateName}, by ${SITE.name}.`,
    url,
    serviceType: 'Packing and moving',
    provider: { '@id': BIZ },
    ...(offers(city) ? { offers: offers(city) } : {}),
    areaServed: {
      '@type': 'Place',
      name: `${area.name}, ${city.name}`,
      // Only a verified pincode (src/data/area-facts.json) is ever published.
      ...(pincode ? { address: { '@type': 'PostalAddress', postalCode: pincode, addressLocality: city.name, addressRegion: city.stateName, addressCountry: 'IN' } } : {}),
      containedInPlace: { '@type': 'City', name: city.name, containedInPlace: { '@type': 'State', name: city.stateName } },
    },
  };
}

/** Service node for one city-to-city route page. Offers are the origin city's own rate card for a 1 BHK, which the page's price table shows. */
export function routeService(route, plans) {
  const url = abs(`/${route.slug}/`);
  const place = (c) => ({ '@type': 'City', name: c.name, containedInPlace: { '@type': 'State', name: c.stateName } });
  return {
    '@type': 'Service',
    '@id': `${url}#service`,
    name: `Packers and movers from ${route.origin} to ${route.destination}`,
    description: `Packing, loading, transport and unloading for house, car and bike moves from ${route.origin} to ${route.destination} (${route.distanceKm} km) by ${SITE.name}.`,
    url,
    serviceType: 'Packing and moving',
    provider: { '@id': BIZ },
    areaServed: [place(route.from), place(route.to)],
    ...(plans
      ? {
          offers: [
            ['Basic plan', plans.basic],
            ['Fully Packing plan', plans.full],
            ['Premium plan', plans.premium],
          ].map(([name, min]) => ({
            '@type': 'Offer',
            name: `${name}: 1 BHK move from ${route.origin} to ${route.destination}`,
            priceCurrency: 'INR',
            priceSpecification: { '@type': 'PriceSpecification', minPrice: min, priceCurrency: 'INR', valueAddedTaxIncluded: false },
          })),
        }
      : {}),
    availableChannel: {
      '@type': 'ServiceChannel',
      servicePhone: { '@type': 'ContactPoint', telephone: SITE.phone, contactType: 'customer service' },
      serviceUrl: url,
    },
  };
}

/** A free browser tool (estimator, tracker). */
export const webApplication = ({ path, name, description }) => ({
  '@type': 'WebApplication',
  '@id': `${abs(path)}#app`,
  name,
  description,
  url: abs(path),
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true,
  provider: { '@id': BIZ },
  inLanguage: SITE.locale,
});

export function stateService(state) {
  const url = abs(`/${state.slug}/`);
  return {
    '@type': 'Service',
    '@id': `${url}#service`,
    name: `Packers and movers in ${state.name}`,
    description: `Packing, loading, transport and unloading for house, office, bike and car moves in ${state.name}, by ${SITE.name}.`,
    url,
    serviceType: 'Packing and moving',
    provider: { '@id': BIZ },
    areaServed: { '@type': 'State', name: state.name, containedInPlace: { '@type': 'Country', name: 'India' } },
  };
}

export const itemList = (id, name, entries) => ({
  '@type': 'ItemList',
  '@id': id,
  name,
  numberOfItems: entries.length,
  itemListElement: entries.map((e, i) => ({ '@type': 'ListItem', position: i + 1, name: e.name, url: abs(e.path) })),
});

export const faqPage = (path, faqs) =>
  faqs.length
    ? {
        '@type': 'FAQPage',
        '@id': `${abs(path)}#faq`,
        mainEntity: faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      }
    : null;

export const article = ({ path, title, description, date, updated, section, keywords, words, about }) => ({
  '@type': 'BlogPosting',
  '@id': `${abs(path)}#article`,
  headline: title,
  description,
  datePublished: date,
  dateModified: updated || date,
  mainEntityOfPage: { '@id': `${abs(path)}#webpage` },
  author: { '@id': BIZ },
  publisher: { '@id': BIZ },
  image: { '@id': IMG },
  inLanguage: SITE.locale,
  ...(section ? { articleSection: section } : {}),
  ...(keywords?.length ? { keywords: keywords.join(', ') } : {}),
  ...(words ? { wordCount: words } : {}),
  ...(about ? { about: { '@type': 'City', name: about } } : {}),
});

/** Wrap nodes into one @graph; always includes the business and website entities. */
export function graph(...nodes) {
  return {
    '@context': 'https://schema.org',
    '@graph': [business(), website(), primaryImage(), ...nodes.flat().filter(Boolean)],
  };
}

/** Service node for one near-town page (/{state}/{city}/near/{town}/). */
export function nearService(city, town, path, pincode = '') {
  const url = abs(path);
  return {
    '@type': 'Service',
    '@id': `${url}#service`,
    name: `Packers and Movers in ${town.name}, near ${city.name}`,
    description: `Packers and movers for ${town.name}, a town near ${city.name}, ${city.stateName}, by ${SITE.name}: free survey first, written quote after it, GST extra.`,
    url,
    serviceType: 'Household goods moving',
    provider: { '@id': BIZ },
    areaServed: {
      '@type': 'Place',
      name: `${town.name}, near ${city.name}`,
      // The owner-supplied PIN (src/data/near-pincodes.json). No region: a town can lie across a state border from its city.
      ...(pincode ? { address: { '@type': 'PostalAddress', postalCode: pincode, addressLocality: town.name, addressCountry: 'IN' } } : {}),
      containedInPlace: { '@type': 'City', name: city.name, containedInPlace: { '@type': 'State', name: city.stateName } },
    },
  };
}

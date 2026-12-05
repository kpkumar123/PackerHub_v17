// Single source of truth for business facts. Edit here, every page updates.
export const SITE = {
  name: 'PackersHub',
  url: 'https://www.packershub.in',
  locale: 'en-IN',
  phone: '+917731074075',
  phoneDisplay: '+91 77310 74075',
  whatsapp: '917731074075',
  email: 'info@packershub.com',
  address: {
    street: 'BV Nagar',
    locality: 'Nellore',
    region: 'Andhra Pradesh',
    postalCode: '524004',
    country: 'IN',
  },
  hq: { lat: 14.4426, lng: 79.9865 },
  hours: { schema: 'Mo-Su 00:00-23:59', days: ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'], opens: '00:00', closes: '23:59' },
  // Add real profile URLs here (Google Business Profile, Facebook, Instagram, YouTube, JustDial...).
  // They go into schema "sameAs" automatically.
  sameAs: ['https://wa.me/917731074075'],
  ogImage: '/og-image.png',
  // Hero photos (files in public/uploads/). `home` shows on the home page, `state` on the 5 state pages.
  // A page can override its photo with `image:` / `imageAlt:` in its markdown front matter (src/copy/home.md, src/copy/states/*.md).
  heroImages: {
    home: { src: '/uploads/packershub-home-hero.webp', alt: 'PackersHub packers and movers truck with branded PackersHub boxes and a team member in a PackersHub uniform', width: 1440, height: 846 },
    state: { src: '/uploads/packershub-state-hero.webp', alt: 'PackersHub team member showing a loaded PackersHub moving truck with packed and wrapped household items', width: 1440, height: 810 },
  },
  // One sentence that defines the business. It is reused word for word in the footer, the About page, llms.txt and
  // the schema description, so search engines and AI assistants see the same entity definition everywhere.
  entity:
    'PackersHub is a packers and movers company based in BV Nagar, Nellore, Andhra Pradesh, serving 100 cities across Andhra Pradesh, Telangana, Tamil Nadu, Karnataka and Kerala.',
  // Date of the last real content review. Used for sitemap <lastmod>, the visible "Last updated" line and schema
  // dateModified. Change it only when page content actually changes (a page can override it with `updated:` in its markdown).
  contentUpdated: '2026-11-29',
  // Google Maps link for the office (opens maps; used as schema hasMap and the "Get directions" link).
  mapQuery: 'PackersHub, BV Nagar, Nellore, Andhra Pradesh 524004',
  palette: { navy: '#003366', red: '#EA1F23', blue: '#0065C1', cloud: '#F0F3FC', sky: '#C6E2FF' },
  // Online payments (Razorpay). One edit here changes the pay page, the staff desk and the API.
  //   advancePct   share of the confirmed quote collected to lock the booking (the customer can also pay in full)
  //   minAdvance   smallest advance in rupees (a 20% advance on a tiny quote would otherwise be too small to matter)
  //   maxTotal     largest quote the desk will accept (UPI caps single payments at about 1 lakh; cards and net banking take more)
  //   expiryDays   how long a pay link accepts a NEW payment after the desk creates it
  pay: { advancePct: 20, minAdvance: 500, maxTotal: 500000, expiryDays: 7 },
  // The five cities that get sitewide links (footer and home) and the priority for ranking work. Slugs from src/data/cities.js.
  featuredCities: ['bengaluru', 'hyderabad', 'chennai', 'kochi', 'visakhapatnam'],
  features: {
    // Set to true ONLY after the Twilio number points at /api/voice/incoming and the agent has answered a test call
    // (docs/VOICE-AGENT-SETUP.md). It adds one line about the phone assistant to llms-full.txt; nothing else on the site changes.
    voiceAgent: false,
    // the area pages (/{state}/{city}/{area}/) and the "near our service locations" town pages (/{state}/{city}/near/{town}/)
    // are indexable and listed in sitemap-areas.xml / sitemap-near.xml. Set a flag to false to put that group back to noindex,
    // which also removes it from the sitemap. An area page with its own copy file in src/copy/areas/ is always indexable.
    areaPagesIndexable: true,
    nearPagesIndexable: true,
    // Staged rollout: list city slugs here (for example ['nellore', 'tirupati']) and only those cities' area and near-town
    // pages are indexable and in the sitemaps; the rest stay noindex until you add them. Empty = every city.
    // wave 1 (nellore, tirupati) plus the five priority cities. Only these cities' near-town pages (and area pages without their own copy file) are indexable and in the sitemaps;
    // every other city's area and near-town pages stay noindex. Add cities here in waves (see docs/ROLLOUT-PLAN.md).
    // v17.54: wave 1 only. Add more city slugs here as each wave gets indexed (docs/ROLLOUT-PLAN.md). Empty list = every city.
    localRolloutCities: ['nellore', 'tirupati', 'bengaluru', 'hyderabad', 'chennai', 'kochi', 'visakhapatnam'],
    // The page-aware AI move assistant card on city, area and near-town pages (the chat itself is /api/chat).
    localAgent: true,
  },
};

export const mapHref = () =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SITE.mapQuery)}`;
export const mapEmbed = () =>
  `https://www.google.com/maps?q=${encodeURIComponent(SITE.mapQuery)}&output=embed`;

export const telHref = () => `tel:${SITE.phone}`;
export const waHref = (text = '') =>
  `https://wa.me/${SITE.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

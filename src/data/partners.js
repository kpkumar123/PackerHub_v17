// Verified movers that receive leads from the smart lead routing (functions/api/lead.js) and appear on /trust/.
// Empty on purpose: add a real partner only after PackersHub has checked them. While the list is empty every lead goes
// to PackersHub's own team and no partner is shown anywhere.
//
// {
//   slug: 'sample-movers-nellore',        // lowercase letters, digits and hyphens
//   name: 'Sample Movers',
//   phone: '9XXXXXXXXX',                  // 10-digit mobile, shown only to the customer after routing
//   whatsapp: '919XXXXXXXXX',             // where the lead is sent (country code, no +)
//   cities: ['nellore', 'tirupati'],      // city slugs from src/data/cities.js
//   areas: ['nellore/stonehousepeta'],    // optional: 'city-slug/area-slug' for a tighter match
//   states: ['andhra-pradesh'],           // optional: weaker match, used when no city matches
//   address: 'Street, Nellore, Andhra Pradesh 524004',
//   gstin: '', gstVerified: false,
//   ibaMemberNo: '', ibaValidTill: '',
//   since: 2012,
//   priority: 0,                          // higher is offered leads first when two movers score the same
//   active: true,
// }
export const partners = [];

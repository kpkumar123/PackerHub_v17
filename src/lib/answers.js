// Answer-first copy that is generated from site data (cities, states, prices, contact details).
// Nothing here is typed by hand twice, so it stays true when the data changes. No invented numbers.
import { SITE } from '../config/site.js';
import { states } from '../data/states.js';
import { cities } from '../data/cities.js';
import { services } from '../data/services.js';
import { fromHq } from './geo.js';
import { priceRange, inr } from './pricing.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const names = (list) => list.map((c) => c.name);
const join = (arr) => (arr.length < 3 ? arr.join(' and ') : `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`);
export const citiesOf = (state) => cities.filter((c) => c.state === state.slug);

const rangeText = (r, dep = true) =>
  r.min === r.max ? `starts at ${inr(r.min)}` : `starts between ${inr(r.min)} and ${inr(r.max)}${dep ? ', depending on the city' : ''}`;

/** The answer shown first on the home page. */
export function homeAnswer() {
  const r = priceRange(cities);
  const price = r ? ` A 1 BHK move up to 30 km on the Basic plan ${rangeText(r)}, GST extra.` : '';
  return `PackersHub quotes house, office, bike and car moves with a free survey first.${price} The written quote follows the survey.`;
}

/** The answer shown first on a state page. */
export function stateAnswer(state) {
  const list = citiesOf(state);
  const r = priceRange(list);
  const price = r ? ` A 1 BHK move up to 30 km on the Basic plan ${rangeText(r)}, GST extra.` : '';
  return `PackersHub provides packers and movers in ${list.length} cities of ${state.name}, including ${join(names(list).slice(0, 5))}.${price} Call or WhatsApp ${SITE.phoneDisplay} for a free survey and a written quote.`;
}

const how =
  `Call or WhatsApp ${SITE.phoneDisplay}, or fill in the enquiry form on any page. PackersHub arranges a free survey, and the written quote follows the survey.`;

export function homeFaq() {
  const r = priceRange(cities);
  const faq = [
    {
      q: 'Which areas does PackersHub serve?',
      a: `PackersHub serves ${cities.length} cities across ${states.length} states: ${states
        .map((s) => `${s.name} (${citiesOf(s).length})`)
        .join(', ')}. The office is in ${SITE.address.street}, ${SITE.address.locality}, ${SITE.address.region}.`,
    },
    {
      q: 'How do I get a packers and movers quote from PackersHub?',
      a: how,
    },
    {
      q: 'What services does PackersHub offer?',
      a: `${cap(join(services.map((s) => s.name.toLowerCase())))}. Every city page lists what is included for that city.`,
    },
    {
      q: 'What is the difference between the Basic, Fully Packing and Premium plans?',
      a: 'Basic covers wrapping, standard cartons, loading, transport and unloading. Fully Packing adds individual bubble wrap and labelling, and costs about 35% more than Basic. Premium adds custom crating and unpacking, and costs about 65% more than Basic. Each city page lists the exact inclusions and rupee prices.',
    },
  ];
  if (r) {
    faq.splice(2, 0, {
      q: 'How much does a 1 BHK house shift cost with PackersHub?',
      a: `A 1 BHK move up to 30 km on the Basic plan ${rangeText(r)}. GST is extra, and the written quote after the free survey is the final figure. Open the page for your city to see its full price list.`,
    });
  }
  faq.push(
    {
      q: 'Does PackersHub move bikes and cars?',
      a: 'Yes. Bike and car transport is one of the five services, quoted per vehicle. It can be booked together with a household move or on its own.',
    },
    {
      q: 'When can I contact PackersHub?',
      a: `The phone and WhatsApp line ${SITE.phoneDisplay} is listed as open every day, all day.`,
    }
  );
  return faq;
}

export function stateFaq(state) {
  const list = citiesOf(state);
  const r = priceRange(list);
  const byDistance = list.map((c) => ({ c, d: fromHq(c) })).sort((a, b) => a.d - b.d);
  const faq = [
    {
      q: `Which cities in ${state.name} does PackersHub cover?`,
      a: `PackersHub has a page for each of ${list.length} cities in ${state.name}: ${join(names(list))}.`,
    },
  ];
  if (r) {
    faq.push({
      q: `How much does a 1 BHK move cost in ${state.name}?`,
      a: `A 1 BHK move up to 30 km on the Basic plan ${rangeText(r, false)} across the ${r.count} cities in ${state.name}. GST is extra and the written quote after the free survey is final. The table on this page links to each city's full price list.`,
    });
  }
  faq.push(
    {
      q: `Which ${state.name} city is closest to the PackersHub office in ${SITE.address.locality}?`,
      a: `By straight-line distance from ${SITE.address.locality}, the closest are ${join(
        byDistance.slice(0, 3).map(({ c, d }) => (d === 0 ? `${c.name} (the head office city)` : `${c.name} (${d} km)`))
      )}. Road distance is longer, and the written quote uses the actual route.`,
    },
    { q: `How do I book packers and movers in ${state.name}?`, a: how }
  );
  return faq;
}

/** "How a move works" steps. Only steps the site already promises: survey, written quote, packing and moving, delivery. */
export const steps = [
  { h: 'Call or message', t: `Call or WhatsApp ${SITE.phoneDisplay}, or use the enquiry form.` },
  { h: 'Free survey', t: 'PackersHub looks at the goods and the access to both homes.' },
  { h: 'Written quote', t: 'The quote follows the survey. GST is charged extra.' },
  { h: 'Pack, load and move', t: 'Packing, loading, transport and unloading are done as per the chosen plan.' },
];

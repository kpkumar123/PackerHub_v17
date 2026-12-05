// Other names people search for the same city. Used for city page titles and H1s, footer link text, the "also written" line on area and
// near-town pages, and schema alternateName. One place to edit: change a name here and every page follows.
// Rule: the spelling people type MORE (Search Console, Nov 2026) comes first and the other one goes in brackets:
//   Bangalore (Bengaluru) 593 vs 4 impressions, Kochi (Cochin) 390 vs 55, Mysore (Mysuru) 390 vs 0.
// The Karnataka cities renamed in 2014 have almost no search data yet, so they keep the official name first with the old name in brackets.
export const cityAlias = {
  bengaluru: 'Bangalore',
  kochi: 'Cochin',
  visakhapatnam: 'Vizag',
  mysuru: 'Mysore',
  hubballi: 'Hubli',
  mangaluru: 'Mangalore',
  belagavi: 'Belgaum',
  kalaburagi: 'Gulbarga',
  ballari: 'Bellary',
  vijayapura: 'Bijapur',
  shivamogga: 'Shimoga',
  tumakuru: 'Tumkur',
  hosapete: 'Hospet',
};

// How a city is written in titles and H1s: first name outside the brackets, the other spelling inside.
const DISPLAY = {
  bengaluru: 'Bangalore (Bengaluru)',
  kochi: 'Kochi (Cochin)',
  visakhapatnam: 'Visakhapatnam (Vizag)',
  mysuru: 'Mysore (Mysuru)',
  hubballi: 'Hubballi (Hubli)',
  mangaluru: 'Mangaluru (Mangalore)',
  belagavi: 'Belagavi (Belgaum)',
  kalaburagi: 'Kalaburagi (Gulbarga)',
  ballari: 'Ballari (Bellary)',
  vijayapura: 'Vijayapura (Bijapur)',
  shivamogga: 'Shivamogga (Shimoga)',
  tumakuru: 'Tumakuru (Tumkur)',
  hosapete: 'Hosapete (Hospet)',
};
export const cityDisplay = (c) => DISPLAY[c.slug] ?? c.name;

// Name used in sitewide link text (the spelling most people type).
export const cityLinkName = (c) => ({ bengaluru: 'Bangalore', visakhapatnam: 'Vizag' }[c.slug] ?? c.name);

// Reads the price tables of one city markdown file into a rate card.
// Used at build time (src/lib/rates.js) and by scripts/check-data.mjs, so both always agree.
//
// Card shape (all rupees, GST extra):
//   near:  { '1 BHK': { basic, full, premium }, '2 BHK': ..., '3 BHK': ..., Villa: ..., Bike: ..., Car: ... }   up to 30 km
//   far:   { '1 BHK': { 100, 500 }, ... }   Basic plan. Only the sizes a city file actually lists; the estimator derives the rest.
//   store: [1 month, 3 months, 6 months, 12 months] or null    Basic plan, one 1 BHK-size load (not every city file has it)
//
// City files use three layouts for long-distance prices: a separate 100 km / 500 km table (Andhra Pradesh, Telangana,
// Kerala), a combined 30 / 100 / 500 km table (Tamil Nadu), or a table without Villa (Karnataka). All three are read.
const num = (s) => Number(String(s).replace(/,/g, ''));
const money = /₹\s*([\d,]+)/g;

const KEYS = [
  [/^1\s*BHK$/i, '1 BHK'],
  [/^2\s*BHK$/i, '2 BHK'],
  [/^3\s*BHK$/i, '3 BHK'],
  [/^Villa$/i, 'Villa'],
  [/^Bike\b/i, 'Bike'],
  [/^Car\b/i, 'Car'],
];

export function parseRates(text) {
  const card = { near: {}, far: {}, store: null };
  for (const line of String(text).split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    const nums = [...line.matchAll(money)].map((m) => num(m[1]));
    if (!nums.length) continue;
    const label = cells[0].replace(/\*/g, '');
    const key = KEYS.find(([re]) => re.test(label))?.[1];
    if (key && nums.length === 3 && !card.near[key]) card.near[key] = { basic: nums[0], full: nums[1], premium: nums[2] };
    // Combined distance table: 30 km | 100 km | 500 km for a size whose 30 km row is already known.
    else if (key && nums.length === 3 && card.near[key] && !card.far[key] && nums[0] === card.near[key].basic) card.far[key] = { 100: nums[1], 500: nums[2] };
    else if (key && nums.length === 2 && !card.far[key]) card.far[key] = { 100: nums[0], 500: nums[1] };
    else if (!key && nums.length === 4 && cells.every((c) => /^₹/.test(c)) && !card.store) card.store = nums;
  }
  if (!card.store) {
    const m = /₹([\d,]+) for 1 month[^₹]*₹([\d,]+) for 3 months[^₹]*₹([\d,]+) for 6 months[^₹]*₹([\d,]+) for 12 months/i.exec(text);
    if (m) card.store = m.slice(1, 5).map(num);
  }
  return card;
}

/** True when the card has what the estimator needs: all six 30 km rows plus the 1 BHK long-distance row. */
export const isComplete = (c) =>
  ['1 BHK', '2 BHK', '3 BHK', 'Villa', 'Bike', 'Car'].every((k) => c.near[k]) && !!c.far['1 BHK'];

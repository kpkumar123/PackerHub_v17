// Unit checks for the logic behind the estimator and the lead routing. No build needed:  npm run test:logic
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parseRates, isComplete } from '../src/lib/rate-parse.js';
import { estimate, inr, recommendTrucks, straightKm, roadKm } from '../src/lib/estimator.js';
import { itemById, itemList } from '../src/data/items.js';
import { cities } from '../src/data/cities.js';
import { routeLead, cityOf } from '../src/server/lib/routing.js';

const dir = new URL('../src/copy/cities/', import.meta.url);
const cards = {};
for (const f of readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_'))) cards[f.replace(/\.md$/, '')] = parseRates(readFileSync(new URL(f, dir), 'utf8'));
let n = 0;

// 1. every city file parses
for (const c of cities) assert.ok(cards[c.slug] && isComplete(cards[c.slug]), `${c.slug}: incomplete rate card`);
n++;

// 2. up to 30 km the estimate equals the city table; at 100 and 500 km it equals the long-distance table
const nel = cards.nellore;
const at = (size, km) => estimate({ size, km }, nel, itemById).plans;
assert.equal(at('1 BHK', 30).basic.low, nel.near['1 BHK'].basic);
assert.equal(at('1 BHK', 30).premium.low, nel.near['1 BHK'].premium);
assert.equal(at('2 BHK', 100).basic.low, nel.far['2 BHK'][100]);
assert.equal(at('3 BHK', 500).basic.low, nel.far['3 BHK'][500]);
n++;

// 3. price never falls as distance grows, plans keep their order, high >= low
for (const slug of ['nellore', 'bengaluru', 'chennai', 'kochi']) {
  for (const size of ['1 BHK', '2 BHK', '3 BHK', 'Villa', 'Bike', 'Car']) {
    let prev = 0;
    for (const km of [5, 30, 60, 100, 300, 500, 900]) {
      const p = estimate({ size, km }, cards[slug], itemById).plans;
      assert.ok(p.basic.low >= prev, `${slug} ${size} ${km}`);
      assert.ok(p.basic.low <= p.full.low && p.full.low <= p.premium.low && p.basic.high >= p.basic.low);
      prev = p.basic.low;
    }
  }
}
n++;

// 4. floors add money only without a lift; items can upgrade the priced size; vehicles ignore floors
const flat = estimate({ size: '2 BHK', km: 50 }, nel, itemById).plans.basic.low;
assert.ok(estimate({ size: '2 BHK', km: 50, fromFloor: 4, fromLift: false }, nel, itemById).plans.basic.low > flat);
assert.equal(estimate({ size: '2 BHK', km: 50, fromFloor: 4, fromLift: true }, nel, itemById).plans.basic.low, flat);
assert.equal(estimate({ size: 'Car', km: 50, fromFloor: 5, fromLift: false }, nel, itemById).floorPct, 0);
const big = estimate({ size: '1 BHK', km: 50, items: { 'bed-double': 3, 'wardrobe-3': 2, 'sofa-3': 2, 'fridge-d': 1, carton: 40 } }, nel, itemById);
assert.notEqual(big.pricedSize, '1 BHK');
n++;

// 5. truck recommendation: smallest single vehicle that holds the load, several vehicles beyond the biggest
assert.equal(recommendTrucks(90).vehicles[0].name, 'Tata Ace (7 ft)');
assert.equal(recommendTrucks(450).vehicles[0].name, 'Eicher 14 ft');
const huge = recommendTrucks(2600);
assert.ok(huge.vehicles.reduce((t, v) => t + v.count, 0) >= 3 && huge.fillPct <= 100);
n++;

// 6. helpers
assert.equal(inr(1234567), '₹12,34,567');
assert.equal(inr(6500), '₹6,500');
const v = cities.find((c) => c.slug === 'visakhapatnam');
const h = cities.find((c) => c.slug === 'hyderabad');
assert.ok(roadKm(v, h) > straightKm(v, h));
assert.ok(itemList.every((i) => itemById[i.id] === i || itemById[i.id].id === i.id));
n++;

// 7. routing
const ps = [
  { slug: 'a', name: 'A', phone: '9111111111', cities: ['visakhapatnam'], gstVerified: true },
  { slug: 'b', name: 'B', phone: '9222222222', cities: ['visakhapatnam'], areas: ['visakhapatnam/madhurawada'], ibaMemberNo: '1' },
  { slug: 'c', name: 'C', phone: '9333333333', cities: ['nellore'], gstVerified: true },
  { slug: 'd', name: 'D', phone: '9444444444', states: ['andhra-pradesh'] },
  { slug: 'e', name: 'E', phone: '9555555555', cities: ['visakhapatnam'], active: false, gstVerified: true },
];
const top = routeLead({ from: 'Madhurawada, Visakhapatnam', area: 'madhurawada' }, 3, ps).map((p) => p.slug);
assert.deepEqual(top, ['b', 'a', 'd']);
assert.deepEqual(routeLead({ from: 'Hyderabad, Telangana' }, 3, ps), []);
assert.equal(cityOf('Madhurawada, Visakhapatnam').slug, 'visakhapatnam');
n++;

console.log(`Logic checks passed (${n} groups, ${cities.length} city rate cards).`);

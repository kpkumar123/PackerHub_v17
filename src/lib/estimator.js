// Instant Moving Cost Estimator + Smart Truck Size Recommender. Pure functions: they run in the browser (the tool page) and
// in Node (scripts/check-data.mjs). The price of a move is read from the rate card of the city the move starts in, which is
// parsed from that city's own price table, so the estimate can never disagree with the city page.
import { CONFIG } from '../data/estimator-config.js';

export const SIZES = ['1 BHK', '2 BHK', '3 BHK', 'Villa', 'Bike', 'Car'];
export const HOUSES = ['1 BHK', '2 BHK', '3 BHK', 'Villa'];
export const PLANS = ['basic', 'full', 'premium'];
export const PLAN_NAMES = { basic: 'Basic', full: 'Fully Packing', premium: 'Premium' };
const rad = (d) => (d * Math.PI) / 180;
const to100 = (n) => Math.round(n / 100) * 100;

/** Straight-line km between two {lat, lng} points. */
export function straightKm(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
/** Approximate road km. */
export const roadKm = (a, b) => Math.max(1, Math.round(straightKm(a, b) * CONFIG.roadFactor));

// Price at `km` on the Basic plan: flat up to 30 km, straight lines between the 30 / 100 / 500 km points, and the slope of the
// last segment beyond 500 km.
function basicAt(card, size, km) {
  const vehicle = size === 'Bike' || size === 'Car';
  const p30 = card.near[size].basic;
  const far = card.far[size];
  const one = card.far['1 BHK'];
  const own = one && card.near['1 BHK'] ? { 100: one[100] / card.near['1 BHK'].basic, 500: one[500] / card.near['1 BHK'].basic } : null;
  const ratio = vehicle ? CONFIG.farRatio.vehicle : own || CONFIG.farRatio.house;
  const p100 = far ? far[100] : p30 * ratio[100];
  const p500 = far ? far[500] : p30 * ratio[500];
  if (km <= 30) return p30;
  if (km <= 100) return p30 + ((p100 - p30) * (km - 30)) / 70;
  if (km <= 500) return p100 + ((p500 - p100) * (km - 100)) / 400;
  return p500 + ((p500 - p100) / 400) * (km - 500);
}

/** Price for one plan. Up to 30 km the city table's own plan prices are used; beyond that the table's plan ratio is applied. */
export function priceFor(card, size, plan, km) {
  const row = card.near[size];
  if (km <= 30) return row[plan];
  return basicAt(card, size, km) * (row[plan] / row.basic);
}

/** Walk-up surcharge for one side of the move (0 when there is a lift or the floor is the ground floor). */
export const floorShare = (floor, lift) => (lift || !floor ? 0 : Math.min(CONFIG.floorPctCap, floor * CONFIG.floorPctPerFloor));

/** Volume in cubic feet from an item map { id: qty } and the catalogue. Includes the packing allowance. */
export function itemsVolume(qty, byId) {
  let cft = 0;
  let count = 0;
  for (const [id, n] of Object.entries(qty || {})) {
    if (!byId[id] || !(n > 0)) continue;
    cft += byId[id].cft * n;
    count += n;
  }
  return { cft: Math.round(cft * (1 + CONFIG.packingAllowance)), count };
}

/** Smallest house size whose typical load holds `cft`. */
export function sizeFromVolume(cft) {
  for (const k of ['1 BHK', '2 BHK', '3 BHK']) if (cft <= CONFIG.classMax[k]) return k;
  return 'Villa';
}

/** Which vehicles carry `cft` cubic feet. One vehicle when it fits, otherwise the biggest ones plus the smallest that covers the rest. */
export function recommendTrucks(cft) {
  const fleet = [...CONFIG.fleet].sort((a, b) => a.cft - b.cft);
  const usable = (v) => v.cft * CONFIG.truckFill;
  const single = fleet.find((v) => usable(v) >= cft);
  if (single) {
    const next = fleet[fleet.indexOf(single) + 1] || null;
    return { vehicles: [{ ...single, count: 1 }], capacity: single.cft, fillPct: Math.min(100, Math.round((cft / usable(single)) * 100)), bigger: next };
  }
  const big = fleet[fleet.length - 1];
  const n = Math.floor(cft / usable(big));
  const rest = cft - n * usable(big);
  const vehicles = [{ ...big, count: n }];
  let capacity = n * big.cft;
  if (rest > 0) {
    const tail = fleet.find((v) => usable(v) >= rest) || big;
    if (tail.name === big.name) vehicles[0].count += 1;
    else vehicles.push({ ...tail, count: 1 });
    capacity += tail.cft;
  }
  return { vehicles, capacity, fillPct: Math.min(100, Math.round((cft / (capacity * CONFIG.truckFill)) * 100)), bigger: null };
}

/**
 * Main entry.
 * input: { size, km, fromFloor, fromLift, toFloor, toLift, items }   items = { id: qty } (optional)
 * Returns { size, pricedSize, km, plans:{ basic:{low,high}, full, premium }, floorPct, volume, volumeSource, trucks, notes[] }
 */
export function estimate(input, card, itemIndex = {}) {
  const notes = [];
  let size = SIZES.includes(input.size) ? input.size : '1 BHK';
  const vehicle = size === 'Bike' || size === 'Car';
  const km = Math.max(1, Math.round(input.km || CONFIG.defaultLocalKm));

  let pricedSize = size;
  let cft = vehicle ? 0 : CONFIG.volume[size];
  let volumeSource = 'typical';
  if (!vehicle) {
    const v = itemsVolume(input.items, itemIndex);
    if (v.count > 0) {
      cft = v.cft;
      volumeSource = 'items';
      const need = sizeFromVolume(cft);
      if (HOUSES.indexOf(need) > HOUSES.indexOf(size)) {
        pricedSize = need;
        notes.push(`Your item list is larger than a typical ${size} load, so it is priced as ${need}.`);
      }
    }
  }

  const floorPct = vehicle ? 0 : Math.min(CONFIG.floorPctCap * 2, floorShare(input.fromFloor, input.fromLift) + floorShare(input.toFloor, input.toLift));
  if (floorPct > 0) notes.push(`Walk-up floors without a lift add about ${Math.round(floorPct * 100)}%.`);

  const plans = {};
  for (const p of PLANS) {
    const low = to100(priceFor(card, pricedSize, p, km) * (1 + floorPct));
    plans[p] = { low, high: to100(low * (1 + CONFIG.rangeUp)) };
  }
  if (km > 500) notes.push('Beyond 500 km the price is extended from the 100 to 500 km rate; the survey fixes the final figure.');
  return { size, pricedSize, km, plans, floorPct, volume: cft, volumeSource, trucks: vehicle ? null : recommendTrucks(cft), notes };
}

/** Rupee text with Indian digit grouping. */
export const inr = (n) => `₹${String(Math.round(n)).replace(/(\d)(?=(\d\d)+\d$)/g, '$1,')}`;

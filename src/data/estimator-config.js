// Every assumption the Instant Moving Cost Estimator and Truck Size Recommender make, in one place.
// The price per city comes from that city's own price table (src/copy/cities/*.md). Only the rules below are assumptions:
// change a number here and the tool, the schema and the llms files follow. GST is always extra.
export const CONFIG = {
  // Straight-line distance x this factor approximates road distance. Used when the customer does not type an exact km.
  roadFactor: 1.3,
  // Local moves (same city) when no distance is given.
  defaultLocalKm: 15,
  // Walk-up surcharge: percent of the base price added per floor above ground when there is no lift, per side (pickup / delivery).
  // The city pages already say "walk-up floors without a lift ... can add to the quote"; this turns that sentence into a number.
  floorPctPerFloor: 0.03,
  floorPctCap: 0.2,
  // The estimate is shown as a range: low = computed price, high = low + this share (items, tolls and carry distance vary).
  rangeUp: 0.12,
  // When the long-distance price of a size is not in the city file, scale the 30 km Basic price by these ratios.
  // Measured across all 100 city files: houses 1.75 and 3.00, vehicles 1.60 and 2.79.
  farRatio: { house: { 100: 1.75, 500: 3.0 }, vehicle: { 100: 1.6, 500: 2.79 } },
  // Typical household volume in cubic feet when the customer gives only a house size.
  volume: { '1 BHK': 250, '2 BHK': 450, '3 BHK': 700, Villa: 1100 },
  // An item list larger than this is priced as the next size up.
  classMax: { '1 BHK': 320, '2 BHK': 560, '3 BHK': 850 },
  // Packing cartons, bubble wrap and gaps between items.
  packingAllowance: 0.12,
  // Share of a truck that can be filled in practice.
  truckFill: 0.9,
  // Usable load space in cubic feet. Approximate; the free survey confirms the real vehicle.
  fleet: [
    { name: 'Tata Ace (7 ft)', cft: 110 },
    { name: 'Bolero Pickup (8 ft)', cft: 190 },
    { name: 'Tata 407 (10 ft)', cft: 330 },
    { name: 'Eicher 14 ft', cft: 520 },
    { name: 'Eicher 17 ft', cft: 800 },
    { name: 'Eicher 20 ft', cft: 1000 },
  ],
};

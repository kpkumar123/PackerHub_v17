// Item catalogue for the room scanner and the manual checklist. `cft` = approximate packed volume in cubic feet.
// The AI scanner may only answer with ids from this list (the server checks it), so the totals always add up.
export const itemGroups = [
  {
    id: 'living', name: 'Living room',
    items: [
      { id: 'sofa-3', name: 'Sofa, 3 seater', cft: 40 },
      { id: 'sofa-2', name: 'Sofa, 2 seater', cft: 28 },
      { id: 'sofa-1', name: 'Single sofa or armchair', cft: 14 },
      { id: 'centre-table', name: 'Centre table', cft: 10 },
      { id: 'tv-unit', name: 'TV unit', cft: 20 },
      { id: 'tv', name: 'Television', cft: 8 },
      { id: 'bookshelf', name: 'Bookshelf', cft: 20 },
      { id: 'shoe-rack', name: 'Shoe rack', cft: 8 },
    ],
  },
  {
    id: 'bedroom', name: 'Bedroom',
    items: [
      { id: 'bed-double', name: 'Double or queen bed with mattress', cft: 50 },
      { id: 'bed-single', name: 'Single bed with mattress', cft: 30 },
      { id: 'wardrobe-2', name: 'Wardrobe, 2 door', cft: 45 },
      { id: 'wardrobe-3', name: 'Wardrobe, 3 door or larger', cft: 65 },
      { id: 'dresser', name: 'Dressing table', cft: 18 },
      { id: 'side-table', name: 'Bedside table', cft: 4 },
    ],
  },
  {
    id: 'kitchen', name: 'Kitchen and dining',
    items: [
      { id: 'dining-4', name: 'Dining table set, 4 seater', cft: 40 },
      { id: 'dining-6', name: 'Dining table set, 6 seater', cft: 60 },
      { id: 'fridge-s', name: 'Refrigerator, single door', cft: 22 },
      { id: 'fridge-d', name: 'Refrigerator, double door', cft: 35 },
      { id: 'microwave', name: 'Microwave or oven', cft: 5 },
      { id: 'kitchen-rack', name: 'Kitchen rack or trolley', cft: 12 },
      { id: 'gas-cylinder', name: 'Gas cylinder and stove', cft: 8 },
    ],
  },
  {
    id: 'appliances', name: 'Appliances',
    items: [
      { id: 'washing-machine', name: 'Washing machine', cft: 15 },
      { id: 'ac-split', name: 'AC, split (indoor and outdoor unit)', cft: 14 },
      { id: 'ac-window', name: 'AC, window', cft: 12 },
      { id: 'cooler', name: 'Air cooler', cft: 10 },
      { id: 'geyser', name: 'Water heater', cft: 5 },
      { id: 'purifier', name: 'Water purifier', cft: 4 },
      { id: 'inverter', name: 'Inverter and battery', cft: 6 },
    ],
  },
  {
    id: 'office', name: 'Office and storage',
    items: [
      { id: 'desk', name: 'Desk or office table', cft: 25 },
      { id: 'office-chair', name: 'Office chair', cft: 8 },
      { id: 'file-cabinet', name: 'File cabinet', cft: 18 },
      { id: 'computer', name: 'Computer with monitor', cft: 6 },
      { id: 'printer', name: 'Printer', cft: 3 },
    ],
  },
  {
    id: 'other', name: 'Boxes and other',
    items: [
      { id: 'carton', name: 'Cartons (clothes, kitchen, books)', cft: 3 },
      { id: 'trunk', name: 'Trunk or large suitcase', cft: 6 },
      { id: 'cycle', name: 'Bicycle', cft: 12 },
      { id: 'treadmill', name: 'Treadmill or exercise machine', cft: 30 },
      { id: 'mandir', name: 'Pooja mandir', cft: 8 },
      { id: 'plants', name: 'Pots and plants', cft: 2 },
    ],
  },
];

export const itemList = itemGroups.flatMap((g) => g.items.map((i) => ({ ...i, group: g.id })));
export const itemById = Object.fromEntries(itemList.map((i) => [i.id, i]));

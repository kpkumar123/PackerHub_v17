// Copy pools for the area pages and the "near our service locations" town pages.
// Rules this file follows (scripts/check-data.mjs and scripts/test-local.mjs enforce the mechanical ones):
//   - Only facts the site already publishes: the free survey, the written quote, GST extra, the three plans and what each covers,
//     the city's own rate card, the tools, the advance payment rule. No ratings, years in business, counts of customers,
//     named landmarks or pincodes. Verified local facts live in area-facts.json and are shown only when someone has put them there.
//   - {tokens} are filled from real data in lib/local.js. A token that has no value throws, so a typo can never reach a page.
//   - Each pool is longer than the number picked per page, and the pick is seeded by the page address, so neighbouring pages
//     show different sentences, tips and questions while a rebuild always gives the same page.

/* ------------------------------------------------------------------ area pages */

export const AREA_INTRO_A = [
  "{area} is one of {n} localities in {city} that PackersHub covers with its own page. A move from {area} starts with a free survey, the written quote follows it, and that quote is the price you pay, with GST added.",
  "If you are shifting a home or office in {area}, {city}, PackersHub sends a survey visit before any price is fixed. You see the plan and the amount in writing first, and GST is shown separately.",
  "Packers and movers in {area} work best when the crew knows the lanes, the lift rules and the parking near your building. PackersHub plans each {area} move after a free survey, so the truck and the team fit the load.",
  "People searching for movers in {area} usually want three things: a clear price, a crew that arrives when promised and care for furniture and electronics. This page sets out the prices PackersHub publishes for {city} and how a move from {area} is run.",
  "{area} is in {city}, {state}, and PackersHub serves it as part of its {city} coverage. Moves inside {city} are priced from the table on this page; longer moves are priced by distance.",
  "Moving out of {area}? PackersHub handles packing, loading, transport and unloading for homes, offices, bikes and cars across {city}. Start with the free survey and compare the Basic, Fully Packing and Premium plans in writing.",
];

export const AREA_INTRO_B = [
  "A 1 BHK move up to 30 km starts at {basic} on the Basic plan, {full} with Fully Packing and {premium} with Premium. Short moves between {area} and places such as {near}, {near2} or {near3} are priced from the same table while they stay within 30 km.",
  "For a 1 BHK the {city} rate card starts at {basic} (Basic), {full} (Fully Packing) and {premium} (Premium) for up to 30 km, GST extra. A move between {area} and {near} uses the same table as long as the trip stays inside 30 km.",
  "The starting prices for {city} are {basic}, {full} and {premium} for a 1 BHK on Basic, Fully Packing and Premium, up to 30 km and before GST. Other localities we serve in {city} include {near}, {near2} and {near3}.",
  "Prices below come from the {city} rate card: a 1 BHK within 30 km is {basic} on Basic, {full} on Fully Packing and {premium} on Premium, GST extra. If your new home is in {near} or {near2}, the same card applies while the distance stays under 30 km.",
  "Your quote for a 1 BHK from {area} begins at {basic} on the Basic plan. Fully Packing starts at {full} and Premium at {premium}. Both are for up to 30 km, and neighbouring areas like {near} and {near3} fall under the same city rate card.",
  "The {city} price list is public: {basic} for a 1 BHK on Basic, {full} on Fully Packing, {premium} on Premium, up to 30 km, GST extra. {near}, {near2} and {near3} are other {city} areas on the same list.",
];

export const AREA_PRICE_NOTE = [
  "The local shifting price range for {area} runs from {low} (a 1 BHK on the Basic plan) to {high} (a villa on the Premium plan) for moves up to 30 km. GST is extra, and the written quote after the survey replaces any estimate.",
  "Home moves from {area} are priced between {low} and {high} up to 30 km, from a 1 BHK on Basic to a villa on Premium. Walk-up floors without a lift, very heavy items, tolls and long carry distances can add to the quote, and GST is extra.",
  "Expect a range of {low} to {high} for a move up to 30 km from {area}: the low end is a 1 BHK on the Basic plan, the high end a villa on Premium. The survey fixes the exact figure, and GST is charged on top.",
];

export const TIPS = [
  "Ask your building or society in {area} about lift booking, moving hours and any deposit before you fix the date, so the crew is not stopped at the gate.",
  "Photograph valuables, glass tops and appliances before packing. A clear before-and-after record keeps any later conversation simple.",
  "Keep the first night's essentials (chargers, medicines, bedding, a change of clothes) in a bag that travels with you instead of on the truck.",
  "Tell the survey team about narrow lanes, steps or a gate that limits vehicle size near your home in {area}. The truck is chosen to fit the road as well as the load.",
  "Book at least a week ahead when you can. Month-end and festival weekends in {city} tend to fill first.",
  "Empty and defrost the fridge a day before the move and drain the washing machine, so nothing leaks onto other cartons.",
  "Switch off gas and water connections before the crew arrives. The team dismantles beds and wardrobes, but utility lines are best handled by your plumber or electrician.",
  "Label every carton by room in a language your family reads easily. It speeds up unloading at the new home.",
  "Carry documents, jewellery, cash and laptops with you instead of packing them.",
  "If your new place is not ready, ask about short-term warehouse storage in {city} before you settle the moving date.",
  "Share the new address and floor in advance. A third-floor walk-up without a lift needs more hands than a ground-floor flat, and the quote reflects it.",
  "Check where the truck can stand at both ends. If it cannot park near the door, carrying takes longer and the survey should know about it.",
  "Decide the packing plan early. Basic covers wrapping and standard cartons, Fully Packing adds individual bubble wrap and labelling, Premium adds custom crating and unpacking.",
  "Keep school bags, files and small valuables out of the packing pile on moving day so they stay within reach.",
];

export const STEPS = [
  ["Free survey", "A team member looks at the load in {area} (or reviews photos or a video walk-through) and notes floors, lift access and anything fragile."],
  ["Written quote", "You receive the quote in writing. It is the price you pay, GST is shown separately, and an advance of {advance}% (minimum ₹{minAdvance}) locks the date."],
  ["Packing and loading", "The crew packs to the plan you chose, dismantles beds and wardrobes, and loads with straps and padding."],
  ["Transport and unloading", "The truck matched to your load goes to the new address and the crew unloads. Track your move shows each stage once the booking is live."],
];

/** One FAQ is always the price question (one of these three wordings); three more come from FAQ_POOL. */
export const AREA_PRICE_FAQ = [
  { q: "How much do packers and movers cost in {area}, {city}?", a: "A 1 BHK move up to 30 km from {area} starts at {basic} on the Basic plan, {full} with Fully Packing and {premium} with Premium. A 2 BHK starts at {b2} on Basic. GST is extra and the written quote after the survey is final." },
  { q: "What is the price of house shifting in {area}?", a: "House shifting from {area} is priced from the {city} rate card: {basic} for a 1 BHK on Basic up to 30 km, {b2} for a 2 BHK and {b3} for a 3 BHK. Fully Packing adds about 35% and Premium about 65%. GST is extra." },
  { q: "How much should I budget to move from {area}?", a: "For up to 30 km, budget {low} to {high}, from a 1 BHK on Basic to a villa on Premium. The survey sets the exact number, and tolls, walk-up floors and very heavy items can add to it. GST is extra." },
];

/** `needs` lists tokens that must have a value for the question to be used on a page. */
export const FAQ_POOL = [
  { q: "Is the survey free for homes in {area}?", a: "Yes. The survey is free, and so is the written quote that follows it. You can also use the cost estimator or the AI video survey on this site to get a price range first." },
  { q: "How early should I book a move from {area}?", a: "A week ahead is comfortable, and more at month-end or around festivals. Call or WhatsApp {phone} and the team confirms the date after the survey." },
  { q: "Can you move my bike or car from {area}?", a: "Yes. Up to 30 km a bike starts at {bike} and a car at {car} per vehicle on the Basic plan, GST extra. Either can travel with the household load or be quoted alone." },
  { q: "Do you pack fragile items in {area} homes?", a: "Yes. Fully Packing adds individual bubble wrap and labelling to the Basic plan, and Premium adds custom crating and unpacking for the items that need it most." },
  { q: "Which other areas in {city} do you serve?", a: "PackersHub serves {n} areas in {city}, including {nearList}. Each has its own page linked at the bottom of this one." },
  { q: "Can I move from {area} to another city?", a: "Yes. Moves out of {city} are priced by distance from the same rate card. {routesLine}", needs: ['routesLine'] },
  { q: "What if my building in {area} has no lift?", a: "Tell the survey team the floor and whether there is a lift. Walk-up floors without a lift add to the quote, and the cost estimator shows the effect before you book." },
  { q: "Is storage available if my new home is not ready?", a: "Yes. Warehouse storage in {city} for one 1 BHK-size load on the Basic plan is {store1} for 1 month and {store3} for 3 months, GST extra.", needs: ['store1', 'store3'] },
  { q: "How do I pay for a move from {area}?", a: "The written quote is the price you pay, with GST shown separately. An advance of {advance}% (minimum ₹{minAdvance}) locks the booking, and you can also pay in full through the pay link the team sends." },
  { q: "Can I track my move after loading?", a: "Yes. Open Track your move, enter the booking ID the team sent and the last 4 digits of your mobile, and you see each stage and, after loading, the truck position." },
  { q: "Do you shift offices in {area}?", a: "Yes. Office moves are quoted after a free survey of the floor, and the work can be planned around your working hours. Call or WhatsApp {phone} to book the visit." },
  { q: "Do I have to be present at the survey in {area}?", a: "Someone who knows the load should be there, but it need not be you. You can also show the load with the AI video survey on this site, and the written quote follows the team's survey." },
];

/* ------------------------------------------------------------------ "near our service locations" town pages */
// Tokens: {town} {city} {state} {near} {near2} {near3} {nearList} {phone} {advance} {minAdvance} and the price tokens ({basic} {full} {premium} ...).
// Nothing here states a distance, a landmark, a customer count or a year: the pages say only what the site already publishes.

export const NEAR_INTRO_A = [
  "{town} is one of the towns around {city} that PackersHub covers from its {city} coverage. A move from {town} starts with a free survey, the written quote follows it, and that quote is the price you pay, with GST added.",
  "Shifting a home or office from {town}? PackersHub plans the move through its {city} service area: a survey comes first, the plan and the amount are put in writing, and GST is shown separately.",
  "Packers and movers for {town} are booked through the {city} team. You get a free survey, a written quote, and a crew and truck matched to your load before anything is fixed.",
  "People in {town} who need packers and movers usually want a clear price, a crew that arrives when promised and careful handling of furniture and electronics. This page explains how PackersHub works for {town}, a town near {city}.",
  "{town} is near {city}, {state}, and PackersHub serves it as part of its {city} coverage. Moves are priced from the {city} rate card, and anything longer than the local band is priced by distance.",
  "Moving out of {town}, or into it? PackersHub handles packing, loading, transport and unloading for homes, offices, bikes and cars around {city}. Start with the free survey and compare the Basic, Fully Packing and Premium plans in the quote.",
];

export const NEAR_INTRO_B = [
  "The {city} rate card starts at {basic} for a 1 BHK on the Basic plan, {full} with Fully Packing and {premium} with Premium, up to 30 km and before GST. A move from {town} is quoted after the survey, because the distance to your new address decides the final figure.",
  "For a 1 BHK the {city} card begins at {basic} (Basic), {full} (Fully Packing) and {premium} (Premium) for up to 30 km, GST extra. If your move from {town} runs longer than that, the survey fixes the distance charge and you see it in writing before you pay.",
  "Prices start from the {city} rate card: {basic}, {full} and {premium} for a 1 BHK on Basic, Fully Packing and Premium, up to 30 km and before GST. {town} to {city} or any other address is confirmed in the written quote that follows the free survey.",
  "A 1 BHK on the {city} card is {basic} on Basic, {full} on Fully Packing and {premium} on Premium for up to 30 km, GST extra. Other towns we cover around {city} include {near}, {near2} and {near3}, all quoted the same way.",
  "Your starting point is the {city} rate card: {basic} for a 1 BHK on the Basic plan, {full} with Fully Packing and {premium} with Premium, for up to 30 km, GST extra. The quote for {town} is written after the survey, so the price you see is the price you pay.",
];

export const NEAR_WHY = [
  "A move from {town} is planned around the real street, building and access rather than a generic estimate, so the truck and the crew fit the job.",
  "{town} has its own page here because people ask for movers in {town} by name. The steps, tips and questions below are for a move from {town}.",
  "Smaller towns often mean narrower roads, shared compounds or a longer drive to the highway. Tell the survey team about them and the truck is chosen to fit.",
  "Every PackersHub job follows the same order: survey first, quote in writing, then the crew. That holds for {town} as it does for {city}.",
];

export const NEAR_INCLUDES = [
  "A free survey of the load, in person or by photos or the AI video survey on this site.",
  "A written quote with GST shown separately.",
  "Packing to the plan you choose: Basic, Fully Packing or Premium.",
  "Loading with straps and padding, and dismantling of beds and wardrobes.",
  "Transport in a truck matched to the load, with the crew at both ends.",
  "Unloading at the new address, and bikes and cars on request.",
];

export const NEAR_LOCAL = [
  "Other towns around {city} that PackersHub covers include {nearList}. Each has its own page, linked below.",
  "If you are comparing nearby options, PackersHub also serves {nearList}, and the {city} city page lists every area inside the city.",
  "Within the {city} service area the same rate card, plans and written-quote rule apply, whether the pick-up is in {town}, {near} or {near2}.",
];

export const NEAR_TIPS = [
  "Tell the survey team about narrow lanes, steps or a gate that limits vehicle size near your home in {town}. The truck is chosen to fit the road as well as the load.",
  "Ask your building, society or landlord in {town} about moving hours and any deposit before you fix the date, so the crew is not stopped at the gate.",
  "Share the new address and floor in advance. If the new home is in {city}, say which part, because the unloading route decides the crew size.",
  "Book at least a week ahead when you can. Month-end and festival weekends tend to fill first.",
  "Keep the first night's essentials (chargers, medicines, bedding, a change of clothes) in a bag that travels with you.",
  "Photograph valuables, glass tops and appliances before packing. A clear before-and-after record keeps any later conversation simple.",
  "Carry documents, jewellery, cash and laptops with you instead of packing them.",
  "Empty and defrost the fridge a day before the move and drain the washing machine, so nothing leaks onto other cartons.",
  "If your new place is not ready, ask about short-term warehouse storage near {city} before you settle the moving date.",
  "Decide the packing plan early. Basic covers wrapping and standard cartons, Fully Packing adds individual bubble wrap and labelling, Premium adds custom crating and unpacking.",
];

export const NEAR_FAQ = [
  { q: "Do you move homes from {town}?", a: "Yes. PackersHub covers {town} as part of its {city} service area. A free survey comes first, the written quote follows it, and GST is shown separately." },
  { q: "How is a move from {town} priced?", a: "The {city} rate card is the starting point: a 1 BHK is {basic} on Basic, {full} on Fully Packing and {premium} on Premium for up to 30 km, GST extra. If the move is longer, distance is added and the written quote after the survey is the final price." },
  { q: "Is the survey free in {town}?", a: "Yes. The survey is free, and so is the written quote that follows it. You can also use the cost estimator or the AI video survey on this site to get a price range first." },
  { q: "How early should I book a move from {town}?", a: "A week ahead is comfortable, and more at month-end or around festivals. Call or WhatsApp {phone} and the team confirms the date after the survey." },
  { q: "Can you move my bike or car from {town}?", a: "Yes. Up to 30 km a bike starts at {bike} and a car at {car} per vehicle on the Basic plan, GST extra. Longer trips are priced by distance, and either can travel with the household load or be quoted alone." },
  { q: "Do you pack fragile items?", a: "Yes. Fully Packing adds individual bubble wrap and labelling to the Basic plan, and Premium adds custom crating and unpacking for the items that need it most." },
  { q: "Which other towns near {city} do you serve?", a: "Around {city} PackersHub also covers {nearList}. Each town has its own page linked on this one." },
  { q: "Can I move from {town} to another city?", a: "Yes. Moves out of the {city} area are priced by distance from the same rate card. {routesLine}", needs: ['routesLine'] },
  { q: "How do I pay for a move from {town}?", a: "The written quote is the price you pay, with GST shown separately. An advance of {advance}% (minimum ₹{minAdvance}) locks the booking, and you can also pay in full through the pay link the team sends." },
  { q: "Do you shift offices near {city}?", a: "Yes. Office moves are quoted after a free survey of the floor, and the work can be planned around your working hours. Call or WhatsApp {phone} to book the visit." },
];

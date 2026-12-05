// Fill in the verified facts the area pages can show (pincode, nearby landmarks, a short note).
//   node scripts/area-facts.mjs export [city-slug]   writes area-facts-template.csv (one row per area; all 1,570, or one city)
//   node scripts/area-facts.mjs import file.csv      validates the filled CSV and merges it into src/data/area-facts.json
// CSV columns: city,area,pincode,landmarks,note     landmarks are separated by " | ". Leave a cell empty when you do not know it.
// Fill the CSV only from sources you have checked (India Post pincode search, Google Maps, the building or society itself).
// Nothing is guessed here: an empty cell means that fact is not shown on the page.
import { readFileSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent("export async function load(u,c,n){ return u.endsWith('.json') ? n(u,{...c,importAttributes:{...c.importAttributes,type:'json'}}) : n(u,c); }"));
const { cities } = await import('../src/data/cities.js');
const areas = JSON.parse(readFileSync(new URL('../src/data/local-areas.json', import.meta.url), 'utf8'));
const FILE = new URL('../src/data/area-facts.json', import.meta.url);
const facts = JSON.parse(readFileSync(FILE, 'utf8'));
const pinOk = { 'andhra-pradesh': /^5[0-3]/, telangana: /^5[0-3]/, 'tamil-nadu': /^6[0-4]/, karnataka: /^5[6-9]/, kerala: /^6[7-9]/ };
const q = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const parseCsv = (text) => {
  const rows = []; let row = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') inQ = false; else cell += ch; }
    else if (ch === '"') inQ = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
};
const [cmd, arg] = process.argv.slice(2);
if (cmd === 'export') {
  const lines = ['city,area,pincode,landmarks,note'];
  for (const c of cities.filter((c) => !arg || c.slug === arg)) for (const a of areas[c.slug]) {
    const f = facts[`${c.slug}--${a.slug}`] ?? {};
    lines.push([c.slug, a.slug, f.pincode ?? '', (f.landmarks ?? []).join(' | '), f.note ?? ''].map(q).join(','));
  }
  writeFileSync('area-facts-template.csv', lines.join('\n') + '\n');
  console.log(`area-facts-template.csv: ${lines.length - 1} rows.`);
} else if (cmd === 'import' && arg) {
  const [head, ...rows] = parseCsv(readFileSync(arg, 'utf8')).filter((r) => r.some(Boolean));
  if (head.join(',') !== 'city,area,pincode,landmarks,note') { console.error('Header must be: city,area,pincode,landmarks,note'); process.exit(1); }
  let n = 0, bad = 0;
  for (const [cs, as, pin, lm, note] of rows) {
    const city = cities.find((c) => c.slug === cs);
    if (!city || !areas[cs]?.some((a) => a.slug === as)) { console.error(`skip: ${cs}/${as} is not an area on the site`); bad++; continue; }
    if (pin && (!/^[1-9]\d{5}$/.test(pin) || !pinOk[city.state].test(pin))) { console.error(`skip: ${cs}/${as}: ${pin} is not a ${city.stateName} pincode`); bad++; continue; }
    const landmarks = (lm ?? '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 8);
    const key = `${cs}--${as}`;
    if (!pin && !landmarks.length && !note?.trim()) { delete facts[key]; continue; }
    facts[key] = { ...(pin ? { pincode: pin } : {}), ...(landmarks.length ? { landmarks } : {}), ...(note?.trim() ? { note: note.trim() } : {}) };
    n++;
  }
  writeFileSync(FILE, JSON.stringify(facts, null, 1) + '\n');
  console.log(`area-facts.json: ${n} areas written, ${bad} rows skipped. Run npm run check:data.`);
  if (bad) process.exit(1);
} else {
  console.error('Usage: node scripts/area-facts.mjs export [city-slug] | import file.csv');
  process.exit(1);
}

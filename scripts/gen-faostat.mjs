// node scripts/gen-faostat.mjs <FS csv> <FBS csv> -> data/faostat-idn.tsv and data/faostat-idn.json
// The two inputs are the Indonesia rows (area code 101) of FAOSTAT's bulk files Food_Security_Data_E_All_Data_(Normalized).csv
// and FoodBalanceSheets_E_All_Data_(Normalized).csv, kept outside the repo in _local_state/sources/faostat-<date>/. Values are copied as published.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../data/', import.meta.url));
const [fsFile, fbsFile, retrieved = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
if (!fsFile || !fbsFile) throw new Error('usage: gen-faostat.mjs <FS csv> <FBS csv> [retrieved]');

const FS = { // series id -> FS item code
  undernourishment_pct: '210041', undernourished_million: '210011', energy_adequacy_pct: '21010', protein_supply_g_day: '21013', animal_protein_g_day: '21014',
  cereal_import_dependency_pct: '21035', food_insecurity_moderate_severe_pct: '210091', child_stunting_pct: '21025'
};
const FBS_TOTAL = { food_supply_kcal_day: '664', protein_supply_g_day_fbs: '674' };
const STAPLES = { rice: '2807', wheat: '2511', maize: '2514', cassava: '2532', sugar: '2542', vegetable_oils: '2914', soyabeans: '2555', poultry: '2734', eggs: '2744', fish_seafood: '2960' };
const STAPLE_EL = { supply_kg_cap_yr: '645', production_kt: '5511', imports_kt: '5611', domestic_supply_kt: '5301' };

const csv = (line) => { const out = []; let c = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(c); c = ''; } else c += ch; } out.push(c); return out; };
const read = (f) => readFileSync(f, 'utf8').split('\n').map((l) => l.replace(/\r$/, '')).filter(Boolean).map(csv);
const num = (v) => String(Number(v));

const rows = []; const meta = [];
const fs = read(fsFile); // area code, M49, area, item code, item, element code, element, year code, year, unit, value, flag
for (const [id, code] of Object.entries(FS)) {
  const r = fs.filter((x) => x[0] === '101' && x[3] === code && x[6] === 'Value'); // not the confidence-interval rows
  if (!r.length) throw new Error(`FS ${code} has no Indonesia rows`);
  meta.push({ id, source: 'FS', item: r[0][4], element: r[0][6], unit: r[0][9] });
  for (const x of r) if (x[10] !== '') rows.push([id, x[8], num(x[10]), x[11]]);
}
const fbs = read(fbsFile); // area code, M49, area, item code, item code (FBS), item, element code, element, year code, year, unit, value, flag
const take = (id, item, el) => {
  const r = fbs.filter((x) => x[0] === '101' && x[3] === item && x[6] === el);
  if (!r.length) { console.log(`skip ${id}: no rows`); return; }
  meta.push({ id, source: 'FBS', item: r[0][5], element: r[0][7], unit: r[0][10] });
  for (const x of r) if (x[11] !== '') rows.push([id, x[9], num(x[11]), x[12]]);
};
for (const [id, el] of Object.entries(FBS_TOTAL)) take(id, '2901', el);
for (const [name, item] of Object.entries(STAPLES)) for (const [e, el] of Object.entries(STAPLE_EL)) take(`${name}_${e}`, item, el);

writeFileSync(`${DATA}faostat-idn.tsv`, ['series\tperiod\tvalue\tflag', ...rows.map((r) => r.join('\t'))].join('\n') + '\n');
writeFileSync(`${DATA}faostat-idn.json`, JSON.stringify({ retrieved, publisher: 'Food and Agriculture Organization of the United Nations (FAO), FAOSTAT', area: 'Indonesia (FAOSTAT area code 101)',
  source_files: ['Food_Security_Data_E_All_Data_(Normalized).zip, updated 2026-07-21', 'FoodBalanceSheets_E_All_Data_(Normalized).zip, updated 2025-10-28'], series: meta }, null, 1) + '\n');
console.log(`${meta.length} series, ${rows.length} rows`);

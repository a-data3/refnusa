import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
// PIHPS parent commodity codes 1 to 10; the price is what PIHPS Nasional publishes for the parent (all grades pooled).
export const COMMODITIES = [
  ['beras', 1, 'Beras', 'Rice'], ['daging_ayam', 2, 'Daging Ayam', 'Chicken meat'], ['daging_sapi', 3, 'Daging Sapi', 'Beef'],
  ['telur_ayam', 4, 'Telur Ayam', 'Chicken eggs'], ['bawang_merah', 5, 'Bawang Merah', 'Shallots'], ['bawang_putih', 6, 'Bawang Putih', 'Garlic'],
  ['cabai_merah', 7, 'Cabai Merah', 'Red chilli'], ['cabai_rawit', 8, 'Cabai Rawit', 'Bird\'s-eye chilli'], ['minyak_goreng', 9, 'Minyak Goreng', 'Cooking oil'],
  ['gula_pasir', 10, 'Gula Pasir', 'Granulated sugar']
];
export const SOURCE = { source: 'PIHPS Nasional, Bank Indonesia', source_url: 'https://www.bi.go.id/hargapangan' };

export function parseRows(text, provinces) {
  const bySlug = new Map(COMMODITIES.map((c) => [c[1], c[0]]));
  const seen = new Set();
  return text.split('\n').slice(1).filter(Boolean).map((line, i) => {
    const [month, observed_on, province_code, pc, price] = line.split('\t');
    const where = `data/food-prices.tsv line ${i + 2}`;
    if (!/^\d{4}-\d{2}$/.test(month) || !/^\d{4}-\d{2}-\d{2}$/.test(observed_on)) throw new Error(`${where}: bad date`);
    if (!provinces.has(province_code)) throw new Error(`${where}: unknown province ${province_code}`);
    if (!bySlug.has(Number(pc))) throw new Error(`${where}: unknown commodity ${pc}`);
    if (!/^\d+$/.test(price) || Number(price) <= 0) throw new Error(`${where}: price must be a positive integer`);
    const key = `${month}|${province_code}|${pc}`;
    if (seen.has(key)) throw new Error(`${where}: duplicate ${key}`);
    seen.add(key);
    return [month, observed_on, province_code, bySlug.get(Number(pc)), Number(price)];
  });
}

export function load(db) {
  if (!existsSync(`${DATA}food-prices.tsv`)) return { status: 'not_loaded', row_count: 0, note: '' };
  const provinces = new Map(readFileSync(`${DATA}wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).filter(([c]) => /^\d{2}$/.test(c)));
  const rows = parseRows(readFileSync(`${DATA}food-prices.tsv`, 'utf8'), provinces);
  const insC = db.prepare('INSERT INTO food_commodities (code, pihps_code, name_id, name_en, unit) VALUES (?, ?, ?, ?, ?)');
  for (const [code, p, id, en] of COMMODITIES) insC.run(code, p, id, en, 'Rp/kg');
  const ins = db.prepare('INSERT INTO food_prices (month, observed_on, province_code, commodity, price_idr_per_kg) VALUES (?, ?, ?, ?, ?)');
  for (const r of rows) ins.run(...r);
  const last = rows.reduce((m, r) => (r[0] > m ? r[0] : m), '');
  return {
    status: 'partial', row_count: rows.length, source_instrument: SOURCE.source, effective_date: last,
    note: 'One price per province, commodity and month, as PIHPS Nasional prints it: the traditional-market price on the first day of the month with data (observed_on gives the exact day), not a monthly average. 10 commodities, May 2017 to the latest month, 34 provinces on the pre-2022 boundaries (Papua and Papua Barat only; the four newer Papua provinces are absent). Not every province reports in every month, and early months are thin.'
  };
}

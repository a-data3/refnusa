import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FOOD_GROUPS, FOOD_ITEMS, FOOD_MARKETS } from '../../server/handlers/food.mjs';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
// PIHPS parent commodity codes 1 to 10; the monthly price is what PIHPS Nasional publishes for the parent (all grades pooled).
export const COMMODITIES = FOOD_GROUPS.map(([code, id, nameId, nameEn]) => [code, Number(id), nameId, nameEn]);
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

// data/food-prices-latest.tsv: observed_on, province_code (00 = PIHPS national average), pihps_id, market, price_idr.
export function parseLatest(text, provinces) {
  const byId = new Map([...FOOD_GROUPS, ...FOOD_ITEMS].map((c) => [c[1], c[0]]));
  const seen = new Set();
  return text.split('\n').slice(1).filter(Boolean).map((line, i) => {
    const [observed_on, province_code, pihps_id, market, price] = line.split('\t');
    const where = `data/food-prices-latest.tsv line ${i + 2}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(observed_on)) throw new Error(`${where}: bad date`);
    if (province_code !== '00' && !provinces.has(province_code)) throw new Error(`${where}: unknown province ${province_code}`);
    if (!byId.has(pihps_id)) throw new Error(`${where}: unknown commodity ${pihps_id}`);
    if (!FOOD_MARKETS.includes(market)) throw new Error(`${where}: unknown market ${market}`);
    if (!/^\d+$/.test(price) || Number(price) <= 0) throw new Error(`${where}: price must be a positive integer`);
    const key = `${province_code}|${pihps_id}|${market}`;
    if (seen.has(key)) throw new Error(`${where}: duplicate ${key}`);
    seen.add(key);
    return [observed_on, province_code, byId.get(pihps_id), market, Number(price)];
  });
}

export function load(db) {
  if (!existsSync(`${DATA}food-prices.tsv`)) return { status: 'not_loaded', row_count: 0, note: '' };
  const provinces = new Map(readFileSync(`${DATA}wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).filter(([c]) => /^\d{2}$/.test(c)));
  const rows = parseRows(readFileSync(`${DATA}food-prices.tsv`, 'utf8'), provinces);
  const latest = existsSync(`${DATA}food-prices-latest.tsv`) ? parseLatest(readFileSync(`${DATA}food-prices-latest.tsv`, 'utf8'), provinces) : [];
  const newestMonthly = rows.reduce((m, r) => (r[1] > m ? r[1] : m), '');
  const newestLatest = latest.reduce((m, r) => (r[0] > m ? r[0] : m), '');
  if (latest.length && newestLatest < newestMonthly) throw new Error(`data/food-prices-latest.tsv is older (${newestLatest}) than the newest monthly observation (${newestMonthly})`);

  const insC = db.prepare('INSERT INTO food_commodities (code, pihps_code, pihps_id, parent, name_id, name_en, unit) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const groupCode = new Map(FOOD_GROUPS.map((g) => [g[1], g[0]]));
  for (const [code, id, nameId, nameEn] of FOOD_GROUPS) {
    insC.run(code, Number(id), id, null, nameId, nameEn, 'Rp/kg');
    for (const [ic, iid, inId, inEn] of FOOD_ITEMS) if (iid.split('_')[0] === id) insC.run(ic, null, iid, groupCode.get(id), inId, inEn, 'Rp/kg');
  }
  const ins = db.prepare('INSERT INTO food_prices (month, observed_on, province_code, commodity, price_idr_per_kg) VALUES (?, ?, ?, ?, ?)');
  for (const r of rows) ins.run(...r);
  const insL = db.prepare('INSERT INTO food_prices_latest (observed_on, province_code, commodity, market, price_idr) VALUES (?, ?, ?, ?, ?)');
  for (const r of latest) insL.run(...r);
  const last = rows.reduce((m, r) => (r[0] > m ? r[0] : m), '');
  return {
    status: 'partial', row_count: rows.length + latest.length, source_instrument: SOURCE.source, effective_date: last,
    note: 'Two parts. (1) A snapshot of the newest observation day (latest endpoint): 10 commodity groups and 21 items, traditional and modern markets, provinces on the pre-2022 boundaries (Papua and Papua Barat only), plus PIHPS national averages. Traditional markets report for far fewer provinces than modern ones, so coverage differs by market and item. (2) A monthly series of the 10 groups in traditional markets from May 2017: the price on the first day of the month with data (observed_on gives the exact day), not a monthly average. Not every province reports in every month, and early months are thin. The four newer Papua provinces are absent.'
  };
}

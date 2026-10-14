import { ApiError, requireLoaded } from '../core.mjs';

// The one list of PIHPS commodities: 10 groups (ids 1 to 10) and 21 items (ids 1_1 to 10_21), all priced per kg.
// Used by the routes (enums), the loader and the fetch script.
export const FOOD_GROUPS = [
  ['beras', '1', 'Beras', 'Rice'], ['daging_ayam', '2', 'Daging Ayam', 'Chicken meat'], ['daging_sapi', '3', 'Daging Sapi', 'Beef'],
  ['telur_ayam', '4', 'Telur Ayam', 'Chicken eggs'], ['bawang_merah', '5', 'Bawang Merah', 'Shallots'], ['bawang_putih', '6', 'Bawang Putih', 'Garlic'],
  ['cabai_merah', '7', 'Cabai Merah', 'Red chilli'], ['cabai_rawit', '8', 'Cabai Rawit', "Bird's-eye chilli"], ['minyak_goreng', '9', 'Minyak Goreng', 'Cooking oil'],
  ['gula_pasir', '10', 'Gula Pasir', 'Granulated sugar']
];
// [code, pihps_id, name_id, name_en]; the parent group is the part of the id before the underscore.
export const FOOD_ITEMS = [
  ['beras_bawah_1', '1_1', 'Beras Kualitas Bawah I', 'Rice, lower quality I'], ['beras_bawah_2', '1_2', 'Beras Kualitas Bawah II', 'Rice, lower quality II'],
  ['beras_medium_1', '1_3', 'Beras Kualitas Medium I', 'Rice, medium quality I'], ['beras_medium_2', '1_4', 'Beras Kualitas Medium II', 'Rice, medium quality II'],
  ['beras_super_1', '1_5', 'Beras Kualitas Super I', 'Rice, super quality I'], ['beras_super_2', '1_6', 'Beras Kualitas Super II', 'Rice, super quality II'],
  ['daging_ayam_ras', '2_7', 'Daging Ayam Ras Segar', 'Fresh broiler chicken'],
  ['daging_sapi_1', '3_8', 'Daging Sapi Kualitas 1', 'Beef, quality 1'], ['daging_sapi_2', '3_9', 'Daging Sapi Kualitas 2', 'Beef, quality 2'],
  ['telur_ayam_ras', '4_10', 'Telur Ayam Ras Segar', 'Fresh chicken eggs'],
  ['bawang_merah_sedang', '5_11', 'Bawang Merah Ukuran Sedang', 'Shallots, medium size'], ['bawang_putih_sedang', '6_12', 'Bawang Putih Ukuran Sedang', 'Garlic, medium size'],
  ['cabai_merah_besar', '7_13', 'Cabai Merah Besar', 'Large red chilli'], ['cabai_merah_keriting', '7_14', 'Cabai Merah Keriting', 'Curly red chilli'],
  ['cabai_rawit_hijau', '8_15', 'Cabai Rawit Hijau', "Green bird's-eye chilli"], ['cabai_rawit_merah', '8_16', 'Cabai Rawit Merah', "Red bird's-eye chilli"],
  ['minyak_goreng_curah', '9_17', 'Minyak Goreng Curah', 'Cooking oil, bulk'], ['minyak_goreng_kemasan_1', '9_18', 'Minyak Goreng Kemasan Bermerk 1', 'Cooking oil, branded pack 1'],
  ['minyak_goreng_kemasan_2', '9_19', 'Minyak Goreng Kemasan Bermerk 2', 'Cooking oil, branded pack 2'],
  ['gula_pasir_premium', '10_20', 'Gula Pasir Kualitas Premium', 'Granulated sugar, premium'], ['gula_pasir_lokal', '10_21', 'Gula Pasir Lokal', 'Granulated sugar, local']
];
export const FOOD_GROUP_CODES = FOOD_GROUPS.map((g) => g[0]);
export const FOOD_CODES = [...FOOD_GROUP_CODES, ...FOOD_ITEMS.map((i) => i[0])];
export const FOOD_MARKETS = ['tradisional', 'modern'];

const NOTE = 'PIHPS Nasional (Pusat Informasi Harga Pangan Strategis), Bank Indonesia: daily grid, 10 commodity groups and 21 items; traditional markets (Pasar Tradisional) and modern markets (Pasar Modern)';
const TYPE = {
  tradisional: 'province value for traditional markets (Pasar Tradisional) on the observation day, not a monthly average',
  modern: 'province value for modern markets (Pasar Modern) on the observation day, not a monthly average'
};
const stated = (market) => ({
  source: 'PIHPS Nasional, Bank Indonesia', source_instrument: NOTE, source_url: 'https://www.bi.go.id/hargapangan', unit: 'Rp/kg',
  price_type: market ? TYPE[market] : `${TYPE.tradisional}; or ${TYPE.modern}. Each row names its market. Provinces differ by market: not every province reports in both`
});
const MONTHLY_ONLY = 'the monthly series covers the 10 commodity groups in traditional markets only';

function checkProvince(db, province_code) {
  if (province_code && !db.prepare("SELECT 1 FROM wilayah WHERE code = ? AND level = 'provinsi'").get(province_code)) throw new ApiError(404, 'not_found', 'no province has that code');
}

export function commodities(db) {
  requireLoaded(db, 'food_prices');
  const byCode = new Map(db.prepare('SELECT commodity, MIN(month) AS first_month, MAX(month) AS last_month FROM food_prices GROUP BY commodity').all().map((r) => [r.commodity, r]));
  const marketsOf = new Map();
  for (const r of db.prepare('SELECT DISTINCT commodity, market FROM food_prices_latest').all()) marketsOf.set(r.commodity, [...(marketsOf.get(r.commodity) ?? []), r.market]);
  const sortM = (m) => FOOD_MARKETS.filter((x) => (m ?? []).includes(x));
  const latest_observed_on = Object.fromEntries(db.prepare('SELECT market, MAX(observed_on) AS d FROM food_prices_latest GROUP BY market').all().map((r) => [r.market, r.d]));
  const rows = db.prepare('SELECT code, pihps_code, pihps_id, parent, name_id, name_en, unit FROM food_commodities ORDER BY rowid').all();
  const items = rows.filter((r) => r.parent);
  return {
    ...stated(), price_type: `${TYPE.tradisional}; the markets list says where modern markets are also reported`,
    markets: FOOD_MARKETS.filter((m) => latest_observed_on[m]), latest_observed_on,
    commodities: rows.filter((r) => !r.parent).sort((a, b) => a.pihps_code - b.pihps_code).map((c) => ({
      code: c.code, pihps_code: c.pihps_code, pihps_id: c.pihps_id, name_id: c.name_id, name_en: c.name_en, unit: c.unit,
      first_month: byCode.get(c.code)?.first_month ?? null, last_month: byCode.get(c.code)?.last_month ?? null,
      markets: sortM(marketsOf.get(c.code)),
      items: items.filter((i) => i.parent === c.code).map((i) => ({ code: i.code, pihps_id: i.pihps_id, name_id: i.name_id, name_en: i.name_en, unit: i.unit, markets: sortM(marketsOf.get(i.code)) }))
    }))
  };
}

export function latest(db, { commodity, province_code, month, market }) {
  requireLoaded(db, 'food_prices');
  checkProvince(db, province_code);
  if (month) {
    if (market === 'modern') throw new ApiError(404, 'not_found', `a month needs market tradisional: ${MONTHLY_ONLY}`);
    if (commodity && !FOOD_GROUP_CODES.includes(commodity)) throw new ApiError(404, 'not_found', `a month needs a commodity group: ${MONTHLY_ONLY}`);
    const where = [];
    const args = [month];
    if (commodity) { where.push('p.commodity = ?'); args.push(commodity); }
    if (province_code) { where.push('p.province_code = ?'); args.push(province_code); }
    const rows = db.prepare(`SELECT p.province_code, w.name AS province_name, p.commodity, p.month AS period, p.observed_on, p.price_idr_per_kg, c.unit
      FROM food_prices p JOIN food_commodities c ON c.code = p.commodity JOIN wilayah w ON w.code = p.province_code
      WHERE p.month = ? ${where.length ? `AND ${where.join(' AND ')}` : ''} ORDER BY p.province_code, c.pihps_code`).all(...args);
    if (!rows.length) throw new ApiError(404, 'not_found', 'PIHPS has no price for that province, commodity and month');
    return { ...stated('tradisional'), market: 'tradisional', prices: rows };
  }
  // Snapshot: the newest observation day. Without market there is one row per province and commodity:
  // tradisional when it exists, else modern (tradisional covers far fewer provinces); each row names its market.
  const where = [commodity ? 's.commodity = ?' : 'c.parent IS NULL'];
  const args = commodity ? [commodity] : [];
  if (market) { where.push('s.market = ?'); args.push(market); }
  const w = where.join(' AND ');
  // province rows only: the national averages keep one row per market
  const onePer = market ? '' : " AND (s.market = 'tradisional' OR NOT EXISTS (SELECT 1 FROM food_prices_latest t WHERE t.province_code = s.province_code AND t.commodity = s.commodity AND t.market = 'tradisional'))";
  const order = 'ORDER BY s.province_code, c.rowid, s.market';
  const prices = db.prepare(`SELECT s.province_code, wi.name AS province_name, s.commodity, s.market, substr(s.observed_on, 1, 7) AS period, s.observed_on, s.price_idr AS price_idr_per_kg, c.unit
    FROM food_prices_latest s JOIN food_commodities c ON c.code = s.commodity JOIN wilayah wi ON wi.code = s.province_code
    WHERE ${province_code ? 's.province_code = ?' : "s.province_code <> '00'"} AND ${w}${onePer} ${order}`).all(...(province_code ? [province_code] : []), ...args);
  if (!prices.length) throw new ApiError(404, 'not_found', 'PIHPS has no price for that province, commodity and market on the newest day');
  const national = db.prepare(`SELECT s.commodity, s.market, s.price_idr AS price_idr_per_kg, s.observed_on
    FROM food_prices_latest s JOIN food_commodities c ON c.code = s.commodity WHERE s.province_code = '00' AND ${w} ${order}`).all(...args);
  return { ...stated(market), market: market ?? null, observed_on_max: prices.reduce((m, p) => (p.observed_on > m ? p.observed_on : m), ''), national, prices };
}

export function series(db, { commodity, province_code, from, to }) {
  requireLoaded(db, 'food_prices');
  checkProvince(db, province_code);
  const rows = db.prepare(`SELECT month AS period, observed_on, price_idr_per_kg FROM food_prices
    WHERE province_code = ? AND commodity = ? AND month >= ? AND month <= ? ORDER BY month`).all(province_code, commodity, from ?? '0000-00', to ?? '9999-99');
  if (!rows.length) throw new ApiError(404, 'not_found', 'PIHPS has no price for that province, commodity and period');
  return { ...stated('tradisional'), province_code, commodity, count: rows.length, series: rows };
}

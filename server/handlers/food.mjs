import { ApiError, requireLoaded } from '../core.mjs';

const STATED = { source: 'PIHPS Nasional, Bank Indonesia', source_instrument: 'PIHPS Nasional (Pusat Informasi Harga Pangan Strategis), Bank Indonesia: daily traditional-market price grid, parent commodities 1 to 10', source_url: 'https://www.bi.go.id/hargapangan', unit: 'Rp/kg', price_type: 'province value for traditional markets (Pasar Tradisional) on the observation day, not a monthly average' };

function checkProvince(db, province_code) {
  if (province_code && !db.prepare("SELECT 1 FROM wilayah WHERE code = ? AND level = 'provinsi'").get(province_code)) throw new ApiError(404, 'not_found', 'no province has that code');
}

export function commodities(db) {
  requireLoaded(db, 'food_prices');
  const range = db.prepare('SELECT commodity, MIN(month) AS first_month, MAX(month) AS last_month FROM food_prices GROUP BY commodity');
  const byCode = new Map(range.all().map((r) => [r.commodity, r]));
  return {
    ...STATED,
    commodities: db.prepare('SELECT code, pihps_code, name_id, name_en, unit FROM food_commodities ORDER BY pihps_code').all()
      .map((c) => ({ ...c, first_month: byCode.get(c.code)?.first_month ?? null, last_month: byCode.get(c.code)?.last_month ?? null }))
  };
}

export function latest(db, { commodity, province_code, month }) {
  requireLoaded(db, 'food_prices');
  checkProvince(db, province_code);
  const where = [];
  const args = [];
  if (commodity) { where.push('p.commodity = ?'); args.push(commodity); }
  if (province_code) { where.push('p.province_code = ?'); args.push(province_code); }
  const pick = month ? 'p.month = ?' : 'p.month = (SELECT MAX(month) FROM food_prices q WHERE q.province_code = p.province_code AND q.commodity = p.commodity)';
  const pre = month ? [month] : [];
  const rows = db.prepare(`SELECT p.province_code, w.name AS province_name, p.commodity, p.month AS period, p.observed_on, p.price_idr_per_kg, c.unit
    FROM food_prices p JOIN food_commodities c ON c.code = p.commodity JOIN wilayah w ON w.code = p.province_code
    WHERE ${pick}
    ${where.length ? `AND ${where.join(' AND ')}` : ''} ORDER BY p.province_code, c.pihps_code`).all(...pre, ...args);
  if (!rows.length) throw new ApiError(404, 'not_found', 'PIHPS has no price for that province, commodity and month');
  return { ...STATED, prices: rows };
}

export function series(db, { commodity, province_code, from, to }) {
  requireLoaded(db, 'food_prices');
  checkProvince(db, province_code);
  const rows = db.prepare(`SELECT month AS period, observed_on, price_idr_per_kg FROM food_prices
    WHERE province_code = ? AND commodity = ? AND month >= ? AND month <= ? ORDER BY month`).all(province_code, commodity, from ?? '0000-00', to ?? '9999-99');
  if (!rows.length) throw new ApiError(404, 'not_found', 'PIHPS has no price for that province, commodity and period');
  return { ...STATED, province_code, commodity, count: rows.length, series: rows };
}

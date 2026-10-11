import { ApiError, requireLoaded } from '../core.mjs';

const years = (db, table) => db.prepare(`SELECT DISTINCT year FROM ${table} ORDER BY year`).all().map((r) => r.year).join(', ');

export function ump(db, { year, province_code }) {
  const ds = requireLoaded(db, 'wages_ump');
  const rows = province_code
    ? db.prepare('SELECT province_code, province_name, amount_idr, source_instrument, effective_date, source_url FROM wages_ump WHERE year = ? AND province_code = ?').all(year, province_code)
    : db.prepare('SELECT province_code, province_name, amount_idr, source_instrument, effective_date, source_url FROM wages_ump WHERE year = ? ORDER BY province_code').all(year);
  if (rows.length) return { year, ump: rows };
  if (province_code && !db.prepare("SELECT 1 FROM wilayah WHERE code = ? AND level = 'provinsi'").get(province_code)) {
    throw new ApiError(404, 'not_found', 'no province has that code');
  }
  if (!db.prepare('SELECT 1 FROM wages_ump WHERE year = ? LIMIT 1').get(year)) throw new ApiError(404, 'not_found', `no UMP figures are loaded for that year; loaded years: ${years(db, 'wages_ump')}`);
  throw new ApiError(404, 'dataset_not_loaded', `wages_ump: that province is not sourced yet. ${ds.note}`);
}

export function umk(db, { year, regency_code }) {
  const ds = requireLoaded(db, 'wages_umk');
  const rows = db.prepare('SELECT regency_code, regency_name, province_code, amount_idr, source_instrument, effective_date, source_url FROM wages_umk WHERE year = ? AND regency_code = ?').all(year, regency_code);
  if (rows.length) return { year, umk: rows };
  throw new ApiError(404, 'not_found', `that kabupaten/kota is not among the kabupaten/kota with a confirmed 2026 UMK. ${ds.note}`);
}

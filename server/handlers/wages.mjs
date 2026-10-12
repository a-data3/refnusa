import { ApiError, requireLoaded } from '../core.mjs';

const years = (db, table) => db.prepare(`SELECT DISTINCT year FROM ${table} ORDER BY year`).all().map((r) => r.year).join(', ');
const UMP_COLS = 'province_code, province_name, amount_idr, source_instrument, effective_date, source_url';
const UMK_COLS = 'regency_code, regency_name, province_code, amount_idr, source_instrument, effective_date, source_url';

function checkProvince(db, province_code) {
  if (!db.prepare("SELECT 1 FROM wilayah WHERE code = ? AND level = 'provinsi'").get(province_code)) {
    throw new ApiError(404, 'not_found', 'no province has that code');
  }
}

// year omitted: the newest year loaded (for one province, the newest year that province has).
export function ump(db, { year, province_code }) {
  const ds = requireLoaded(db, 'wages_ump');
  if (year === undefined) {
    year = province_code
      ? db.prepare('SELECT MAX(year) AS y FROM wages_ump WHERE province_code = ?').get(province_code).y
      : db.prepare('SELECT MAX(year) AS y FROM wages_ump').get().y;
    if (year === null && province_code) checkProvince(db, province_code);
    if (year === null) throw new ApiError(404, 'dataset_not_loaded', `wages_ump: that province is not sourced yet. ${ds.note}`);
  }
  const rows = province_code
    ? db.prepare(`SELECT ${UMP_COLS} FROM wages_ump WHERE year = ? AND province_code = ?`).all(year, province_code)
    : db.prepare(`SELECT ${UMP_COLS} FROM wages_ump WHERE year = ? ORDER BY province_code`).all(year);
  if (rows.length) return { year, ump: rows };
  if (province_code) checkProvince(db, province_code);
  if (!db.prepare('SELECT 1 FROM wages_ump WHERE year = ? LIMIT 1').get(year)) throw new ApiError(404, 'not_found', `no UMP figures are loaded for that year; loaded years: ${years(db, 'wages_ump')}`);
  throw new ApiError(404, 'dataset_not_loaded', `wages_ump: that province is not sourced for ${year}. ${ds.note}`);
}

// Without regency_code: every kabupaten/kota with a figure for the year (optionally one province), in one answer.
function umkAll(db, { year, province_code }) {
  const scope = province_code ? ' AND province_code = ?' : '';
  const a = province_code ? [province_code] : [];
  if (province_code) checkProvince(db, province_code);
  if (year === undefined) year = db.prepare(`SELECT MAX(year) AS y FROM wages_umk WHERE 1 = 1${scope}`).get(...a).y;
  const rows = year === null ? [] : db.prepare(`SELECT ${UMK_COLS} FROM wages_umk WHERE year = ?${scope} ORDER BY regency_code`).all(year, ...a);
  if (rows.length) return { year, count: rows.length, umk: rows };
  throw new ApiError(404, 'not_found', `no UMK figures are loaded for that year${province_code ? ' and province' : ''}; loaded years: ${years(db, 'wages_umk')}`);
}

export function umk(db, { year, regency_code, province_code }) {
  const ds = requireLoaded(db, 'wages_umk');
  if (!regency_code) return umkAll(db, { year, province_code });
  if (year === undefined) year = db.prepare('SELECT MAX(year) AS y FROM wages_umk WHERE regency_code = ?').get(regency_code).y;
  const rows = year === null ? [] : db.prepare(`SELECT ${UMK_COLS} FROM wages_umk WHERE year = ? AND regency_code = ?`).all(year, regency_code);
  if (rows.length) return { year, umk: rows };
  throw new ApiError(404, 'not_found', `that kabupaten/kota has no confirmed ${year ?? ''} UMK in the data; loaded UMK years: ${years(db, 'wages_umk')}`);
}

export function umpHistory(db, { province_code }) {
  const ds = requireLoaded(db, 'wages_ump');
  if (!province_code) {
    const all = db.prepare('SELECT year, province_code, province_name, amount_idr, source_instrument, effective_date, source_url FROM wages_ump ORDER BY province_code, year').all();
    return { province_code: null, history: all };
  }
  const rows = db.prepare(`SELECT year, province_code, province_name, amount_idr, source_instrument, effective_date, source_url FROM wages_ump WHERE province_code = ? ORDER BY year`).all(province_code);
  if (rows.length) return { province_code, history: rows };
  checkProvince(db, province_code);
  throw new ApiError(404, 'dataset_not_loaded', `wages_ump: that province is not sourced yet. ${ds.note}`);
}

export function umkHistory(db, { regency_code }) {
  const ds = requireLoaded(db, 'wages_umk');
  const rows = db.prepare(`SELECT year, regency_code, regency_name, province_code, amount_idr, source_instrument, effective_date, source_url FROM wages_umk WHERE regency_code = ? ORDER BY year`).all(regency_code);
  if (rows.length) return { regency_code, history: rows };
  throw new ApiError(404, 'not_found', `that kabupaten/kota has no confirmed UMK in the data. ${ds.note}`);
}

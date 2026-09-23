import { ApiError, requireLoaded } from '../core.mjs';

const COLS = 'code, name, level, parent_code, latitude, longitude, elevation_m, utc_offset';
const tidy = (row) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null));
const source = (db) => db.prepare("SELECT source_instrument, effective_date FROM datasets WHERE dataset = 'wilayah'").get();

export function one(db, { code }) {
  requireLoaded(db, 'wilayah');
  const row = db.prepare(`SELECT ${COLS}, source_instrument, effective_date FROM wilayah WHERE code = ?`).get(code);
  if (!row) throw new ApiError(404, 'not_found', 'no region has that code');
  return tidy(row);
}

export function list(db, { level, parent_code, code }) {
  requireLoaded(db, 'wilayah');
  if (code) return { items: [one(db, { code })], ...source(db) };
  if (!parent_code) {
    if (level && level !== 'provinsi') throw new ApiError(400, 'invalid_parameter', `level ${level} needs parent_code; list the provinces first, then walk down`);
    return { items: db.prepare(`SELECT ${COLS} FROM wilayah WHERE level = 'provinsi' ORDER BY code`).all().map(tidy), ...source(db) };
  }
  if (!db.prepare('SELECT 1 FROM wilayah WHERE code = ?').get(parent_code)) throw new ApiError(404, 'not_found', 'no region has that parent_code');
  const rows = level
    ? db.prepare(`SELECT ${COLS} FROM wilayah WHERE parent_code = ? AND level = ? ORDER BY code`).all(parent_code, level)
    : db.prepare(`SELECT ${COLS} FROM wilayah WHERE parent_code = ? ORDER BY code`).all(parent_code);
  return { items: rows.map(tidy), ...source(db) };
}

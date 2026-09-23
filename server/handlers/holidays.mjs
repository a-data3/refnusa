import { ApiError, requireLoaded } from '../core.mjs';

const loadedYears = (db) => db.prepare('SELECT DISTINCT year FROM holidays ORDER BY year').all().map((r) => r.year).join(', ');
const noDecree = (db) => new ApiError(404, 'not_found', `no holiday decree is loaded for that year; loaded years: ${loadedYears(db)}`);

export function list(db, { year }) {
  requireLoaded(db, 'holidays');
  const rows = db.prepare('SELECT date, name, type, source_instrument, effective_date, source_url FROM holidays WHERE year = ? ORDER BY date, id').all(year);
  if (!rows.length) throw noDecree(db);
  return { year, source_url: rows[0].source_url, holidays: rows.map(({ source_url, ...h }) => h) };
}

// Decree days only: weekends are not listed unless the decree names them.
export function check(db, { date }) {
  requireLoaded(db, 'holidays');
  const decree = db.prepare('SELECT source_instrument, effective_date, source_url FROM holidays WHERE year = ? LIMIT 1').get(Number(date.slice(0, 4)));
  if (!decree) throw noDecree(db);
  const hits = db.prepare('SELECT name, type FROM holidays WHERE date = ? ORDER BY id').all(date);
  return {
    date,
    is_holiday: hits.length > 0,
    ...(hits.length ? { name: hits.map((h) => h.name).join('; '), type: hits[0].type } : {}),
    ...decree
  };
}

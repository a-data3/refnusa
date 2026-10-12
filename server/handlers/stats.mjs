import { ApiError, requireLoaded } from '../core.mjs';

const META = 'id, title, unit, level, source_instrument, source_url, source_files, note';
const NAME = "COALESCE(w.name, CASE s.region_code WHEN '00' THEN 'Indonesia' END)";

function indicatorOrThrow(db, id) {
  const m = db.prepare(`SELECT ${META} FROM stats_indicators WHERE id = ?`).get(id);
  if (m) return m;
  const ids = db.prepare('SELECT id FROM stats_indicators ORDER BY id').all().map((r) => r.id).join(', ');
  throw new ApiError(404, 'not_found', `no such indicator; available: ${ids}`);
}
const periodsOf = (db, id) => db.prepare('SELECT DISTINCT period FROM stats WHERE indicator = ? ORDER BY period').all(id).map((r) => r.period);

export function indicators(db) {
  requireLoaded(db, 'stats');
  const list = db.prepare(`SELECT ${META} FROM stats_indicators ORDER BY id`).all().map((m) => {
    const periods = periodsOf(db, m.id);
    const regions = db.prepare("SELECT COUNT(DISTINCT region_code) AS n FROM stats WHERE indicator = ? AND region_code <> '00'").get(m.id).n;
    const national = !!db.prepare("SELECT 1 FROM stats WHERE indicator = ? AND region_code = '00' LIMIT 1").get(m.id);
    return { ...m, first_period: periods[0], last_period: periods.at(-1), periods, regions, has_national_row: national };
  });
  return { indicators: list };
}

// One indicator, one period, every region in one call (the map's call). A bare year on a semester
// indicator resolves to the latest period in that year and the answer says which.
export function values(db, { indicator, period }) {
  requireLoaded(db, 'stats');
  const meta = indicatorOrThrow(db, indicator);
  const periods = periodsOf(db, indicator);
  let p = period ?? periods.at(-1);
  if (!periods.includes(p)) {
    const inYear = period && /^\d{4}$/.test(period) ? periods.filter((x) => x.startsWith(`${period}-`)) : [];
    if (!inYear.length) throw new ApiError(404, 'not_found', `no values for that period; available: ${periods.join(', ')}`);
    p = inYear.at(-1);
  }
  const rows = db.prepare(`SELECT s.region_code, ${NAME} AS region_name, s.value FROM stats s LEFT JOIN wilayah w ON w.code = s.region_code WHERE s.indicator = ? AND s.period = ? ORDER BY s.region_code`).all(indicator, p);
  const national = rows.find((r) => r.region_code === '00');
  const out = { indicator: meta, period: p, national: national ? national.value : null, count: rows.length - (national ? 1 : 0), values: rows.filter((r) => r.region_code !== '00') };
  if (period && period !== p) out.requested_period = period;
  return out;
}

export function series(db, { indicator, region_code }) {
  requireLoaded(db, 'stats');
  const meta = indicatorOrThrow(db, indicator);
  const rows = db.prepare(`SELECT s.period, s.value, ${NAME} AS region_name FROM stats s LEFT JOIN wilayah w ON w.code = s.region_code WHERE s.indicator = ? AND s.region_code = ? ORDER BY s.period`).all(indicator, region_code);
  if (!rows.length) {
    if (region_code !== '00' && !db.prepare('SELECT 1 FROM wilayah WHERE code = ?').get(region_code)) throw new ApiError(404, 'not_found', 'no region has that code');
    throw new ApiError(404, 'not_found', `no values for that region in this indicator (it is ${meta.level}-level${meta.level === 'provinsi' ? ', plus the national row 00' : ''})`);
  }
  return { indicator: meta, region_code, region_name: rows[0].region_name, count: rows.length, series: rows.map((r) => ({ period: r.period, value: r.value })) };
}

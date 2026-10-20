import { ApiError, requireLoaded } from '../core.mjs';

const SOURCE = { FS: 'FAOSTAT Suite of Food Security Indicators (FS), area 101 Indonesia', FBS: 'FAOSTAT Food Balances 2010- (FBS), area 101 Indonesia' };

// No series: the list of series with their periods. With a series: its values, flags as FAO publishes them.
export function indonesia(db, { series }) {
  requireLoaded(db, 'faostat_idn');
  if (!series) {
    const list = db.prepare('SELECT series AS id, source, item, element, unit, MIN(period) AS first_period, MAX(period) AS last_period, COUNT(*) AS periods FROM faostat_idn GROUP BY series ORDER BY source, series').all();
    return { publisher: 'FAO (FAOSTAT)', note: 'FAO methodology, not comparable with BPS figures. Pass series=<id> for the values.', series: list };
  }
  const rows = db.prepare('SELECT source, item, element, unit, period, value, flag FROM faostat_idn WHERE series = ? ORDER BY period').all(series);
  if (!rows.length) throw new ApiError(404, 'not_found', 'no such series; call without series for the list');
  const { source, item, element, unit } = rows[0];
  return { series, source, item, element, unit, publisher: 'FAO (FAOSTAT)', source_instrument: SOURCE[source], source_url: 'https://www.fao.org/faostat/en/#data/' + source, count: rows.length, values: rows.map((r) => ({ period: r.period, value: r.value, flag: r.flag })) };
}

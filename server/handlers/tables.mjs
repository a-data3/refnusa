import { ApiError, requireLoaded } from '../core.mjs';

// One small lookup per table: optional filters on equality, plus an optional substring on one column.
function lookup(db, { dataset, table, cols, key, filters, substring, none }) {
  requireLoaded(db, dataset);
  const where = [];
  const args = [];
  for (const [col, v] of Object.entries(filters)) if (v) { where.push(`${col} = ?`); args.push(v); }
  if (substring?.[1]) { where.push(`instr(upper(${substring[0]}), upper(?)) > 0`); args.push(substring[1]); }
  const rows = db.prepare(`SELECT ${cols} FROM ${table} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id`).all(...args);
  if (!rows.length) throw new ApiError(404, 'not_found', none);
  return { [key]: rows };
}

const SRC = 'source_instrument, effective_date, source_url';

export const taxRates = (db, { category, rate_code }) => lookup(db, {
  dataset: 'tax_rates', table: 'tax_rates', key: 'rates', filters: { category, rate_code }, none: 'no rate matches that category and rate_code',
  cols: `rate_code, category, item, unit, value, conditions, location, note, ${SRC}`
});

export const ojolTariffs = (db, { zone_code }) => lookup(db, {
  dataset: 'ojol_tariffs', table: 'ojol_tariffs', key: 'zones', filters: { zone_code }, none: 'no zone has that zone_code',
  cols: `zone_code, zone, regions, per_km_lower_idr, per_km_upper_idr, min_fare_lower_idr, min_fare_upper_idr, min_fare_covers_km, location, note, ${SRC}`
});

export const zakat = (db, { category, zakat_code }) => lookup(db, {
  dataset: 'zakat', table: 'zakat', key: 'figures', filters: { category, zakat_code }, none: 'no figure matches that category and zakat_code',
  cols: `zakat_code, category, item, unit, value, conditions, note, ${SRC}`
});

export const hetPrices = (db, { commodity, region }) => lookup(db, {
  dataset: 'het_prices', table: 'het_prices', key: 'prices', filters: { commodity }, substring: ['region', region], none: 'no HET matches that commodity and region',
  cols: `het_code, commodity, region, unit, amount_idr, location, note, ${SRC}`
});

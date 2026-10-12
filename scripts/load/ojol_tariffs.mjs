import { loadRows, positiveInt } from './_rows.mjs';

export function load(db) {
  const r = loadRows(db, {
    file: 'ojol-tariffs.json', table: 'ojol_tariffs', status: 'partial',
    columns: ['zone_code', 'zone', 'regions', 'per_km_lower_idr', 'per_km_upper_idr', 'min_fare_lower_idr', 'min_fare_upper_idr', 'min_fare_covers_km', 'location', 'note', 'source_instrument', 'effective_date', 'source_url'],
    check: (row) => {
      for (const k of ['per_km_lower_idr', 'per_km_upper_idr', 'min_fare_lower_idr', 'min_fare_upper_idr', 'min_fare_covers_km']) positiveInt(row, k);
      if (row.per_km_lower_idr > row.per_km_upper_idr || row.min_fare_lower_idr > row.min_fare_upper_idr) throw new Error(`data/ojol-tariffs.json: ${row.zone_code} has a lower bound above its upper bound`);
    },
    note: 'The three zone tariffs of KP 667/2022 (7 Sep 2022), the decree that replaced KP 564/2022. Permenhub PM 1/2026 (JDIH Kemenhub, saved in sources/fix-wave2/ojol-pm1-2026) was checked: it sets licensing standards for the transport sector and does not change these zones or fares.'
  });
  delete r.rows;
  return r;
}

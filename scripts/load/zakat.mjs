import { loadRows } from './_rows.mjs';

export function load(db) {
  const r = loadRows(db, {
    file: 'zakat.json', table: 'zakat', status: 'partial',
    columns: ['zakat_code', 'category', 'item', 'unit', 'value', 'conditions', 'note', 'source_instrument', 'effective_date', 'source_url'],
    check: (row) => { if (typeof row.value !== 'number' || !(row.value > 0)) throw new Error(`data/zakat.json: ${row.zakat_code} has a bad value`); },
    note: 'BAZNAS RI figures for 2026: zakat fitrah (SK 14/2026) and the nisab and rate of zakat penghasilan dan jasa (SK 15/2026, dated 21 Feb 2026 per the BAZNAS news page), read from BAZNAS web pages; the SK texts were not located and the SK 14/2026 date is not published on the pages read. Fidyah, zakat mal nisab and regional BAZNAS figures are not loaded.'
  });
  delete r.rows;
  return r;
}

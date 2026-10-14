import { loadRows, positiveInt } from './_rows.mjs';

export function load(db) {
  const r = loadRows(db, {
    file: 'het-prices.json', table: 'het_prices', status: 'partial',
    columns: ['het_code', 'commodity', 'region', 'unit', 'amount_idr', 'location', 'note', 'source_instrument', 'effective_date', 'source_url'],
    check: (row) => positiveInt(row, 'amount_idr'),
    note: 'Beras HET medium and premium for the 8 wilayah of Perbadan Bapanas 5/2024 (16 rows; NEEDS CHECKING: Kepala Bapanas decision 299/2025, Aug 2025, is reported by the press to have replaced Perbadan 5/2024 and has not been verified from the primary document, so these rows must not be read as the current HET) and the LPG 3 kg HET of Jawa Timur (Kepgub 801/2024). Other provinces, Minyakita and fertiliser HET are not loaded.'
  });
  delete r.rows;
  return r;
}

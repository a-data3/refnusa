import { loadRows } from './_rows.mjs';

export function load(db) {
  const r = loadRows(db, {
    file: 'tax-rates.json', table: 'tax_rates', status: 'partial',
    columns: ['rate_code', 'category', 'item', 'unit', 'value', 'conditions', 'location', 'note', 'source_instrument', 'effective_date', 'source_url'],
    check: (row) => {
      if (!/^[a-z0-9_]+$/.test(row.rate_code)) throw new Error(`data/tax-rates.json: bad rate_code ${row.rate_code}`);
      if (typeof row.value !== 'number' || !(row.value > 0)) throw new Error(`data/tax-rates.json: ${row.rate_code} has a bad value`);
    },
    note: 'PPN 12% and the 11/12 DPP (PMK 131/2024, from the JDIH summary page; the PMK PDF was not read), the Bea Meterai tariff and threshold (UU 10/2020), and the domestic cukai hasil tembakau table (PMK 97/2024 Lampiran I, 20 rows read from the PDF page image). Imported-tobacco cukai (Lampiran II), other cukai goods, PPnBM and stamp-duty exemptions are not loaded.'
  });
  delete r.rows;
  return r;
}

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/bank-codes.json', import.meta.url));

export function validateRows(head, rows) {
  for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!head[k]) throw new Error(`data/bank-codes.json: missing ${k}`);
  const seen = new Set();
  for (const r of rows) {
    if (!/^\d{3}$/.test(r.bank_code ?? '')) throw new Error(`data/bank-codes.json: bad bank_code ${JSON.stringify(r.bank_code)}`);
    if (seen.has(r.bank_code)) throw new Error(`data/bank-codes.json: duplicate bank_code ${r.bank_code}`);
    seen.add(r.bank_code);
    if (!r.bank_name || /\s\d{1,2}\)\s*$/.test(r.bank_name)) throw new Error(`data/bank-codes.json: ${r.bank_code} has no clean bank_name`);
  }
}

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: '' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  validateRows(doc, doc.rows);
  const ins = db.prepare('INSERT INTO bank_codes (bank_code, bank_name, category, note, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const r of doc.rows) ins.run(r.bank_code, r.bank_name, r.category ?? null, r.note ?? null, doc.source_instrument, doc.effective_date, doc.source_url);
  return {
    status: 'loaded', row_count: doc.rows.length, source_instrument: doc.source_instrument, effective_date: doc.effective_date,
    note: 'Sheet 1 of the OJK head-office workbook (commercial and sharia banks, 105 codes). Sheet 2 of the same workbook lists code 213 as PT BANK BTPN, Tbk (2019); sheet 1 names PT BANK SMBC INDONESIA, Tbk and is the one served. The workbook shows no publication date, only the month in its title.'
  };
}

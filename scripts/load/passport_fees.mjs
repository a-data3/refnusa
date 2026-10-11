import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/passport-fees.json', import.meta.url));

export function validateRows(head, rows) {
  for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!head[k]) throw new Error(`data/passport-fees.json: missing ${k}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(head.effective_date)) throw new Error('data/passport-fees.json: effective_date must be YYYY-MM-DD');
  const seen = new Set();
  for (const r of rows) {
    if (!/^[a-z0-9_]+$/.test(r.fee_code ?? '')) throw new Error(`data/passport-fees.json: bad fee_code ${JSON.stringify(r.fee_code)}`);
    if (seen.has(r.fee_code)) throw new Error(`data/passport-fees.json: duplicate fee_code ${r.fee_code}`);
    seen.add(r.fee_code);
    if (!['passport', 'visa'].includes(r.category)) throw new Error(`data/passport-fees.json: ${r.fee_code} has a bad category`);
    if (!r.item || !r.unit || !r.location) throw new Error(`data/passport-fees.json: ${r.fee_code} lacks item, unit or location`);
    if (!Number.isInteger(r.amount_idr) || r.amount_idr < 10000 || r.amount_idr > 50000000) throw new Error(`data/passport-fees.json: implausible amount for ${r.fee_code}`);
  }
}

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: '' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  validateRows(doc, doc.rows);
  const ins = db.prepare('INSERT INTO passport_fees (fee_code, category, item, unit, amount_idr, location, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const r of doc.rows) ins.run(r.fee_code, r.category, r.item, r.unit, r.amount_idr, r.location, doc.source_instrument, doc.effective_date, doc.source_url);
  return {
    status: 'partial', row_count: doc.rows.length, source_instrument: doc.source_instrument, effective_date: doc.effective_date,
    note: 'Passport and visa kunjungan rows of the PNBP annex, read from the rendered pages of the BPK PDF. The annex has no 48-page or 24-page passport distinction and no row named visa on arrival; the other visa, residence permit and Imigrasi rows of the annex are not loaded. PP 30/2026 revokes PP 45/2024 for other categories (legal services, training, IP, facilities, civil-servant assessment), not these.'
  };
}

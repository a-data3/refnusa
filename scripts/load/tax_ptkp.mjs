import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/tax-ptkp.json', import.meta.url));

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: 'not loaded yet' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!doc[k]) throw new Error(`data/tax-ptkp.json: missing ${k}`);
  const ins = db.prepare('INSERT INTO tax_ptkp (status_code, amount_idr, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?)');
  for (const r of doc.rows) {
    if (!/^(TK|K|K\/I)\/[0-3]$/.test(r.status_code) || !Number.isInteger(r.amount_idr) || r.amount_idr <= 0) throw new Error(`data/tax-ptkp.json: bad row ${JSON.stringify(r)}`);
    ins.run(r.status_code, r.amount_idr, doc.source_instrument, doc.effective_date, doc.source_url);
  }
  return { status: 'loaded', row_count: doc.rows.length, source_instrument: doc.source_instrument, effective_date: doc.effective_date, note: `${doc.rows.length} statuses, annual amounts.` };
}

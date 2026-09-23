// Loads data/postal-codes.tsv (written by scripts/import-cahyadsn.mjs).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tsv } from './wilayah.mjs';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));

export function load(db) {
  const meta = JSON.parse(readFileSync(`${DATA}wilayah.meta.json`, 'utf8')).postal_codes;
  const ins = db.prepare('INSERT INTO postal_codes (wilayah_code, postal_code, source_instrument, effective_date) VALUES (?, ?, ?, ?)');
  let n = 0;
  for (const [code, postal] of tsv('postal-codes.tsv')) {
    if (!/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(code) || !/^\d{5}$/.test(postal)) throw new Error(`data/postal-codes.tsv: bad row ${code}`);
    ins.run(code, postal, meta.source_instrument, meta.effective_date);
    n++;
  }
  const orphans = db.prepare('SELECT COUNT(*) AS n FROM postal_codes p WHERE NOT EXISTS (SELECT 1 FROM wilayah w WHERE w.code = p.wilayah_code)').get().n;
  return { status: 'loaded', row_count: n, source_instrument: meta.source_instrument, effective_date: meta.effective_date, note: `${n} kelurahan and desa; ${orphans} without a matching wilayah code.` };
}

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const FIELDS = ['province_code', 'province_name', 'amount_idr', 'source_instrument', 'effective_date', 'source_url'];

export function load(db) {
  if (!existsSync(`${DATA}ump-2026.json`)) return { status: 'not_loaded', row_count: 0, note: 'not loaded yet' };
  const doc = JSON.parse(readFileSync(`${DATA}ump-2026.json`, 'utf8'));
  const provinces = new Map(readFileSync(`${DATA}wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).filter(([c]) => /^\d{2}$/.test(c)));
  const ins = db.prepare('INSERT INTO wages_ump (province_code, province_name, year, amount_idr, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const r of doc.rows) {
    for (const k of FIELDS) if (r[k] === undefined || r[k] === '') throw new Error(`data/ump-2026.json: ${r.province_code} lacks ${k}`);
    if (!provinces.has(r.province_code)) throw new Error(`data/ump-2026.json: unknown province ${r.province_code}`);
    // Amounts keep the sen when the decree states them (for example 2827250.9 for Rp2.827.250,90).
    if (!/^\d+(\.\d{1,2})?$/.test(String(r.amount_idr)) || r.amount_idr < 1000000 || r.amount_idr > 20000000) throw new Error(`data/ump-2026.json: implausible amount for ${r.province_code}`);
    ins.run(r.province_code, r.province_name, doc.year, r.amount_idr, r.source_instrument, r.effective_date, r.source_url);
  }
  const missing = [...provinces.keys()].filter((c) => !doc.rows.some((r) => r.province_code === c));
  return {
    status: missing.length ? 'partial' : 'loaded', row_count: doc.rows.length,
    source_instrument: 'Keputusan Gubernur per province; each row names its own', effective_date: `${doc.year}-01-01`,
    note: missing.length ? `${doc.rows.length} of 38 provinces for ${doc.year}; not yet sourced: ${missing.join(', ')}.` : `All 38 provinces for ${doc.year}.`
  };
}

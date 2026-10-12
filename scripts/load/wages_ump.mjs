import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const FIELDS = ['province_code', 'province_name', 'amount_idr', 'source_instrument', 'effective_date', 'source_url'];

// data/ump-2026.json holds the governor decrees for 2026; data/ump-history.json holds the BPS yearly
// tables for 1997 to 2026 (no 2017) and never repeats a province-year the decree file already has.
export function load(db) {
  if (!existsSync(`${DATA}ump-2026.json`)) return { status: 'not_loaded', row_count: 0, note: '' };
  const doc = JSON.parse(readFileSync(`${DATA}ump-2026.json`, 'utf8'));
  const history = existsSync(`${DATA}ump-history.json`) ? JSON.parse(readFileSync(`${DATA}ump-history.json`, 'utf8')).rows : [];
  const provinces = new Map(readFileSync(`${DATA}wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).filter(([c]) => /^\d{2}$/.test(c)));
  const ins = db.prepare('INSERT INTO wages_ump (province_code, province_name, year, amount_idr, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const put = (r, year, file) => {
    for (const k of FIELDS) if (r[k] === undefined || r[k] === '') throw new Error(`${file}: ${r.province_code} lacks ${k}`);
    if (!provinces.has(r.province_code)) throw new Error(`${file}: unknown province ${r.province_code}`);
    // Amounts keep the sen when the decree states them (for example 2827250.9 for Rp2.827.250,90).
    if (!/^\d+(\.\d{1,2})?$/.test(String(r.amount_idr)) || r.amount_idr < 100000 || r.amount_idr > 20000000) throw new Error(`${file}: implausible amount for ${r.province_code} ${year}`);
    ins.run(r.province_code, r.province_name, year, r.amount_idr, r.source_instrument, r.effective_date, r.source_url);
  };
  for (const r of doc.rows) put(r, doc.year, 'data/ump-2026.json');
  for (const r of history) put(r, r.year, 'data/ump-history.json');
  const current = new Set([...doc.rows.map((r) => r.province_code), ...history.filter((r) => r.year === doc.year).map((r) => r.province_code)]);
  const missing = [...provinces.keys()].filter((c) => !current.has(c));
  const years = [...new Set([doc.year, ...history.map((r) => r.year)])].sort((a, b) => a - b);
  return {
    status: missing.length ? 'partial' : 'loaded', row_count: current.size,
    source_instrument: 'Keputusan Gubernur per province for 2026 (each row names its own); BPS yearly tables for 1997 to 2025 and for any 2026 province without a decree on file', effective_date: `${doc.year}-01-01`,
    note: `${current.size} of 38 provinces for ${doc.year}: ${doc.rows.length} from governor decrees, ${current.size - doc.rows.length} from BPS tables${missing.length ? `; not yet sourced: ${missing.join(', ')}` : ''}. History: ${years[0]} to ${years.at(-1)}, ${years.length} years loaded (no 2017).`
  };
}

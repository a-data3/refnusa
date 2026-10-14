import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const FIELDS = ['regency_code', 'regency_name', 'province_code', 'amount_idr', 'source_instrument', 'effective_date', 'source_url'];

export function load(db) {
  if (!existsSync(`${DATA}umk-2026.json`)) return { status: 'not_loaded', row_count: 0, note: '' };
  const doc = JSON.parse(readFileSync(`${DATA}umk-2026.json`, 'utf8'));
  const regencies = new Set(readFileSync(`${DATA}wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')[0]).filter((c) => c.length === 5));
  const history = existsSync(`${DATA}umk-history.json`) ? JSON.parse(readFileSync(`${DATA}umk-history.json`, 'utf8')).rows : [];
  const ins = db.prepare('INSERT INTO wages_umk (regency_code, regency_name, province_code, year, amount_idr, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const put = (r, year, file) => {
    for (const k of FIELDS) if (r[k] === undefined || r[k] === '') throw new Error(`${file}: ${r.regency_code} lacks ${k}`);
    if (!regencies.has(r.regency_code)) throw new Error(`${file}: unknown regency ${r.regency_code}`);
    if (r.regency_code.slice(0, 2) !== r.province_code) throw new Error(`${file}: ${r.regency_code} does not belong to province ${r.province_code}`);
    // Amounts may keep the sen when the decree states them.
    if (!/^\d+(\.\d{1,2})?$/.test(String(r.amount_idr)) || r.amount_idr < 500000 || r.amount_idr > 20000000) throw new Error(`${file}: implausible amount for ${r.regency_code}`);
    ins.run(r.regency_code, r.regency_name, r.province_code, year, r.amount_idr, r.source_instrument, r.effective_date, r.source_url);
  };
  for (const r of doc.rows) put(r, doc.year, 'data/umk-2026.json');
  for (const r of history) put(r, r.year, 'data/umk-history.json');
  return {
    status: 'partial', row_count: doc.rows.length,
    source_instrument: 'Keputusan Gubernur per regency/city; each row names its own', effective_date: `${doc.year}-01-01`,
    note: history.length ? `${doc.scope} Earlier years: ${history.length} rows in data/umk-history.json, from saved governor decrees, plus regional open-data portal tables (no decree number) for Kalimantan Barat, Banten, Sumatera Selatan, Kalimantan Timur, Kalimantan Tengah and parts of Jawa Tengah.` : doc.scope
  };
}

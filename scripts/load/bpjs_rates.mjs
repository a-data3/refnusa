import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/bpjs-rates.json', import.meta.url));
const PROGRAMS = ['JHT', 'JP', 'JKK', 'JKM', 'JKP', 'JKN'];
const REQUIRED = ['program', 'component', 'payer', 'rate_percent', 'status', 'source_instrument', 'effective_date', 'source_url'];

export function validateRows(rows) {
  rows.forEach((r, i) => {
    const at = `data/bpjs-rates.json row ${i + 1}`;
    for (const k of REQUIRED) if (r[k] === undefined || r[k] === null || r[k] === '') throw new Error(`${at}: lacks ${k}`);
    if (!PROGRAMS.includes(r.program)) throw new Error(`${at}: unknown program`);
    if (typeof r.rate_percent !== 'number' || r.rate_percent <= 0 || r.rate_percent > 20) throw new Error(`${at}: implausible rate_percent`);
    if (r.wage_cap_idr != null && (!Number.isInteger(r.wage_cap_idr) || r.wage_cap_idr < 1000000 || r.wage_cap_idr > 50000000)) throw new Error(`${at}: implausible wage_cap_idr`);
    if (!['current', 'superseded'].includes(r.status)) throw new Error(`${at}: bad status`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.effective_date)) throw new Error(`${at}: effective_date must be YYYY-MM-DD`);
  });
}

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: '' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  validateRows(doc.rows);
  const ins = db.prepare('INSERT INTO bpjs_rates (program, component, payer, risk_level, rate_percent, wage_cap_idr, status, source_instrument, effective_date, source_url, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const r of doc.rows) ins.run(r.program, r.component, r.payer, r.risk_level ?? null, r.rate_percent, r.wage_cap_idr ?? null, r.status, r.source_instrument, r.effective_date, r.source_url, r.note ?? null);
  return {
    status: 'loaded', row_count: doc.rows.length,
    source_instrument: 'PP 46/2015, PP 45/2015, PP 44/2015, PP 6/2025, Perpres 64/2020 and Perpres 59/2024; each row names its own',
    effective_date: doc.rows.filter((r) => r.status === 'current').map((r) => r.effective_date).sort().at(-1),
    note: `${doc.rows.length} rate rows (JHT, JP, JKK bands, JKM, JKP, JKN). The 2026 JP wage cap is Rp10.547.400 (bpjsketenagakerjaan.go.id penerima-upah page); the same site's article 18913 says Rp10.547.000, a Rp400 difference, and no decree or circular states it. Users can override it.`
  };
}

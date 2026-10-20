// node scripts/extract-bps-umk.mjs [tablesDir]
// Reads the saved BPS WebAPI responses (default ../_local_state/sources/bps-api/umk-tables, never committed:
// the request URLs carry an API key) and writes the key-free normalised data/umk-bps-tables.csv that
// build-wage-history.mjs reads. Columns: table,regency_code,year,amount_idr. Empty and zero cells have no row.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIR = process.argv[2] ?? `${ROOT}../_local_state/sources/bps-api/umk-tables`;
const wil = readFileSync(`${ROOT}data/wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t'));
const regs = wil.filter(([c]) => /^\d{2}\.\d{2}$/.test(c));
export const TABLES = ['1200-188', '2100-427', '3300-708', '3600-491', '5300-1419', '1800-687', '3400-272'];
const KOTA = { 18: ['Bandar Lampung', 'Metro'], 34: ['Kota Yogyakarta'] };
const norm = (s) => s.toLowerCase().replace(/<\/?b>/g, '').replace(/^(kabupaten|kab\.?|kota)\s+/, '').replace(/[^a-z]/g, '');
const ALIAS = { labuanbatuutara: 'labuhanbatuutara', labuhanbatu: 'labuhanbatu' };

function map(pc, v) {
  const l = v.label.replace(/<\/?b>/g, '');
  if (pc === '33') { const m = /^(\d{4}) /.exec(l); if (m) return { code: `${m[1].slice(0, 2)}.${m[1].slice(2)}` }; }
  if (/^(Provinsi |Sumatera Utara$|Kepulauan Riau$|Nusa Tenggara Timur$|Jumlah$)/.test(l)) return { province: true };
  const kota = /^Kota /.test(l) || (pc === '12' && v.val >= 1270) || (pc === '21' && v.val >= 2170) || (KOTA[pc] ?? []).includes(l);
  const n = ALIAS[norm(l)] ?? norm(l);
  const hit = regs.filter(([k, nm]) => k.startsWith(`${pc}.`) && norm(nm) === n && /^Kota /.test(nm) === kota);
  if (hit.length !== 1) throw new Error(`cannot map ${pc} ${l}`);
  return { code: hit[0][0] };
}

const rows = [], prov = [], empty = [];
for (const t of TABLES) {
  const pc = t.slice(0, 2);
  for (const f of readdirSync(`${DIR}/${t}`).filter((n) => /^data-\d{4}-th/.test(n)).sort()) {
    const year = +f.slice(5, 9);
    const x = JSON.parse(readFileSync(`${DIR}/${t}/${f}`, 'utf8'));
    if (x.tahun[0].label !== String(year)) throw new Error(`${t}/${f}: year label ${x.tahun[0].label}`);
    for (const v of x.vervar) {
      const raw = x.datacontent[`${v.val}${x.var[0].val}${x.turvar[0].val}${x.tahun[0].val}${x.turtahun[0].val}`];
      const m = map(pc, v);
      if (m.province) { if (raw) prov.push({ t, year, amount: raw }); continue; }
      if (!raw) { empty.push({ t, year, name: v.label }); continue; }
      if (typeof raw !== "number" || !(raw > 0) || Math.round(raw * 100) !== raw * 100 && Math.abs(Math.round(raw * 100) - raw * 100) > 1e-6) throw new Error(`${t}/${f}: ${v.label} value ${raw}`);
      rows.push(`${t},${m.code},${year},${raw}`);
    }
  }
}
rows.sort();
const seen = new Set();
for (const r of rows) { const k = r.split(',').slice(0, 3).join(); if (seen.has(k)) throw new Error(`duplicate ${k}`); seen.add(k); }
writeFileSync(`${ROOT}data/umk-bps-tables.csv`, `table,regency_code,year,amount_idr\n${rows.join('\n')}\n`);
writeFileSync(`${ROOT}data/umk-bps-tables-province-rows.csv`, `table,year,amount_idr\n${prov.map((p) => `${p.t},${p.year},${p.amount}`).sort().join('\n')}\n`);
console.log(`umk-bps-tables.csv: ${rows.length} rows; ${empty.length} empty cells; ${prov.length} province/total rows`);
const by = {}; for (const e of empty) (by[`${e.t} ${e.name}`] ??= []).push(e.year);
for (const [k, y] of Object.entries(by)) console.log(`  empty ${k}: ${y.join(',')}`);

// node scripts/archive-sources.mjs [out.sqlite] [sourcesDir]
// Backup archive: every gathered wage table and raw candidate row, with the source file path, plus an
// inventory (size, sha256) of the saved source files. Default output is outside the repo:
// ../_local_state/archive/refnusa-archive.sqlite. Never commit the result.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './build-wage-history.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = process.argv[2] ?? `${ROOT}../_local_state/archive/refnusa-archive.sqlite`;
const SRC = process.argv[3] ?? `${ROOT}../_local_state/sources`;
mkdirSync(dirname(OUT), { recursive: true });
rmSync(OUT, { force: true });
const db = new DatabaseSync(OUT);
db.exec(`
CREATE TABLE source_files (path TEXT PRIMARY KEY, bytes INTEGER NOT NULL, sha256 TEXT NOT NULL);
CREATE TABLE bps_ump_raw (source_path TEXT NOT NULL, line INTEGER NOT NULL, province_as_printed TEXT NOT NULL, year INTEGER NOT NULL, amount_as_printed TEXT NOT NULL, amount_idr INTEGER);
CREATE TABLE umk_candidates_raw (source_path TEXT NOT NULL, line INTEGER NOT NULL, fields_json TEXT NOT NULL);
CREATE TABLE ump_history_shipped (province_code TEXT, province_name TEXT, year INTEGER, amount_idr REAL, source_instrument TEXT, effective_date TEXT, source_url TEXT);
CREATE TABLE ump_history_dropped (province_code TEXT, year INTEGER, amount_idr REAL, reason TEXT);
CREATE TABLE ump_2026_decree (province_code TEXT, province_name TEXT, amount_idr REAL, source_instrument TEXT, effective_date TEXT, source_url TEXT, note TEXT);
CREATE TABLE umk_history_shipped (regency_code TEXT, regency_name TEXT, province_code TEXT, year INTEGER, amount_idr REAL, source_instrument TEXT, effective_date TEXT, source_url TEXT);
CREATE TABLE umk_2026_decree (regency_code TEXT, regency_name TEXT, province_code TEXT, amount_idr REAL, source_instrument TEXT, effective_date TEXT, source_url TEXT, note TEXT);
CREATE TABLE notes (key TEXT PRIMARY KEY, value TEXT);
`);
const rel = (p) => relative(SRC, p).split(sep).join('/');
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
db.exec('BEGIN');

const fileIns = db.prepare('INSERT INTO source_files VALUES (?, ?, ?)');
for (const sub of ['wages_ump_history', 'wages_umk_history', 'ump', 'HANDOVER']) {
  let files = [];
  try { files = walk(join(SRC, sub)); } catch { /* folder absent */ }
  for (const f of files) fileIns.run(rel(f), statSync(f).size, createHash('sha256').update(readFileSync(f)).digest('hex'));
}

const bpsIns = db.prepare('INSERT INTO bps_ump_raw VALUES (?, ?, ?, ?, ?, ?)');
const bpsDir = join(SRC, 'wages_ump_history', 'bps');
for (const f of readdirSync(bpsDir).filter((n) => n.endsWith('.csv')).sort()) {
  readFileSync(join(bpsDir, f), 'utf8').split(/\r?\n/).forEach((line, i) => {
    const m = i && line.match(/^(.*?),(\d{4}),"?([^"]*)"?$/);
    if (m) bpsIns.run(rel(join(bpsDir, f)), i + 1, m[1], Number(m[2]), m[3], /^\d{1,3}(\.\d{3})+$/.test(m[3]) ? Number(m[3].replace(/\./g, '')) : null);
  });
}

const umkIns = db.prepare('INSERT INTO umk_candidates_raw VALUES (?, ?, ?)');
const umkDir = join(SRC, 'wages_umk_history');
for (const f of readdirSync(umkDir).filter((n) => /^umk-history-rows.*\.csv$/.test(n)).sort()) {
  const text = readFileSync(join(umkDir, f), 'utf8');
  const rows = parseCsv(`x\n${text.split(/\r?\n/).slice(1).join('\n')}`);
  rows.forEach((r, i) => umkIns.run(rel(join(umkDir, f)), i + 2, JSON.stringify(r)));
}

const data = (n) => JSON.parse(readFileSync(`${ROOT}data/${n}`, 'utf8'));
const put = (table, cols, rows) => { const s = db.prepare(`INSERT INTO ${table} VALUES (${cols.map(() => '?').join(',')})`); for (const r of rows) s.run(...cols.map((c) => r[c] ?? null)); };
const uh = data('ump-history.json'), kh = data('umk-history.json');
put('ump_history_shipped', ['province_code', 'province_name', 'year', 'amount_idr', 'source_instrument', 'effective_date', 'source_url'], uh.rows);
put('ump_history_dropped', ['province_code', 'year', 'amount_idr', 'reason'], uh.dropped);
put('ump_2026_decree', ['province_code', 'province_name', 'amount_idr', 'source_instrument', 'effective_date', 'source_url', 'note'], data('ump-2026.json').rows);
put('umk_history_shipped', ['regency_code', 'regency_name', 'province_code', 'year', 'amount_idr', 'source_instrument', 'effective_date', 'source_url'], kh.rows);
put('umk_2026_decree', ['regency_code', 'regency_name', 'province_code', 'amount_idr', 'source_instrument', 'effective_date', 'source_url', 'note'], data('umk-2026.json').rows);
const note = db.prepare('INSERT INTO notes VALUES (?, ?)');
note.run('built_at', new Date().toISOString());
note.run('ump_2026_disagreements', JSON.stringify(uh.disagreements));
note.run('umk_2026_disagreements', JSON.stringify(kh.disagreements));
note.run('sources_dir', SRC);
db.exec('COMMIT');
for (const t of ['source_files', 'bps_ump_raw', 'umk_candidates_raw', 'ump_history_shipped', 'ump_history_dropped', 'ump_2026_decree', 'umk_history_shipped', 'umk_2026_decree']) {
  console.log(t.padEnd(22), db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n);
}
db.close();
console.log(`wrote ${OUT}`);

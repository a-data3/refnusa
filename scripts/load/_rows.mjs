// Shared by the small tabular datasets: reads data/<file>.json, checks every row, inserts it.
// Rows carry their own source_instrument, effective_date and source_url unless `head` supplies them.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

export function loadRows(db, { file, table, columns, check, note, status = 'loaded' }) {
  const path = fileURLToPath(new URL(`../../data/${file}`, import.meta.url));
  if (!existsSync(path)) return { status: 'not_loaded', row_count: 0, note: '' };
  const doc = JSON.parse(readFileSync(path, 'utf8'));
  const keys = new Set();
  const rows = doc.rows.map((r) => {
    const row = { source_instrument: doc.source_instrument, effective_date: doc.effective_date, source_url: doc.source_url, ...r };
    for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!row[k]) throw new Error(`data/${file}: ${row[columns[0]]} lacks ${k}`);
    if (!DATE.test(row.effective_date)) throw new Error(`data/${file}: ${row[columns[0]]} has a bad effective_date`);
    if (!/^https?:\/\//.test(row.source_url)) throw new Error(`data/${file}: ${row[columns[0]]} has a bad source_url`);
    if (keys.has(row[columns[0]])) throw new Error(`data/${file}: duplicate ${row[columns[0]]}`);
    keys.add(row[columns[0]]);
    check?.(row);
    return row;
  });
  const ins = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`);
  for (const r of rows) ins.run(...columns.map((c) => r[c] ?? null));
  const dates = rows.map((r) => r.effective_date).sort();
  const sources = [...new Set(rows.map((r) => r.source_instrument))];
  return { status, row_count: rows.length, source_instrument: sources.length === 1 ? sources[0] : `${sources.length} instruments, named on each row`, effective_date: dates[dates.length - 1], note, rows };
}
export const positiveInt = (row, k) => { if (!Number.isInteger(row[k]) || row[k] <= 0) throw new Error(`${k} must be a positive integer`); };

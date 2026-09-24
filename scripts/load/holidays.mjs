// Loads data/holidays-<year>.json, one file per SKB 3 Menteri decree, into the holidays table.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const TYPES = ['libur_nasional', 'cuti_bersama'];
const realDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export function load(db) {
  const files = readdirSync(DATA).filter((f) => /^holidays-\d{4}\.json$/.test(f)).sort();
  const ins = db.prepare('INSERT INTO holidays (date, name, type, year, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?)');
  let rows = 0;
  let latest = null;
  for (const f of files) {
    const doc = JSON.parse(readFileSync(DATA + f, 'utf8'));
    for (const k of ['year', 'source_instrument', 'effective_date', 'source_url']) {
      if (!doc[k]) throw new Error(`data/${f}: missing ${k}`);
    }
    if (!Array.isArray(doc.rows) || !doc.rows.length) throw new Error(`data/${f}: no rows`);
    for (const r of doc.rows) {
      if (!realDate(r.date) || !r.date.startsWith(`${doc.year}-`) || !r.name || !TYPES.includes(r.type)) {
        throw new Error(`data/${f}: bad row ${JSON.stringify(r)}`);
      }
      ins.run(r.date, r.name, r.type, doc.year, doc.source_instrument, doc.effective_date, doc.source_url);
      rows++;
    }
    latest = doc;
  }
  if (!latest) return { status: 'not_loaded', row_count: 0, note: '' };
  const years = files.map((f) => f.slice(9, 13)).join(', ');
  // With one file its own decree is the whole story; with more, no single decree covers every row.
  const source_instrument = files.length > 1 ? 'SKB 3 Menteri, one decree per year; each row names its own' : latest.source_instrument;
  return { status: 'loaded', row_count: rows, source_instrument, effective_date: latest.effective_date, note: `Years loaded: ${years}.` };
}

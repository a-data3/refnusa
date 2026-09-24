// Loads data/plate-prefixes.json when scout task D5 found a primary source; otherwise not loaded.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/plate-prefixes.json', import.meta.url));

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: 'No primary source found yet; the validator checks the format only.' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!doc[k]) throw new Error(`data/plate-prefixes.json: missing ${k}`);
  const ins = db.prepare('INSERT INTO plate_prefixes (prefix, region_name, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?)');
  for (const r of doc.rows) {
    if (!/^[A-Z]{1,2}$/.test(r.prefix) || !r.region_name) throw new Error(`data/plate-prefixes.json: bad row ${JSON.stringify(r)}`);
    ins.run(r.prefix, r.region_name, doc.source_instrument, doc.effective_date, doc.source_url);
  }
  return { status: 'loaded', row_count: doc.rows.length, source_instrument: doc.source_instrument, effective_date: doc.effective_date, note: `${doc.rows.length} prefixes. Papua prefixes predate the 2022 province split.` };
}

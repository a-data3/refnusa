// Loads data/wilayah.tsv and data/wilayah-coords.tsv (written by scripts/import-cahyadsn.mjs).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const LEVEL = { 2: 'provinsi', 5: 'kabupaten', 8: 'kecamatan', 13: 'kelurahan' };
export const tsv = (file) => readFileSync(DATA + file, 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.replace(/\r$/, '').split('\t'));

export function load(db) {
  const meta = JSON.parse(readFileSync(`${DATA}wilayah.meta.json`, 'utf8'));
  const coords = new Map(tsv('wilayah-coords.tsv').map(([code, ...v]) => [code, v.map(Number)]));
  const ins = db.prepare('INSERT INTO wilayah (code, name, level, parent_code, latitude, longitude, elevation_m, utc_offset, source_instrument, effective_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  let n = 0;
  for (const [code, name] of tsv('wilayah.tsv')) {
    const level = LEVEL[code.length];
    if (!level || !name) throw new Error(`data/wilayah.tsv: bad row ${code}`);
    const parent = level === 'provinsi' ? null : code.slice(0, code.lastIndexOf('.'));
    ins.run(code, name, level, parent, ...(coords.get(code) ?? [null, null, null, null]), meta.wilayah.source_instrument, meta.wilayah.effective_date);
    n++;
  }
  const orphans = db.prepare('SELECT COUNT(*) AS n FROM wilayah w WHERE parent_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM wilayah p WHERE p.code = w.parent_code)').get().n;
  if (orphans) throw new Error(`data/wilayah.tsv: ${orphans} rows whose parent code does not exist`);
  const missing = db.prepare("SELECT COUNT(*) AS n FROM wilayah WHERE level IN ('provinsi', 'kabupaten') AND latitude IS NULL").get().n;
  return {
    status: 'loaded', row_count: n,
    source_instrument: meta.wilayah.source_instrument, effective_date: meta.wilayah.effective_date,
    note: `${n} regions. Coordinates and UTC offsets for provinces and kabupaten/kota from ${meta.coordinates.source_instrument}; ${missing} without coordinates.`
  };
}

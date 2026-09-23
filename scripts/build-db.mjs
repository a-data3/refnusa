// node scripts/build-db.mjs -> build/refnusa.db, rebuilt from scratch on every run.
// Each dataset with a loader in scripts/load/<dataset>.mjs is loaded inside one transaction;
// a dataset without a loader is recorded as not_loaded so the API can say so honestly.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DATASETS } from '../server/datasets.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/refnusa.db`;

mkdirSync(`${ROOT}build`, { recursive: true });
for (const f of [OUT, `${OUT}-journal`]) rmSync(f, { force: true });
const db = new DatabaseSync(OUT);
db.exec(readFileSync(`${ROOT}server/schema.sql`, 'utf8'));

const record = db.prepare('INSERT INTO datasets (dataset, status, row_count, source_instrument, effective_date, note) VALUES (?, ?, ?, ?, ?, ?)');
for (const [dataset, what] of DATASETS) {
  const loader = `${ROOT}scripts/load/${dataset}.mjs`;
  let r = { status: 'not_loaded', row_count: 0, note: 'not loaded yet' };
  if (existsSync(loader)) {
    const { load } = await import(pathToFileURL(loader).href);
    db.exec('BEGIN');
    try { r = load(db); db.exec('COMMIT'); } catch (err) { db.exec('ROLLBACK'); throw err; }
  }
  record.run(dataset, r.status, r.row_count, r.source_instrument ?? null, r.effective_date ?? null, `${what}. ${r.note}`);
  console.log(`${dataset}: ${r.status} (${r.row_count} rows)`);
}

const entries = JSON.parse(readFileSync(`${ROOT}data/changelog.json`, 'utf8'));
const log = db.prepare('INSERT INTO changelog (dataset, source_instrument, effective_date, summary, recorded_at) VALUES (?, ?, ?, ?, ?)');
for (const e of entries) {
  for (const k of ['dataset', 'source_instrument', 'effective_date', 'summary', 'recorded_at']) {
    if (!e[k]) throw new Error(`data/changelog.json: an entry lacks ${k}`);
  }
  log.run(e.dataset, e.source_instrument, e.effective_date, e.summary, e.recorded_at);
}
db.exec('VACUUM');
db.close();
console.log(`wrote ${OUT}`);

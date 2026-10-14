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
for (const [dataset] of DATASETS) {
  const loader = `${ROOT}scripts/load/${dataset}.mjs`;
  let r = { status: 'not_loaded', row_count: 0, note: '' };
  if (existsSync(loader)) {
    const { load } = await import(pathToFileURL(loader).href);
    db.exec('BEGIN');
    try { r = load(db); db.exec('COMMIT'); } catch (err) { db.exec('ROLLBACK'); throw err; }
  }
  record.run(dataset, r.status, r.row_count, r.source_instrument ?? null, r.effective_date ?? null, r.note);
  console.log(`${dataset}: ${r.status} (${r.row_count} rows)`);
}

// data/catalog.json -> the catalogue columns on each datasets row. A listed file that is missing or records no retrieved date fails the build.
const catalog = JSON.parse(readFileSync(`${ROOT}data/catalog.json`, 'utf8'));
const PERIOD = {
  holidays: "SELECT MIN(year) AS a, MAX(year) AS b FROM holidays",
  wages_ump: "SELECT MIN(year) AS a, MAX(year) AS b FROM wages_ump",
  wages_umk: "SELECT MIN(year) AS a, MAX(year) AS b FROM wages_umk",
  food_prices: "SELECT (SELECT MIN(month) FROM food_prices) AS a, COALESCE((SELECT MAX(observed_on) FROM food_prices_latest), (SELECT MAX(observed_on) FROM food_prices)) AS b",
  stats: "SELECT MIN(period) AS a, MAX(period) AS b FROM stats"
};
const setCatalog = db.prepare('UPDATE datasets SET title = ?, publisher = ?, source_url = ?, source_label = ?, licence = ?, cadence = ?, cadence_note = ?, max_age_days = ?, next_expected = ?, caveat = ?, fallback = ?, catalog_path = ?, last_checked = ?, period_start = ?, period_end = ? WHERE dataset = ?');
for (const [dataset, e] of Object.entries(catalog)) {
  const dates = e.files.map((f) => {
    if (!existsSync(`${ROOT}data/${f}`)) throw new Error(`data/catalog.json: ${dataset} lists ${f}, which is missing`);
    const d = JSON.parse(readFileSync(`${ROOT}data/${f}`, 'utf8')).retrieved;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d ?? '')) throw new Error(`data/${f} records no top-level retrieved date`);
    return d;
  });
  const lastChecked = dates.length ? dates.sort().at(-1) : e.checked;
  if (!lastChecked) throw new Error(`data/catalog.json: ${dataset} has neither a file with retrieved nor a checked date`);
  const eff = db.prepare('SELECT effective_date AS d FROM datasets WHERE dataset = ?').get(dataset).d;
  const p = PERIOD[dataset] ? db.prepare(PERIOD[dataset]).get() : dataset === 'prayer_times' ? { a: null, b: null } : { a: eff, b: eff };
  setCatalog.run(e.title, e.publisher, e.source_url, e.source_label, e.licence, e.cadence, e.cadence_note, e.max_age_days, e.next_expected, e.caveat, e.fallback, `/data/${e.slug}/`, lastChecked, p.a === null ? null : String(p.a), p.b === null ? null : String(p.b), dataset);
}

const entries = JSON.parse(readFileSync(`${ROOT}data/changelog.json`, 'utf8'));
const log = db.prepare('INSERT INTO changelog (dataset, source_instrument, effective_date, summary, summary_id, recorded_at) VALUES (?, ?, ?, ?, ?, ?)');
for (const e of entries) {
  for (const k of ['dataset', 'source_instrument', 'effective_date', 'summary', 'recorded_at']) {
    if (!e[k]) throw new Error(`data/changelog.json: an entry lacks ${k}`);
  }
  log.run(e.dataset, e.source_instrument, e.effective_date, e.summary, e.summary_id ?? null, e.recorded_at);
}
db.exec('VACUUM');
db.close();
console.log(`wrote ${OUT}`);

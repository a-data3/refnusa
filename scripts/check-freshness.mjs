// node scripts/check-freshness.mjs [YYYY-MM-DD]
// PRODUCT-SPEC.md section 10. Exits 1 when a hard rule fails: no next-year holiday decree after
// 31 October, or no current-year UMP after 31 January (only once that dataset is loaded).
// Wilayah older than 12 months and tax tables older than 24 months only warn.
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const loaded = (db, name) => ['loaded', 'partial'].includes(db.prepare('SELECT status FROM datasets WHERE dataset = ?').get(name)?.status);
const months = (from, to) => (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());

export function freshness(db, today) {
  const failures = [];
  const warnings = [];
  const y = Number(today.slice(0, 4));
  const has = (table, year) => Boolean(db.prepare(`SELECT 1 FROM ${table} WHERE year = ? LIMIT 1`).get(year));

  if (!loaded(db, 'holidays')) warnings.push('holidays: not loaded');
  else if (today > `${y}-10-31` && !has('holidays', y + 1)) failures.push(`holidays: no ${y + 1} decree loaded after 31 October ${y}; load that year's SKB 3 Menteri list`);

  if (!loaded(db, 'wages_ump')) warnings.push('wages_ump: not loaded');
  else if (today > `${y}-01-31` && !has('wages_ump', y)) failures.push(`wages_ump: no ${y} figures loaded after 31 January ${y}`);

  const now = new Date(`${today}T00:00:00Z`);
  for (const [table, limit] of [['wilayah', 12], ['tax_pph21_ter', 24], ['tax_ptkp', 24]]) {
    const d = db.prepare(`SELECT MAX(effective_date) AS d FROM ${table}`).get()?.d;
    if (d && months(new Date(`${d}T00:00:00Z`), now) > limit) warnings.push(`${table}: newest effective_date ${d} is more than ${limit} months old; check for a newer instrument`);
  }
  return { failures, warnings };
}

if (import.meta.main) {
  const today = process.argv[2] ?? new Date().toISOString().slice(0, 10);
  const db = new DatabaseSync(fileURLToPath(new URL('../build/refnusa.db', import.meta.url)), { readOnly: true });
  const { failures, warnings } = freshness(db, today);
  db.close();
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const f of failures) console.error(`FAIL: ${f}`);
  process.exit(failures.length ? 1 : 0);
}

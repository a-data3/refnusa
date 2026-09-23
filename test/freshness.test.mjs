import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { freshness } from '../scripts/check-freshness.mjs';
import { ROOT } from './helpers.mjs';

function memoryDb({ holidays = [], ump = [], wilayahDate = null, taxDate = null } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(`${ROOT}server/schema.sql`, 'utf8'));
  const ds = db.prepare('INSERT INTO datasets (dataset, status, row_count, note) VALUES (?, ?, 0, ?)');
  ds.run('holidays', holidays.length ? 'loaded' : 'not_loaded', 'test');
  ds.run('wages_ump', ump.length ? 'loaded' : 'not_loaded', 'test');
  for (const y of holidays) {
    db.prepare("INSERT INTO holidays (date, name, type, year, source_instrument, effective_date, source_url) VALUES (?, 'x', 'libur_nasional', ?, 's', '2025-09-19', 'u')").run(`${y}-01-01`, y);
  }
  for (const y of ump) {
    db.prepare("INSERT INTO wages_ump (province_code, province_name, year, amount_idr, source_instrument, effective_date, source_url) VALUES ('31', 'x', ?, 1, 's', ?, 'u')").run(y, `${y}-01-01`);
  }
  if (wilayahDate) db.prepare("INSERT INTO wilayah (code, name, level, source_instrument, effective_date) VALUES ('31', 'x', 'provinsi', 's', ?)").run(wilayahDate);
  if (taxDate) db.prepare("INSERT INTO tax_ptkp (status_code, amount_idr, source_instrument, effective_date, source_url) VALUES ('TK/0', 1, 's', ?, 'u')").run(taxDate);
  return db;
}

test('holidays: next year is required only after 31 October', () => {
  assert.deepEqual(freshness(memoryDb({ holidays: [2026] }), '2026-10-31').failures, []);
  assert.match(freshness(memoryDb({ holidays: [2026] }), '2026-11-01').failures.join(), /2027/);
  assert.deepEqual(freshness(memoryDb({ holidays: [2026, 2027] }), '2026-11-01').failures, []);
});

test('UMP: the current year is required after 31 January, only once the dataset is loaded', () => {
  assert.match(freshness(memoryDb({ holidays: [2026], ump: [2025] }), '2026-02-01').failures.join(), /2026/);
  assert.deepEqual(freshness(memoryDb({ holidays: [2026], ump: [2026] }), '2026-02-01').failures, []);
  const absent = freshness(memoryDb({ holidays: [2026] }), '2026-02-01');
  assert.deepEqual(absent.failures, []);
  assert.match(absent.warnings.join(), /wages_ump: not loaded/);
});

test('wilayah older than 12 months and tax tables older than 24 months warn, never fail', () => {
  const r = freshness(memoryDb({ holidays: [2026], wilayahDate: '2025-01-01', taxDate: '2016-01-01' }), '2026-09-23');
  assert.deepEqual(r.failures, []);
  assert.match(r.warnings.join(), /wilayah/);
  assert.match(r.warnings.join(), /tax_ptkp/);
});

test('the built database passes the freshness check today', () => {
  const db = new DatabaseSync(`${ROOT}build/refnusa.db`, { readOnly: true });
  const r = freshness(db, new Date().toISOString().slice(0, 10));
  db.close();
  assert.deepEqual(r.failures, []);
});

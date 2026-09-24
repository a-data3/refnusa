import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

const doc = JSON.parse(readFileSync(`${ROOT}data/holidays-2026.json`, 'utf8'));
const listed = new Set(doc.rows.map((r) => r.date));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the 2026 decree file holds New Year as libur nasional, cuti bersama days, no duplicates', () => {
  assert.ok(doc.rows.some((r) => r.date === '2026-01-01' && r.type === 'libur_nasional'));
  assert.ok(doc.rows.some((r) => r.type === 'cuti_bersama'));
  assert.equal(new Set(doc.rows.map((r) => `${r.date} ${r.name}`)).size, doc.rows.length);
});

test('GET /v1/holidays?year=2026 returns every row, sorted, each with its decree', async () => {
  const r = await api(s.base, '/v1/holidays?year=2026');
  assert.equal(r.status, 200);
  assert.equal(r.body.year, 2026);
  assert.equal(r.body.holidays.length, doc.rows.length);
  assert.deepEqual(r.body.holidays.map((h) => h.date), r.body.holidays.map((h) => h.date).sort());
  for (const h of r.body.holidays) {
    assert.equal(h.source_instrument, doc.source_instrument);
    assert.equal(h.effective_date, doc.effective_date);
  }
});

test('a holiday and a working day both name the decree they were checked against', async () => {
  const yes = await api(s.base, '/v1/holidays/2026-01-01');
  assert.equal(yes.status, 200);
  assert.equal(yes.body.is_holiday, true);
  assert.equal(yes.body.type, 'libur_nasional');
  assert.equal(yes.body.source_instrument, doc.source_instrument);
  let day = new Date('2026-01-02T00:00:00Z');
  while (listed.has(day.toISOString().slice(0, 10))) day = new Date(day.getTime() + 86400000);
  const no = await api(s.base, `/v1/holidays/${day.toISOString().slice(0, 10)}`);
  assert.equal(no.status, 200);
  assert.equal(no.body.is_holiday, false);
  assert.equal(no.body.source_instrument, doc.source_instrument);
  assert.equal(no.body.name, undefined);
});

test('impossible dates are 400; years without a decree are 404 naming the loaded years', async () => {
  assert.equal((await api(s.base, '/v1/holidays/2026-02-30')).status, 400);
  const year = await api(s.base, '/v1/holidays?year=2031');
  assert.equal(year.status, 404);
  assert.equal(year.body.error, 'not_found');
  assert.match(year.body.message, /2026/);
  assert.equal((await api(s.base, '/v1/holidays/2031-01-01')).status, 404);
});

test('the dataset row names a generic instrument when more than one year is loaded; each holiday row keeps its own decree', async () => {
  const doc2027 = JSON.parse(readFileSync(`${ROOT}data/holidays-2027.json`, 'utf8'));
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'holidays');
  assert.equal(d.source_instrument, 'SKB 3 Menteri, one decree per year; each row names its own');
  assert.equal(d.effective_date, doc2027.effective_date);
  const row2026 = await api(s.base, '/v1/holidays/2026-01-01');
  assert.equal(row2026.body.source_instrument, doc.source_instrument);
});

test('MCP get_holidays and check_holiday mirror the REST answers', async () => {
  const list = await rpc(s.base, 'tools/call', { name: 'get_holidays', arguments: { year: 2026 } });
  assert.equal(list.body.result.structuredContent.holidays.length, doc.rows.length);
  const one = await rpc(s.base, 'tools/call', { name: 'check_holiday', arguments: { date: '2026-01-01' } });
  assert.equal(one.body.result.structuredContent.is_holiday, true);
});

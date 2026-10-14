import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

const ump = JSON.parse(readFileSync(`${ROOT}data/ump-2026.json`, 'utf8'));
const hist = JSON.parse(readFileSync(`${ROOT}data/ump-history.json`, 'utf8'));
const UMK = `${ROOT}data/umk-2026.json`;
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('every UMP row the file holds comes back with its own decree', async () => {
  const r = await api(s.base, '/v1/wages/ump?year=2026');
  assert.equal(r.status, 200);
  // the decree rows plus the BPS 2026 rows for provinces without a decree on file
  assert.equal(r.body.ump.length, ump.rows.length + hist.rows.filter((x) => x.year === 2026).length);
  for (const row of ump.rows) {
    const got = r.body.ump.find((x) => x.province_code === row.province_code);
    assert.equal(got.amount_idr, row.amount_idr, row.province_code);
    assert.equal(got.source_instrument, row.source_instrument, row.province_code);
  }
});

test('one province; a year with no figures names the loaded years', async () => {
  const code = ump.rows[0].province_code;
  const one = await api(s.base, `/v1/wages/ump?year=2026&province_code=${code}`);
  assert.equal(one.body.ump.length, 1);
  const none = await api(s.base, '/v1/wages/ump?year=2020&province_code=96');
  assert.equal(none.status, 404);
  assert.match(none.body.message, /2026/);
});

test('a province_code that is not a real province is 404 not_found, not "not sourced yet"', async () => {
  const r = await api(s.base, '/v1/wages/ump?year=2026&province_code=99');
  assert.equal(r.status, 404);
  assert.equal(r.body.error, 'not_found');
  assert.match(r.body.message, /no province has that code/);
});

test('coverage says loaded for 38 provinces, partial otherwise', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'wages_ump');
  const covered = new Set([...ump.rows.map((r) => r.province_code), ...hist.rows.filter((r) => r.year === 2026).map((r) => r.province_code)]);
  assert.equal(d.status, covered.size === 38 ? 'loaded' : 'partial');
});

test('UMK: a regency without a confirmed UMK is a 404 that names the scope', { skip: !existsSync(UMK) && 'scout task D6 found no UMK decrees' }, async () => {
  const set = JSON.parse(readFileSync(UMK, 'utf8'));
  const inside = await api(s.base, `/v1/wages/umk?year=2026&regency_code=${set.rows[0].regency_code}`);
  assert.equal(inside.body.umk[0].amount_idr, set.rows[0].amount_idr);
  const outside = await api(s.base, '/v1/wages/umk?year=2026&regency_code=94.01');
  assert.equal(outside.status, 404);
  assert.match(outside.body.message, /confirmed 2026 UMK/);
});

test('MCP get_ump', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_ump', arguments: { year: 2026, province_code: ump.rows[0].province_code } });
  assert.equal(r.body.result.structuredContent.ump[0].amount_idr, ump.rows[0].amount_idr);
});

test('UMK without regency_code lists every kabupaten/kota of the year in one answer, optionally by province', async () => {
  const all = await api(s.base, '/v1/wages/umk?year=2026');
  assert.equal(all.status, 200);
  assert.equal(all.body.count, all.body.umk.length);
  assert.ok(all.body.umk.length > 100);
  const jabar = await api(s.base, '/v1/wages/umk?year=2026&province_code=32');
  assert.ok(jabar.body.umk.length > 0 && jabar.body.umk.every((r) => r.province_code === '32'));
  assert.ok(jabar.body.umk.length < all.body.umk.length);
  assert.equal((await api(s.base, '/v1/wages/umk')).body.year, 2026);
  assert.equal((await api(s.base, '/v1/wages/umk?province_code=99')).status, 404);
  const none = await api(s.base, '/v1/wages/umk?year=2000');
  assert.equal(none.status, 404);
  assert.match(none.body.message, /loaded years: /);
});

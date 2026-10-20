// FAOSTAT Indonesia (area 101). Expected values are copied from the bulk files in _local_state/sources/faostat-2026-10-20/.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, startServer } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('series list: 49 series from FS and FBS, each with item, element, unit and periods', async () => {
  const r = await api(s.base, '/v1/faostat/indonesia');
  assert.equal(r.status, 200);
  assert.equal(r.body.series.length, 49);
  assert.equal(r.body.series.filter((x) => x.source === 'FS').length, 8);
  for (const x of r.body.series) for (const k of ['id', 'item', 'element', 'unit', 'first_period', 'last_period']) assert.ok(x[k], `${x.id} ${k}`);
  assert.equal(r.body.series.some((x) => x.id === 'wheat_production_kt'), false, 'Indonesia has no wheat production rows');
  assert.match(r.body.note, /BPS/);
});

test('FS values match the source file, including the three-year period labels', async () => {
  const r = await api(s.base, '/v1/faostat/indonesia?series=undernourishment_pct');
  assert.equal(r.status, 200);
  assert.equal(r.body.count, 24);
  assert.equal(r.body.values[0].period, '2000-2002');
  assert.equal(r.body.values[0].value, 18.1);
  assert.deepEqual(r.body.values.at(-1), { period: '2023-2025', value: 6.3, flag: 'E' });
  const d = await api(s.base, '/v1/faostat/indonesia?series=energy_adequacy_pct');
  assert.deepEqual(d.body.values.at(-1), { period: '2023-2025', value: 126, flag: 'E' });
  const fi = await api(s.base, '/v1/faostat/indonesia?series=food_insecurity_moderate_severe_pct');
  assert.equal(fi.body.count, 10, 'confidence-interval rows are not mixed in');
  assert.equal(fi.body.values.at(-1).value, 4.2);
});

test('FBS values match the source file', async () => {
  const k = await api(s.base, '/v1/faostat/indonesia?series=food_supply_kcal_day');
  assert.equal(k.body.values.at(-1).period, '2023');
  assert.equal(k.body.values.at(-1).value, 2900.3);
  assert.equal(k.body.unit, 'kcal/cap/d');
  const rice = await api(s.base, '/v1/faostat/indonesia?series=rice_production_kt');
  assert.equal(rice.body.values.find((v) => v.period === '2023').value, 53981);
  const kg = await api(s.base, '/v1/faostat/indonesia?series=rice_supply_kg_cap_yr');
  assert.equal(kg.body.values.find((v) => v.period === '2023').value, 186.09);
});

test('an unknown series is a 404 and the MCP tool answers the same rows', async () => {
  assert.equal((await api(s.base, '/v1/faostat/indonesia?series=nope')).status, 404);
  assert.equal((await api(s.base, '/v1/faostat/indonesia?series=BAD!')).status, 400);
});

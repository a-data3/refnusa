import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';
import { parseRows } from '../scripts/load/food_prices.mjs';
import { PROV } from '../scripts/fetch-pihps.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the PIHPS province map points at real wilayah provinces with the same names', () => {
  const wil = new Map(readFileSync(`${ROOT}data/wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).filter(([c]) => /^\d{2}$/.test(c)));
  assert.equal(Object.keys(PROV).length, 34);
  assert.equal(new Set(Object.values(PROV)).size, 34);
  for (const code of Object.values(PROV)) assert.ok(wil.has(code), code);
  assert.match(wil.get(PROV[13]), /Jakarta/);
  assert.equal(wil.get(PROV[12]), 'Jawa Barat');
  assert.equal(wil.get(PROV[33]), 'Papua');
});

test('commodities: ten, each with the unit and a month range', async () => {
  const r = await api(s.base, '/v1/food-prices/commodities');
  assert.equal(r.status, 200);
  assert.equal(r.body.commodities.length, 10);
  assert.equal(r.body.source, 'PIHPS Nasional, Bank Indonesia');
  assert.match(r.body.source_url, /bi\.go\.id\/hargapangan/);
  for (const c of r.body.commodities) { assert.equal(c.unit, 'Rp/kg'); assert.ok(c.first_month <= c.last_month, c.code); }
});

test('latest: one commodity in one province is a single row with period, observed_on, unit and source', async () => {
  const r = await api(s.base, '/v1/food-prices/latest?commodity=beras&province_code=31');
  assert.equal(r.status, 200);
  assert.equal(r.body.prices.length, 1);
  const p = r.body.prices[0];
  assert.equal(p.province_name, 'Daerah Khusus Ibukota Jakarta');
  assert.match(p.period, /^\d{4}-\d{2}$/);
  assert.match(p.observed_on, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(p.price_idr_per_kg > 1000 && p.price_idr_per_kg < 200000);
  assert.equal(p.unit, 'Rp/kg');
  assert.equal(r.body.unit, 'Rp/kg');
  assert.equal(r.body.source, 'PIHPS Nasional, Bank Indonesia');
});

test('latest with no filter lists every province and commodity once, newest month each', async () => {
  const r = await api(s.base, '/v1/food-prices/latest');
  const keys = r.body.prices.map((p) => `${p.province_code}|${p.commodity}`);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.length > 300 && keys.length <= 340);
});

test('series: ascending months inside from and to, observed_on within a few days of the month start', async () => {
  const r = await api(s.base, '/v1/food-prices/series?commodity=cabai_rawit&province_code=32&from=2024-01&to=2024-12');
  assert.equal(r.status, 200);
  const months = r.body.series.map((x) => x.period);
  assert.deepEqual(months, [...months].sort());
  assert.ok(months[0] >= '2024-01' && months.at(-1) <= '2024-12');
  assert.equal(r.body.count, months.length);
  for (const x of r.body.series) assert.ok(Math.abs(Date.parse(`${x.period}-01`) - Date.parse(x.observed_on)) <= 7 * 864e5, x.period);
});

test('series: the full history reaches back to 2017 for Beras in Jawa Barat', async () => {
  const r = await api(s.base, '/v1/food-prices/series?commodity=beras&province_code=32');
  assert.equal(r.body.series[0].period < '2017-09', true);
  assert.ok(r.body.series.length > 90);
});

test('errors: unknown commodity and bad month are 400 without echo; an empty range is 404; an unknown province is 404', async () => {
  const bad = await api(s.base, '/v1/food-prices/series?commodity=durian&province_code=31');
  assert.equal(bad.status, 400);
  assert.doesNotMatch(bad.body.message, /durian/);
  assert.equal((await api(s.base, '/v1/food-prices/series?commodity=beras&province_code=31&from=2026-13')).status, 400);
  assert.equal((await api(s.base, '/v1/food-prices/series?commodity=beras&province_code=31&from=2016-01&to=2016-12')).status, 404);
  assert.equal((await api(s.base, '/v1/food-prices/series?commodity=beras&province_code=99')).status, 404);
  assert.equal((await api(s.base, '/v1/food-prices/series?province_code=31')).status, 400);
});

test('coverage: partial, a month as effective date, the note says snapshot and not average', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'food_prices');
  assert.equal(d.status, 'partial');
  assert.ok(d.row_count > 30000);
  assert.match(d.effective_date, /^\d{4}-\d{2}$/);
  assert.match(d.note, /not a monthly average/);
});

test('MCP get_food_price_series', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_food_price_series', arguments: { commodity: 'gula_pasir', province_code: '35', from: '2026-01' } });
  assert.ok(r.body.result.structuredContent.series.length > 0);
});

test('the TSV loader rejects a zero price, a duplicate, an unknown province and an unknown commodity', () => {
  const prov = new Map([['31', 'DKI Jakarta']]);
  const head = 'month\tobs_date\tprovince_code\tcommodity\tprice_idr_per_kg\n';
  const ok = '2026-01\t2026-01-02\t31\t1\t15000\n';
  assert.equal(parseRows(head + ok, prov).length, 1);
  assert.throws(() => parseRows(head + '2026-01\t2026-01-02\t31\t1\t0\n', prov), /positive/);
  assert.throws(() => parseRows(head + ok + ok, prov), /duplicate/);
  assert.throws(() => parseRows(head + '2026-01\t2026-01-02\t99\t1\t15000\n', prov), /province/);
  assert.throws(() => parseRows(head + '2026-01\t2026-01-02\t31\t11\t15000\n', prov), /commodity/);
});

test('latest with month returns that month for the provinces that have it', async () => {
  const r = await api(s.base, '/v1/food-prices/latest?commodity=beras&month=2024-03');
  assert.equal(r.status, 200);
  assert.ok(r.body.prices.length > 20 && r.body.prices.every((p) => p.period === '2024-03' && p.commodity === 'beras'));
  assert.equal((await api(s.base, '/v1/food-prices/latest?commodity=beras&month=1999-01')).status, 404);
  assert.equal((await api(s.base, '/v1/food-prices/latest?month=2024-13')).status, 400);
});

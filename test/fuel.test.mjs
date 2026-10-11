import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';
import { validateRows } from '../scripts/load/fuel_prices.mjs';

const doc = JSON.parse(readFileSync(`${ROOT}data/fuel-prices.json`, 'utf8'));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the three subsidised and assigned fuels, priced as Kepmen ESDM 218.K/2022 prints them', async () => {
  const r = await api(s.base, '/v1/fuel-prices');
  assert.equal(r.status, 200);
  const by = Object.fromEntries(r.body.fuel_prices.map((f) => [f.fuel_code, f]));
  assert.equal(by.gas_oil.price_idr_per_litre, 6800);
  assert.equal(by.ron90.price_idr_per_litre, 10000);
  assert.equal(by.kerosene.price_idr_per_litre, 2500);
  assert.equal(r.body.fuel_prices.length, 3);
  for (const f of r.body.fuel_prices) {
    assert.match(f.source_instrument, /218\.K\/MG\.01\/MEM\.M\/2022/);
    assert.equal(f.effective_date, '2022-09-03');
    assert.match(f.source_url, /^https:\/\/migas\.esdm\.go\.id\//);
  }
});

test('one fuel by code; an unknown fuel is 400 and not echoed', async () => {
  const one = await api(s.base, '/v1/fuel-prices?fuel=gas_oil');
  assert.equal(one.body.fuel_prices.length, 1);
  assert.equal(one.body.fuel_prices[0].price_idr_per_litre, 6800);
  const bad = await api(s.base, '/v1/fuel-prices?fuel=pertamax9');
  assert.equal(bad.status, 400);
  assert.doesNotMatch(bad.body.message, /pertamax9/);
});

test('coverage is partial and the note says non-subsidised prices are left out and why', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'fuel_prices');
  assert.equal(d.status, 'partial');
  assert.equal(d.row_count, 3);
  assert.match(d.note, /non-subsidised/i);
  assert.match(d.note, /validity date/);
});

test('MCP get_fuel_prices', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_fuel_prices', arguments: { fuel: 'ron90' } });
  assert.equal(r.body.result.structuredContent.fuel_prices[0].price_idr_per_litre, 10000);
});

test('the loader rejects a missing source, an unknown code and an implausible price', () => {
  const good = doc.rows[0];
  assert.doesNotThrow(() => validateRows(doc, [good]));
  assert.throws(() => validateRows({ ...doc, source_url: '' }, [good]), /source_url/);
  assert.throws(() => validateRows(doc, [{ ...good, fuel_code: 'x' }]), /fuel_code/);
  assert.throws(() => validateRows(doc, [{ ...good, price_idr_per_litre: 25 }]), /price/);
  assert.throws(() => validateRows(doc, [good, good]), /duplicate/);
});

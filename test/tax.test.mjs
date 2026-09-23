import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, rpc } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());
const ptkp = async (status) => (await api(s.base, `/v1/tax/ptkp?status=${encodeURIComponent(status)}`)).body;
const ter = async (category, income) => (await api(s.base, `/v1/tax/pph21-ter?category=${category}&income_idr=${income}`)).body;

test('PTKP amounts per PMK 101/PMK.010/2016', async () => {
  assert.equal((await ptkp('TK/0')).amount_idr, 54000000);
  assert.equal((await ptkp('K/0')).amount_idr, 58500000);
  assert.equal((await ptkp('k/3')).amount_idr, 72000000);
  assert.equal((await ptkp('K/I/0')).amount_idr, 112500000);
  assert.match((await ptkp('TK/0')).source_instrument, /101/);
});

test('TER brackets per PP 58/2023: the first two brackets of each category', async () => {
  assert.equal((await ter('A', 5400000)).rate_percent, 0);
  assert.equal((await ter('A', 5400001)).rate_percent, 0.25);
  assert.equal((await ter('B', 6200000)).rate_percent, 0);
  assert.equal((await ter('B', 6200001)).rate_percent, 0.25);
  assert.equal((await ter('C', 6600000)).rate_percent, 0);
  assert.equal((await ter('C', 6600001)).rate_percent, 0.25);
  const top = await ter('A', 5000000000);
  assert.equal(top.bracket.upper_idr, null);
  assert.match(top.source_instrument, /58/);
});

test('bad status and category are 400; MCP mirrors REST', async () => {
  assert.equal((await api(s.base, '/v1/tax/ptkp?status=X/9')).status, 400);
  assert.equal((await api(s.base, '/v1/tax/pph21-ter?category=D&income_idr=1')).status, 400);
  const r = await rpc(s.base, 'tools/call', { name: 'get_pph21_ter', arguments: { category: 'b', income_idr: 6200001 } });
  assert.equal(r.body.result.structuredContent.rate_percent, 0.25);
});

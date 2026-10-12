import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';
import { validateRows } from '../scripts/load/bpjs_rates.mjs';

const doc = JSON.parse(readFileSync(`${ROOT}data/bpjs-rates.json`, 'utf8'));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

const rate = (rows, program, component, payer, risk) =>
  rows.find((r) => r.program === program && r.component === component && r.payer === payer && (r.risk_level ?? null) === (risk ?? null));

test('current rates: every row names its instrument, date and URL', async () => {
  const r = await api(s.base, '/v1/bpjs-rates');
  assert.equal(r.status, 200);
  assert.equal(r.body.rates.length, doc.rows.filter((x) => x.status === 'current').length);
  for (const x of r.body.rates) for (const k of ['source_instrument', 'effective_date', 'source_url']) assert.ok(x[k], `${x.program} ${k}`);
});

test('JHT, JP and JKN shares come out as the decrees print them', async () => {
  const { rates } = (await api(s.base, '/v1/bpjs-rates')).body;
  assert.equal(rate(rates, 'JHT', 'iuran', 'employer').rate_percent, 3.7);
  assert.equal(rate(rates, 'JHT', 'iuran', 'worker').rate_percent, 2);
  assert.equal(rate(rates, 'JP', 'iuran', 'employer').rate_percent, 2);
  assert.equal(rate(rates, 'JP', 'iuran', 'worker').rate_percent, 1);
  assert.equal(rate(rates, 'JKM', 'iuran', 'employer').rate_percent, 0.3);
  const k = rate(rates, 'JKN', 'iuran', 'employer');
  assert.equal(k.rate_percent, 4);
  assert.equal(k.wage_cap_idr, 12000000);
  assert.equal(rate(rates, 'JKN', 'iuran', 'worker').rate_percent, 1);
});

test('JKK serves the PP 6/2025 bands by default and the PP 44/2015 bands as history', async () => {
  const cur = (await api(s.base, '/v1/bpjs-rates?program=JKK')).body.rates;
  assert.deepEqual(cur.map((x) => [x.risk_level, x.rate_percent]), [['sangat_rendah', 0.1], ['rendah', 0.4], ['sedang', 0.75], ['tinggi', 1.13], ['sangat_tinggi', 1.6]]);
  assert.match(cur[0].source_instrument, /6 Tahun 2025/);
  const old = (await api(s.base, '/v1/bpjs-rates?program=JKK&status=superseded')).body.rates;
  assert.deepEqual(old.map((x) => x.rate_percent), [0.24, 0.54, 0.89, 1.27, 1.74]);
  const all = (await api(s.base, '/v1/bpjs-rates?program=JKK&status=all')).body.rates;
  assert.equal(all.length, 10);
});

test('JKP: 0.36% total of which government 0.22%, wage cap Rp5.000.000; JP wage cap Rp10.547.400', async () => {
  const { rates } = (await api(s.base, '/v1/bpjs-rates?program=JKP')).body;
  assert.equal(rate(rates, 'JKP', 'iuran', 'total').rate_percent, 0.36);
  assert.equal(rate(rates, 'JKP', 'iuran', 'total').wage_cap_idr, 5000000);
  assert.equal(rate(rates, 'JKP', 'iuran', 'government').rate_percent, 0.22);
  const jp = (await api(s.base, '/v1/bpjs-rates?program=JP')).body.rates;
  for (const x of jp) assert.equal(x.wage_cap_idr, 10547400);
});

test('coverage says loaded and the note names the JP wage cap and its variance', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'bpjs_rates');
  assert.equal(d.status, 'loaded');
  assert.match(d.note, /JP wage cap is Rp10.547.400/);
  assert.match(d.note, /10.547.000/);
  assert.equal(d.row_count, doc.rows.length);
});

test('a bad program or status is a 400 that does not echo the value', async () => {
  const r = await api(s.base, '/v1/bpjs-rates?program=ZZZ');
  assert.equal(r.status, 400);
  assert.doesNotMatch(r.body.message, /ZZZ/);
  assert.equal((await api(s.base, '/v1/bpjs-rates?status=old')).status, 400);
});

test('MCP get_bpjs_rates', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_bpjs_rates', arguments: { program: 'JHT' } });
  assert.equal(r.body.result.structuredContent.rates.length, 2);
});

test('the loader rejects a row without a source, a bad percent or a cap outside the range', () => {
  const good = doc.rows[0];
  assert.doesNotThrow(() => validateRows([good]));
  assert.throws(() => validateRows([{ ...good, source_url: '' }]), /source_url/);
  assert.throws(() => validateRows([{ ...good, rate_percent: 57 }]), /rate_percent/);
  assert.throws(() => validateRows([{ ...good, wage_cap_idr: 12.5 }]), /wage_cap_idr/);
  assert.throws(() => validateRows([{ ...good, program: 'XX' }]), /program/);
});

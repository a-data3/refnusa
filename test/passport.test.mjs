import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';
import { validateRows } from '../scripts/load/passport_fees.mjs';

const doc = JSON.parse(readFileSync(`${ROOT}data/passport-fees.json`, 'utf8'));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

const fee = (rows, code) => rows.find((r) => r.fee_code === code);

test('passport fees as PP 45/2024 Lampiran III prints them', async () => {
  const r = await api(s.base, '/v1/passport-fees?category=passport');
  assert.equal(r.status, 200);
  assert.equal(r.body.fees.length, 7);
  const want = { passport_biasa_nonelektronik_5y: 350000, passport_biasa_nonelektronik_10y: 650000, passport_biasa_elektronik_5y: 650000, passport_biasa_elektronik_10y: 950000, splp_wni: 100000, splp_asing: 150000, passport_percepatan_hari_sama: 1000000 };
  for (const [code, amount] of Object.entries(want)) assert.equal(fee(r.body.fees, code).amount_idr, amount, code);
});

test('visa kunjungan single and multiple trip rows', async () => {
  const r = await api(s.base, '/v1/passport-fees?category=visa');
  assert.equal(r.body.fees.length, 13);
  assert.equal(fee(r.body.fees, 'visa_kunjungan_7d').amount_idr, 250000);
  assert.equal(fee(r.body.fees, 'visa_kunjungan_180d').amount_idr, 2000000);
  assert.equal(fee(r.body.fees, 'visa_kunjungan_multi_1y').amount_idr, 3000000);
  assert.equal(fee(r.body.fees, 'visa_kunjungan_multi_10y').amount_idr, 15000000);
});

test('without a category every row comes back, each with its decree, date, URL and place in the annex', async () => {
  const r = await api(s.base, '/v1/passport-fees');
  assert.equal(r.body.fees.length, doc.rows.length);
  for (const f of r.body.fees) {
    assert.match(f.source_instrument, /Nomor 45 Tahun 2024/);
    assert.equal(f.effective_date, '2024-12-17');
    assert.match(f.source_url, /^https:\/\/peraturan\.bpk\.go\.id\//);
    assert.match(f.location, /Lampiran III/);
  }
});

test('one fee by code; unknown code is 404; bad category is 400 and not echoed', async () => {
  const one = await api(s.base, '/v1/passport-fees?fee_code=splp_wni');
  assert.equal(one.body.fees[0].amount_idr, 100000);
  assert.equal((await api(s.base, '/v1/passport-fees?fee_code=nope')).status, 404);
  const bad = await api(s.base, '/v1/passport-fees?category=zzcat');
  assert.equal(bad.status, 400);
  assert.doesNotMatch(bad.body.message, /zzcat/);
});

test('coverage: loaded, the note says the PP has no 48 or 24 page distinction and no visa on arrival row', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'passport_fees');
  assert.equal(d.status, 'partial');
  assert.equal(d.row_count, doc.rows.length);
  assert.match(d.note, /48/);
  assert.match(d.note, /on arrival/);
});

test('MCP get_passport_fees', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_passport_fees', arguments: { fee_code: 'passport_biasa_elektronik_10y' } });
  assert.equal(r.body.result.structuredContent.fees[0].amount_idr, 950000);
});

test('the loader rejects a missing source, a duplicate code, a bad category and an implausible amount', () => {
  const good = doc.rows[0];
  assert.doesNotThrow(() => validateRows(doc, [good]));
  assert.throws(() => validateRows({ ...doc, source_url: '' }, [good]), /source_url/);
  assert.throws(() => validateRows(doc, [good, good]), /duplicate/);
  assert.throws(() => validateRows(doc, [{ ...good, category: 'x' }]), /category/);
  assert.throws(() => validateRows(doc, [{ ...good, amount_idr: 5 }]), /amount/);
});

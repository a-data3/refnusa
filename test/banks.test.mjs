import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';
import { validateRows } from '../scripts/load/bank_codes.mjs';

const doc = JSON.parse(readFileSync(`${ROOT}data/bank-codes.json`, 'utf8'));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the OJK sheet-1 list: 105 distinct three-digit codes, every row with the source named', async () => {
  assert.equal(doc.rows.length, 105);
  assert.equal(new Set(doc.rows.map((r) => r.bank_code)).size, 105);
  const r = await api(s.base, '/v1/bank-codes');
  assert.equal(r.status, 200);
  assert.equal(r.body.banks.length, 105);
  for (const b of r.body.banks) {
    assert.match(b.bank_code, /^\d{3}$/);
    for (const k of ['bank_name', 'source_instrument', 'effective_date', 'source_url']) assert.ok(b[k], `${b.bank_code} ${k}`);
  }
});

test('one code: well-known banks come back with the names the workbook prints', async () => {
  const names = { '002': 'PT BANK RAKYAT INDONESIA (PERSERO) Tbk', '008': 'PT BANK MANDIRI (PERSERO) Tbk', '014': 'PT BANK CENTRAL ASIA Tbk', '009': 'PT BANK NEGARA INDONESIA (PERSERO) Tbk' };
  for (const [code, name] of Object.entries(names)) {
    const r = await api(s.base, `/v1/bank-codes?code=${code}`);
    assert.equal(r.body.banks.length, 1, code);
    assert.equal(r.body.banks[0].bank_name, name);
  }
});

test('code 213 is the sheet-1 name and the row says sheet 2 disagrees', async () => {
  const b = (await api(s.base, '/v1/bank-codes?code=213')).body.banks[0];
  assert.equal(b.bank_name, 'PT BANK SMBC INDONESIA, Tbk');
  assert.match(b.note, /BTPN/);
});

test('a footnote marker is not part of the name; its text is the note', async () => {
  const b = (await api(s.base, '/v1/bank-codes?code=451')).body.banks[0];
  assert.equal(b.bank_name, 'PT BANK SYARIAH INDONESIA Tbk');
  assert.match(b.note, /merger/);
});

test('name search is a case-insensitive substring; wildcard characters match nothing special', async () => {
  const r = await api(s.base, '/v1/bank-codes?name=mandiri');
  assert.ok(r.body.banks.some((b) => b.bank_code === '008'));
  assert.equal((await api(s.base, '/v1/bank-codes?name=%25')).status, 404);
});

test('unknown code is 404; a malformed code is 400 and is not echoed', async () => {
  assert.equal((await api(s.base, '/v1/bank-codes?code=999')).status, 404);
  const bad = await api(s.base, '/v1/bank-codes?code=12ab');
  assert.equal(bad.status, 400);
  assert.doesNotMatch(bad.body.message, /12ab/);
});

test('coverage: loaded, 105 rows, the date is the workbook month and the note names the 213 conflict', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'bank_codes');
  assert.equal(d.status, 'loaded');
  assert.equal(d.row_count, 105);
  assert.equal(d.effective_date, '2026-06');
  assert.match(d.note, /213/);
});

test('MCP get_bank_codes', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_bank_codes', arguments: { code: '014' } });
  assert.equal(r.body.result.structuredContent.banks[0].bank_name, 'PT BANK CENTRAL ASIA Tbk');
});

test('the loader rejects a duplicate code, a non three-digit code and a missing source', () => {
  const good = doc.rows[0];
  const head = { source_instrument: 'x', effective_date: '2026-06', source_url: 'u' };
  assert.doesNotThrow(() => validateRows(head, [good]));
  assert.throws(() => validateRows(head, [good, good]), /duplicate/);
  assert.throws(() => validateRows(head, [{ ...good, bank_code: '12' }]), /bank_code/);
  assert.throws(() => validateRows({ ...head, source_url: '' }, [good]), /source_url/);
});

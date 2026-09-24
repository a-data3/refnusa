import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseNik } from '../server/nik.mjs';
import { parsePlate } from '../server/plate.mjs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

const nikSource = JSON.parse(readFileSync(`${ROOT}data/nik-source.json`, 'utf8'));
const plateSource = JSON.parse(readFileSync(`${ROOT}data/plate-prefixes.json`, 'utf8'));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());
const nik = (value) => api(s.base, '/v1/validate/nik', { method: 'POST', body: { nik: value } });

test('parseNik reads region, sex and birth digits', () => {
  assert.deepEqual(parseNik('3171010101900001'), { format_valid: true, kecamatan_code: '31.71.01', sex: 'male', birth: { day: 1, month: 1, year_2digit: '90' } });
  assert.equal(parseNik('3171014101900001').sex, 'female');
  assert.equal(parseNik('3171014101900001').birth.day, 1);
});

test('parseNik refuses bad structure', () => {
  for (const bad of ['317101010190000', '31710101019000011', '31710101019O0001', '3171010113900001', '3171013002900001', '3171010101900000', '3171013202900001']) {
    assert.equal(parseNik(bad).format_valid, false, bad);
  }
  assert.equal(parseNik('3171012902000001').format_valid, true);
  assert.equal(parseNik('3171012902010001').format_valid, false);
});

test('POST /v1/validate/nik names the region and never returns the NIK', async () => {
  const r = await nik('3171010101900001');
  assert.equal(r.status, 200);
  assert.equal(r.body.format_valid, true);
  assert.equal(r.body.region_found, true);
  assert.equal(r.body.kecamatan, 'Gambir');
  assert.equal(r.body.kabupaten_kota, 'Kota Administrasi Jakarta Pusat');
  assert.match(r.body.source_instrument, /Kepmendagri/);
  assert.equal(r.body.structure_source, `${nikSource.source_instrument}, ${nikSource.article} (${nikSource.source_url})`);
  assert.doesNotMatch(JSON.stringify(r.body), /3171010101900001/);
});

test('region digits that match no code: format valid, region not found, not "invalid"', async () => {
  const r = await nik('9999010101900001');
  assert.equal(r.body.format_valid, true);
  assert.equal(r.body.region_found, false);
  assert.match(r.body.note, /regency split/);
});

test('the NIK never reaches the log, and GET is not a route', async () => {
  await nik('3171010101901234');
  const get = await api(s.base, '/v1/validate/nik?nik=3171010101905678');
  assert.equal(get.status, 404);
  await new Promise((ok) => setTimeout(ok, 100));
  assert.doesNotMatch(s.logs(), /3171010101901234|3171010101905678/);
});

test('plates: format first, region when the prefix table is loaded', async () => {
  assert.deepEqual(parsePlate(' b 1234  xyz '), { valid: true, plate: 'B 1234 XYZ', prefix: 'B' });
  assert.equal(parsePlate('1234 B').valid, false);
  assert.equal(parsePlate('ABC 1').valid, false);
  const r = await api(s.base, '/v1/validate/plate?plate=D%201%20AB');
  assert.equal(r.status, 200);
  assert.equal(r.body.valid, true);
  assert.equal(r.body.prefix, 'D');
  const bad = await api(s.base, '/v1/validate/plate?plate=12345');
  assert.equal(bad.body.valid, false);
  assert.doesNotMatch(JSON.stringify(bad.body), /12345/);
});

test('a loaded plate prefix names its region and the Perpol source', async () => {
  const r = await api(s.base, '/v1/validate/plate?plate=B%201234%20XYZ');
  assert.equal(r.status, 200);
  assert.match(r.body.region_name, /Daerah Khusus Ibukota Jakarta/);
  assert.equal(r.body.source_instrument, plateSource.source_instrument);
});

test('an invalid plate still names the plate_prefixes source; a valid one is unchanged', async () => {
  const bad = await api(s.base, '/v1/validate/plate?plate=12345');
  assert.equal(bad.body.valid, false);
  assert.equal(bad.body.source_instrument, plateSource.source_instrument);
  assert.equal(bad.body.effective_date, plateSource.effective_date);
  const good = await api(s.base, '/v1/validate/plate?plate=B%201234%20XYZ');
  assert.deepEqual(Object.keys(good.body).sort(), ['effective_date', 'plate', 'prefix', 'region_name', 'source_instrument', 'valid'].sort());
});

test('the plate_prefixes dataset note flags the pre-2022 Papua prefixes', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'plate_prefixes');
  assert.match(d.note, /Papua prefixes predate the 2022 province split/);
});

test('MCP validate_nik and validate_plate', async () => {
  const n = await rpc(s.base, 'tools/call', { name: 'validate_nik', arguments: { nik: '3171010101900001' } });
  assert.equal(n.body.result.structuredContent.region_found, true);
  const p = await rpc(s.base, 'tools/call', { name: 'validate_plate', arguments: { plate: 'B 1234 XYZ' } });
  assert.equal(p.body.result.structuredContent.valid, true);
});

test('MCP validate_plate on an invalid plate also names the plate_prefixes source', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'validate_plate', arguments: { plate: '12345' } });
  assert.equal(r.body.result.structuredContent.valid, false);
  assert.equal(r.body.result.structuredContent.source_instrument, plateSource.source_instrument);
  assert.equal(r.body.result.structuredContent.effective_date, plateSource.effective_date);
});

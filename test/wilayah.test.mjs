import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, rpc } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the provinces: 38, Jakarta by its full name, with the source named', async () => {
  const r = await api(s.base, '/v1/wilayah');
  assert.equal(r.status, 200);
  assert.equal(r.body.items.length, 38);
  assert.ok(r.body.items.some((i) => i.code === '31' && i.name === 'Daerah Khusus Ibukota Jakarta' && i.level === 'provinsi'));
  assert.match(r.body.source_instrument, /Kepmendagri/);
  assert.equal(r.body.effective_date, '2026-02-13');
});

test('children of a province carry coordinates and a UTC offset', async () => {
  const r = await api(s.base, '/v1/wilayah?parent_code=31');
  const pusat = r.body.items.find((i) => i.code === '31.71');
  assert.equal(pusat.name, 'Kota Administrasi Jakarta Pusat');
  assert.equal(pusat.level, 'kabupaten');
  assert.equal(pusat.utc_offset, 7);
  assert.ok(Math.abs(pusat.latitude - -6.172913) < 0.00001);
  const bali = await api(s.base, '/v1/wilayah/51.71');
  assert.equal(bali.body.utc_offset, 8);
});

test('one kelurahan by code; SQL-escaped quotes come out as one apostrophe', async () => {
  const cideng = await api(s.base, '/v1/wilayah/31.71.01.1002');
  assert.equal(cideng.status, 200);
  assert.deepEqual([cideng.body.name, cideng.body.level, cideng.body.parent_code], ['Cideng', 'kelurahan', '31.71.01']);
  assert.equal((await api(s.base, '/v1/wilayah/11.01.02.2018')).body.name, "Pasi Kuala Ba'u");
});

test('the whole kelurahan list is refused; unknown codes are 404', async () => {
  const all = await api(s.base, '/v1/wilayah?level=kelurahan');
  assert.equal(all.status, 400);
  assert.match(all.body.message, /parent_code/);
  assert.doesNotMatch(all.body.message, /kelurahan/);
  assert.equal((await api(s.base, '/v1/wilayah/99.99')).status, 404);
  assert.equal((await api(s.base, '/v1/wilayah?parent_code=99')).status, 404);
});

test('level must match the parent code\'s own child level', async () => {
  const mismatch = await api(s.base, '/v1/wilayah?level=kecamatan&parent_code=31');
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.body.error, 'invalid_parameter');
  assert.match(mismatch.body.message, /with a 2-character parent_code, level must be kabupaten/);
  const ok = await api(s.base, '/v1/wilayah?level=kabupaten&parent_code=31');
  assert.equal(ok.status, 200);
  assert.ok(ok.body.items.some((i) => i.name === 'Kota Administrasi Jakarta Pusat'));
});

test('a kelurahan-length parent_code has no children: 400, not an empty list', async () => {
  const r = await api(s.base, '/v1/wilayah?parent_code=31.71.01.1001');
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'invalid_parameter');
  assert.match(r.body.message, /no children/);
});

test('postal codes both ways', async () => {
  const one = await api(s.base, '/v1/postal-codes/31.71.01.1001');
  assert.deepEqual(one.body.postal_codes, ['10110']);
  assert.match(one.body.source_instrument, /wilayah_kodepos/);
  const back = await api(s.base, '/v1/postal-codes/reverse?code=10150');
  assert.ok(back.body.wilayah.some((w) => w.code === '31.71.01.1002' && w.name === 'Cideng'));
  assert.equal((await api(s.base, '/v1/postal-codes/31.71')).status, 400);
  assert.equal((await api(s.base, '/v1/postal-codes/reverse?code=00000')).status, 404);
});

test('MCP get_wilayah and reverse_postal_code', async () => {
  const kids = await rpc(s.base, 'tools/call', { name: 'get_wilayah', arguments: { parent_code: '31.71' } });
  assert.ok(kids.body.result.structuredContent.items.some((i) => i.code === '31.71.01' && i.name === 'Gambir'));
  const rev = await rpc(s.base, 'tools/call', { name: 'reverse_postal_code', arguments: { postal_code: '10110' } });
  assert.equal(rev.body.result.structuredContent.wilayah[0].code, '31.71.01.1001');
});

test('coverage counts match the snapshot', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets;
  assert.equal(d.find((x) => x.dataset === 'wilayah').row_count, 91599);
  assert.equal(d.find((x) => x.dataset === 'postal_codes').row_count, 83762);
});

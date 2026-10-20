import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());
const data = (f) => JSON.parse(readFileSync(`${ROOT}data/${f}`, 'utf8'));
const by = (rows, k, v) => rows.find((r) => r[k] === v);

test('KBLI: 2,710 entries, the five levels in the counts the BPS book gives', async () => {
  const counts = { kategori: 21, golongan_pokok: 88, golongan: 245, subgolongan: 567, kelompok: 1789 };
  for (const [level, n] of Object.entries(counts)) {
    const r = await api(s.base, `/v1/kbli?level=${level}&limit=200`);
    assert.equal(r.body.total, n, level);
  }
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'kbli');
  assert.equal(d.status, 'loaded');
  assert.equal(d.row_count, 2710);
});

test('KBLI lookup: a kelompok comes back with description, ancestors to the kategori and no children', async () => {
  const r = await api(s.base, '/v1/kbli/62019');
  assert.equal(r.status, 200);
  assert.equal(r.body.item.title, 'AKTIVITAS PEMROGRAMAN KOMPUTER LAINNYA');
  assert.ok(r.body.item.description.length > 20);
  assert.deepEqual(r.body.ancestors.map((a) => [a.code, a.level]), [['J', 'kategori'], ['62', 'golongan_pokok'], ['620', 'golongan'], ['6201', 'subgolongan']]);
  assert.deepEqual(r.body.children, []);
  assert.match(r.body.item.source_url, /ppid\.bps\.go\.id/);
});

test('KBLI lookup: a kategori letter (any case) lists its golongan pokok; a code that does not exist is 404', async () => {
  const r = await api(s.base, '/v1/kbli/j');
  assert.equal(r.body.item.code, 'J');
  assert.equal(r.body.ancestors.length, 0);
  assert.ok(r.body.children.length >= 5 && r.body.children.every((c) => c.level === 'golongan_pokok'));
  assert.equal((await api(s.base, '/v1/kbli/00000')).status, 404);
  const bad = await api(s.base, '/v1/kbli/6201x');
  assert.equal(bad.status, 400);
  assert.doesNotMatch(bad.body.message, /6201x/);
});

test('KBLI search: title substring and code prefix, level filter, limit; wildcard characters match nothing special', async () => {
  const t = await api(s.base, '/v1/kbli?q=pemrograman%20komputer');
  assert.ok(t.body.items.some((i) => i.code === '62019'));
  const c = await api(s.base, '/v1/kbli?q=620&level=kelompok');
  assert.ok(c.body.items.length >= 2 && c.body.items.every((i) => i.code.startsWith('620') && i.level === 'kelompok'));
  const l = await api(s.base, '/v1/kbli?level=kelompok&limit=3');
  assert.equal(l.body.returned, 3);
  assert.equal(l.body.total, 1789);
  assert.equal((await api(s.base, '/v1/kbli?q=%25')).status, 404);
  assert.equal((await api(s.base, '/v1/kbli?level=nope')).status, 400);
});

test('KBLI: titles of codes spot-checked against the BPS PDF (the verification note lists 46 more)', async () => {
  const want = { '07301': 'PERTAMBANGAN EMAS DAN PERAK', '4930': 'ANGKUTAN MELALUI SALURAN PIPA', '6910': 'AKTIVITAS HUKUM', '93124': 'KLUB TENIS LAPANGAN', '465': 'PERDAGANGAN BESAR MESIN, PERALATAN DAN PERLENGKAPANNYA', '65222': 'PERUSAHAAN PENJAMINAN ULANG SYARIAH' };
  for (const [code, title] of Object.entries(want)) assert.equal((await api(s.base, `/v1/kbli/${code}`)).body.item.title, title, code);
});

test('KBLI data file: unique codes, every parent exists one level up, no empty title or description', () => {
  const rows = data('kbli-2020.json').rows;
  const byCode = new Map(rows.map((r) => [r.code, r]));
  assert.equal(byCode.size, rows.length);
  const up = { golongan_pokok: 'kategori', golongan: 'golongan_pokok', subgolongan: 'golongan', kelompok: 'subgolongan' };
  for (const r of rows) {
    assert.ok(r.title && r.description, r.code);
    if (r.level !== 'kategori') assert.equal(byCode.get(r.parent)?.level, up[r.level], r.code);
  }
});

test('tax rates: PPN 12% with the 11/12 DPP, each row carrying decree, date and URL', async () => {
  const r = await api(s.base, '/v1/tax-rates?category=ppn');
  assert.equal(by(r.body.rates, 'rate_code', 'ppn_rate').value, 12);
  assert.equal(by(r.body.rates, 'rate_code', 'ppn_non_mewah_effective').value, 11);
  for (const x of r.body.rates) {
    assert.match(x.source_instrument, /Nomor 131 Tahun 2024/);
    assert.equal(x.effective_date, '2025-01-01');
    assert.match(x.source_url, /^https:\/\/jdih\.kemenkeu\.go\.id\//);
  }
});

test('tax rates: bea meterai Rp10.000 above Rp5.000.000, UU 10/2020', async () => {
  const r = await api(s.base, '/v1/tax-rates?category=bea_meterai');
  assert.equal(by(r.body.rates, 'rate_code', 'bea_meterai_tarif').value, 10000);
  assert.equal(by(r.body.rates, 'rate_code', 'bea_meterai_ambang_nilai').value, 5000000);
  assert.match(by(r.body.rates, 'rate_code', 'bea_meterai_tarif').source_instrument, /Nomor 10 Tahun 2020/);
});

test('tax rates: the cukai table as PMK 97/2024 Lampiran I prints it', async () => {
  const r = await api(s.base, '/v1/tax-rates?category=cukai_hasil_tembakau');
  assert.equal(r.body.rates.length, 20);
  const want = { cukai_skm_1: 1231, cukai_skm_2: 746, cukai_spm_1: 1336, cukai_spm_2: 794, cukai_skt_spt_1_di_atas_2170: 483, cukai_skt_spt_1_1555_2170: 378, cukai_skt_spt_2: 223, cukai_skt_spt_3: 122,
    cukai_sktf_sptf: 1231, cukai_klm_1: 483, cukai_klm_2: 25, cukai_tis_di_atas_275: 30, cukai_tis_180_275: 25, cukai_tis_55_180: 10, cukai_klb: 30,
    cukai_crt_di_atas_198000: 110000, cukai_crt_55000_198000: 22000, cukai_crt_22000_55000: 11000, cukai_crt_5500_22000: 1320, cukai_crt_495_5500: 275 };
  for (const [code, v] of Object.entries(want)) assert.equal(by(r.body.rates, 'rate_code', code).value, v, code);
  assert.equal(by(r.body.rates, 'rate_code', 'cukai_tis_55_180').unit, 'IDR per gram');
  assert.equal(by(r.body.rates, 'rate_code', 'cukai_skm_1').unit, 'IDR per batang');
  assert.equal((await api(s.base, '/v1/tax-rates')).body.rates.length, 24);
  assert.equal((await api(s.base, '/v1/tax-rates?rate_code=nope')).status, 404);
});

test('ojol tariffs: the three KP 667/2022 zones', async () => {
  const r = await api(s.base, '/v1/ojol-tariffs');
  assert.equal(r.body.zones.length, 3);
  const z = (c) => by(r.body.zones, 'zone_code', c);
  assert.deepEqual([z('zona_1').per_km_lower_idr, z('zona_1').per_km_upper_idr, z('zona_1').min_fare_lower_idr, z('zona_1').min_fare_upper_idr], [2000, 2500, 8000, 10000]);
  assert.deepEqual([z('zona_2').per_km_lower_idr, z('zona_2').per_km_upper_idr, z('zona_2').min_fare_lower_idr, z('zona_2').min_fare_upper_idr], [2550, 2800, 10200, 11200]);
  assert.deepEqual([z('zona_3').per_km_lower_idr, z('zona_3').per_km_upper_idr, z('zona_3').min_fare_lower_idr, z('zona_3').min_fare_upper_idr], [2300, 2750, 9200, 11000]);
  assert.match(z('zona_2').regions, /Jakarta/);
  for (const x of r.body.zones) { assert.match(x.source_instrument, /KP 667 Tahun 2022/); assert.equal(x.effective_date, '2022-09-07'); }
  assert.match(z('zona_1').note, /2026/);
  assert.equal((await api(s.base, '/v1/ojol-tariffs?zone_code=zona_9')).status, 400);
});

test('zakat 2026: fitrah and the penghasilan nisab, with the decree number on each row', async () => {
  const r = await api(s.base, '/v1/zakat');
  assert.equal(r.body.figures.length, 6);
  const f = (c) => by(r.body.figures, 'zakat_code', c);
  assert.equal(f('fitrah_uang').value, 50000);
  assert.equal(f('fitrah_beras_kg').value, 2.5);
  assert.equal(f('fitrah_beras_liter').value, 3.5);
  assert.equal(f('nisab_penghasilan_bulan').value, 7640144);
  assert.equal(f('nisab_penghasilan_tahun').value, 91681728);
  assert.equal(f('nisab_penghasilan_tahun').value, f('nisab_penghasilan_bulan').value * 12);
  assert.equal(f('kadar_penghasilan').value, 2.5);
  assert.match(f('fitrah_uang').source_instrument, /Nomor 14 Tahun 2026/);
  assert.match(f('nisab_penghasilan_bulan').source_instrument, /Nomor 15 Tahun 2026/);
  assert.equal((await api(s.base, '/v1/zakat?category=fitrah')).body.figures.length, 3);
});

test('HET: rice medium and premium per wilayah as Keputusan Kepala Bapanas 299/2025 prints them, and LPG 3 kg Jawa Timur', async () => {
  const r = await api(s.base, '/v1/het-prices');
  assert.equal(r.body.prices.length, 17);
  const want = { jawa_lampung_sumsel: [13500, 14900], sumatera_lain: [14000, 15400], bali_ntb: [13500, 14900], ntt: [14000, 15400], sulawesi: [13500, 14900], kalimantan: [14000, 15400], maluku: [15500, 15800], papua: [15500, 15800] };
  for (const [z, [med, pre]] of Object.entries(want)) {
    assert.equal(by(r.body.prices, 'het_code', `beras_medium_${z}`).amount_idr, med, z);
    assert.equal(by(r.body.prices, 'het_code', `beras_premium_${z}`).amount_idr, pre, z);
  }
  for (const p of r.body.prices.filter((x) => x.commodity.startsWith('beras'))) {
    assert.match(p.source_instrument, /Nomor 299 Tahun 2025/);
    assert.equal(p.effective_date, '2025-08-22');
  }
  const lpg = by(r.body.prices, 'het_code', 'lpg_3kg_jawa_timur');
  assert.equal(lpg.amount_idr, 18000);
  assert.match(lpg.source_instrument, /801\/KPTS\/013\/2024/);
  assert.equal(lpg.effective_date, '2024-12-24');
  const k = await api(s.base, '/v1/het-prices?commodity=beras_medium&region=kalimantan');
  assert.equal(k.body.prices.length, 1);
  assert.equal(k.body.prices[0].amount_idr, 14000);
  assert.equal((await api(s.base, '/v1/het-prices?region=%25')).status, 404);
});

test('every small-table row names a decree, an effective date and an https URL; coverage is partial with a note', async () => {
  for (const [path, key, dataset] of [['tax-rates', 'rates', 'tax_rates'], ['ojol-tariffs', 'zones', 'ojol_tariffs'], ['zakat', 'figures', 'zakat'], ['het-prices', 'prices', 'het_prices']]) {
    const r = await api(s.base, `/v1/${path}`);
    for (const x of r.body[key]) for (const k of ['source_instrument', 'effective_date', 'source_url']) assert.ok(x[k], `${path} ${k}`);
    for (const x of r.body[key]) assert.match(x.source_url, /^https:\/\//);
    const d = (await api(s.base, '/v1/datasets')).body.datasets.find((y) => y.dataset === dataset);
    assert.equal(d.status, 'partial', dataset);
    assert.equal(d.row_count, r.body[key].length, dataset);
    assert.ok(d.note.length > 40, dataset);
  }
});

test('MCP: search_kbli, get_kbli, get_tax_rates, get_ojol_tariffs, get_zakat, get_het_prices', async () => {
  const call = async (name, args) => (await rpc(s.base, 'tools/call', { name, arguments: args })).body.result.structuredContent;
  assert.ok((await call('search_kbli', { q: 'pemrograman' })).items.length >= 1);
  assert.equal((await call('get_kbli', { code: '62019' })).item.code, '62019');
  assert.equal((await call('get_tax_rates', { rate_code: 'ppn_rate' })).rates[0].value, 12);
  assert.equal((await call('get_ojol_tariffs', { zone_code: 'zona_3' })).zones[0].per_km_upper_idr, 2750);
  assert.equal((await call('get_zakat', { zakat_code: 'fitrah_uang' })).figures[0].value, 50000);
  assert.equal((await call('get_het_prices', { commodity: 'lpg_3kg' })).prices[0].amount_idr, 18000);
});

test('KBLI search also matches the description; title matches rank first', async () => {
  const r = await api(s.base, '/v1/kbli?q=perangkat%20lunak');
  assert.equal(r.status, 200);
  assert.ok(r.body.total > 0 && r.body.items.length > 0);
  const t = await api(s.base, '/v1/kbli?q=pemrograman&limit=200');
  const firstDescOnly = t.body.items.findIndex((i) => !i.title.toLowerCase().includes('pemrograman'));
  assert.ok(firstDescOnly === -1 || t.body.items.slice(firstDescOnly).every((i) => !i.title.toLowerCase().includes('pemrograman')));
});

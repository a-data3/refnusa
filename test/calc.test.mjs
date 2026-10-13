import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcNetSalary, calcBpjs, calcPph21, annualPph21, calcData, CalcError, TER_CATEGORY } from '../site/calc.js';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

const json = (f) => JSON.parse(readFileSync(`${ROOT}data/${f}`, 'utf8'));
const ter = json('tax-ter.json');
// The database copies each file's decree fields onto its rows; do the same here.
const withDoc = (doc) => doc.rows.map((r) => ({ source_instrument: doc.source_instrument, effective_date: doc.effective_date, source_url: doc.source_url, ...r }));
const data = calcData({ ter: withDoc(ter), ptkp: withDoc(json('tax-ptkp.json')), bpjs: json('bpjs-rates.json').rows });
const calc = (o) => calcNetSalary({ jkk_band: 'sangat_rendah', ...o }, data);
const line = (ls, code) => ls.find((l) => l.code === code);

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

// Penghasilan bruto = gross + JKK 0,10% + JKM 0,30% + JKN employer 4% (on up to Rp12.000.000). The TER
// percentages below were read off the printed tables in PMK 168/2023 (saved at _local_state/sources/tax).
// Each case: [name, input, bruto, TER category, TER %, PPh 21, worker BPJS total, take-home].
const CASES = [
  ['A, below the 0% line', { gross: 5_000_000, ptkp: 'TK/0' }, 5_220_000, 'A', 0, 0, 200_000, 4_800_000],
  ['A, K/0 at Rp10 juta', { gross: 10_000_000, ptkp: 'K/0' }, 10_440_000, 'A', 2.5, 261_000, 400_000, 9_339_000],
  ['B, K/2 at Rp8 juta', { gross: 8_000_000, ptkp: 'K/2' }, 8_352_000, 'B', 1, 83_520, 320_000, 7_596_480],
  ['B, TK/3 over the JKN cap', { gross: 15_000_000, ptkp: 'TK/3' }, 15_540_000, 'B', 6, 932_400, 525_474, 13_542_126],
  ['C, K/3 at Rp20 juta', { gross: 20_000_000, ptkp: 'K/3' }, 20_560_000, 'C', 8, 1_644_800, 625_474, 17_729_726],
  ['C, K/3 below the 0% line', { gross: 6_000_000, ptkp: 'K/3' }, 6_264_000, 'C', 0, 0, 240_000, 5_760_000],
  ['A, over the JKN and JP caps', { gross: 50_000_000, ptkp: 'TK/1', jp_cap: 10_000_000 }, 50_680_000, 'A', 18, 9_122_400, 1_220_000, 39_657_600]
];
for (const [name, input, bruto, category, rate, tax, worker, takeHome] of CASES) {
  test(`TER by hand: ${name}`, () => {
    const r = calc(input);
    assert.equal(r.pph21.taxable_gross_idr, bruto);
    assert.equal(r.pph21.ter_category, category);
    assert.equal(r.pph21.ter_rate_percent, rate);
    assert.equal(r.pph21.amount_idr, tax);
    assert.equal(r.worker_deductions_total_idr, worker);
    assert.equal(r.take_home_idr, takeHome);
  });
}

test('the category map in calc.js equals the one in data/tax-ter.json', () => {
  for (const [cat, statuses] of Object.entries(ter.categories)) for (const st of statuses) assert.equal(TER_CATEGORY[st], cat, st);
  assert.equal(Object.keys(TER_CATEGORY).length, Object.values(ter.categories).flat().length);
});

test('PMK 168/2023 worked example: Tuan A, bruto Rp30.080.000 in category A is 13% and Rp3.910.400', () => {
  const r = calcPph21({ bruto: 30_080_000, ptkp: 'K/0' }, data);
  assert.equal(r.ter_rate_percent, 13);
  assert.equal(r.amount_idr, 3_910_400);
});

test('BPJS caps: JKN stops at Rp12.000.000 for both sides, JP caps at the stored 2026 cap unless the user gives one', () => {
  const b = calcBpjs({ gross: 50_000_000, jkk_band: 'sangat_rendah', jp_cap: 10_000_000 }, data);
  const jknW = line(b.worker_deductions, 'JKN');
  assert.deepEqual([jknW.base_idr, jknW.capped, jknW.amount_idr], [12_000_000, true, 120_000]);
  assert.equal(line(b.employer_contributions, 'JKN').amount_idr, 480_000);
  assert.equal(line(b.worker_deductions, 'JP').amount_idr, 100_000);
  assert.equal(line(b.employer_contributions, 'JP').amount_idr, 200_000);
  assert.equal(line(b.worker_deductions, 'JHT').amount_idr, 1_000_000, 'JHT has no cap in the data');
  assert.deepEqual(b.warnings, []);
  const open = calcBpjs({ gross: 50_000_000, jkk_band: 'sangat_rendah' }, data);
  assert.equal(line(open.worker_deductions, 'JP').amount_idr, 105_474);
  assert.equal(line(open.employer_contributions, 'JP').amount_idr, 210_948);
  assert.deepEqual(open.warnings, []);
  assert.deepEqual(calcBpjs({ gross: 9_000_000, jkk_band: 'sangat_rendah' }, data).warnings, []);
});

test('BPJS: JKK follows the band, JKP is never charged to the worker, switches remove JP and JKN', () => {
  const bands = { sangat_rendah: 10_000, rendah: 40_000, sedang: 75_000, tinggi: 113_000, sangat_tinggi: 160_000 };
  for (const [band, jkk] of Object.entries(bands)) assert.equal(line(calcBpjs({ gross: 10_000_000, jkk_band: band }, data).employer_contributions, 'JKK').amount_idr, jkk, band);
  const off = calcBpjs({ gross: 10_000_000, jkk_band: 'rendah', jp: false, jkn: false }, data);
  assert.deepEqual(off.worker_deductions.map((l) => l.code), ['JHT']);
  assert.deepEqual(off.employer_contributions.map((l) => l.code), ['JHT', 'JKK', 'JKM']);
  for (const l of [...off.worker_deductions, ...off.employer_contributions]) assert.notEqual(l.code, 'JKP');
});

test('every line carries its decree and link', () => {
  const r = calc({ gross: 10_000_000, ptkp: 'K/0', month: 'december' });
  for (const l of [...r.worker_deductions, ...r.employer_contributions]) assert.match(l.source_url, /^https:\/\//, l.code);
  assert.match(r.pph21.source_url, /^https:\/\//);
  assert.match(r.pph21.december.source_instrument, /Nomor 168 Tahun 2023/);
});

test('December: the PMK 168/2023 comparison example, Tuan R (K/0, Rp10 juta) owes Rp515.000', () => {
  const d = annualPph21({ annualGross: 120_000_000, annualPension: 1_200_000, ptkpAmount: 58_500_000, paidJanNov: 11 * 200_000 });
  assert.equal(d.biaya_jabatan_idr, 6_000_000);
  assert.equal(d.pkp_idr, 54_300_000);
  assert.equal(d.annual_tax_idr, 2_715_000);
  assert.equal(d.december_tax_idr, 515_000);
});

test('December by hand: Rp5,1 juta, TK/0', () => {
  // bruto 5.100.000 + 5.100 + 15.300 + 204.000 = 5.324.400, 0% in Jan to Nov. Year: 63.892.800 less biaya jabatan
  // 3.194.640 less pension (102.000 + 51.000) x 12 = 1.836.000 = 58.862.160; less PTKP 54.000.000 = 4.862.160,
  // rounded down to 4.862.000; 5% = 243.100. Worker BPJS 102.000 + 51.000 + 51.000 = 204.000.
  const r = calc({ gross: 5_100_000, ptkp: 'TK/0', month: 'december' });
  assert.equal(r.pph21.taxable_gross_idr, 5_324_400);
  assert.equal(r.pph21.ter_tax_idr, 0);
  assert.equal(r.pph21.december.pkp_idr, 4_862_000);
  assert.equal(r.pph21.amount_idr, 243_100);
  assert.equal(r.take_home_idr, 5_100_000 - 204_000 - 243_100);
});

test('December on a high salary uses the upper Pasal 17 layers', () => {
  const d = annualPph21({ annualGross: 600_000_000, annualPension: 0, ptkpAmount: 54_000_000, paidJanNov: 0 });
  // 600.000.000 - 6.000.000 - 54.000.000 = 540.000.000: 60jt x 5% + 190jt x 15% + 250jt x 25% + 40jt x 30%
  assert.equal(d.pkp_idr, 540_000_000);
  assert.equal(d.annual_tax_idr, 3_000_000 + 28_500_000 + 62_500_000 + 12_000_000);
});

test('bad input is a CalcError', () => {
  assert.throws(() => calc({ gross: -1, ptkp: 'TK/0' }), CalcError);
  assert.throws(() => calc({ gross: 1000, ptkp: 'K/I/0' }), CalcError);
  assert.throws(() => calc({ gross: 1000, ptkp: 'TK/0', jkk_band: 'x' }), CalcError);
  assert.throws(() => calc({ gross: 1000.5, ptkp: 'TK/0' }), CalcError);
});

/* ---------- the route and the MCP tool ---------- */
const q = (o) => `/v1/calc/net-salary?${new URLSearchParams(o)}`;

test('GET /v1/calc/net-salary returns the breakdown calc.js gives for the same input', async () => {
  const r = await api(s.base, q({ gross: '10000000', ptkp: 'k/0', jkk_band: 'sangat_rendah' }));
  assert.equal(r.status, 200);
  assert.equal(r.body.take_home_idr, 9_339_000);
  assert.equal(r.body.pph21.amount_idr, 261_000);
  assert.deepEqual(r.body, JSON.parse(JSON.stringify(calc({ gross: 10_000_000, ptkp: 'K/0' }))));
  assert.equal(r.body.employer_total_cost_idr, 11_010_000);
});

test('the route honours month, jp, jkn and jp_cap', async () => {
  const dec = await api(s.base, q({ gross: '5100000', ptkp: 'TK/0', jkk_band: 'sangat_rendah', month: 'december' }));
  assert.equal(dec.body.pph21.amount_idr, 243_100);
  const capped = await api(s.base, q({ gross: '50000000', ptkp: 'TK/1', jkk_band: 'sangat_rendah', jp_cap: '10000000' }));
  assert.equal(capped.body.take_home_idr, 39_657_600);
  const off = await api(s.base, q({ gross: '10000000', ptkp: 'K/0', jkk_band: 'sangat_rendah', jp: 'false', jkn: 'false' }));
  assert.deepEqual(off.body.worker_deductions.map((l) => l.code), ['JHT']);
});

test('regency_code uses the newest UMK as the gross and says which decree it came from', async () => {
  const r = await api(s.base, q({ regency_code: '12.71', ptkp: 'TK/0', jkk_band: 'rendah' }));
  assert.equal(r.status, 200);
  assert.equal(r.body.gross_idr, 4_335_198);
  assert.equal(r.body.umk.regency_name, 'Kota Medan');
  assert.match(r.body.umk.source_url, /^https:/);
  assert.equal((await api(s.base, q({ regency_code: '12.71', gross: '1', ptkp: 'TK/0', jkk_band: 'rendah' }))).status, 400);
  assert.equal((await api(s.base, q({ regency_code: '99.99', ptkp: 'TK/0', jkk_band: 'rendah' }))).status, 404);
});

test('route errors: missing gross, bad status, bad band, bad number', async () => {
  const bad = [{ ptkp: 'TK/0', jkk_band: 'rendah' }, { gross: '1000000', ptkp: 'K/I/0', jkk_band: 'rendah' }, { gross: '1000000', ptkp: 'TK/0', jkk_band: 'x' }, { gross: '-5', ptkp: 'TK/0', jkk_band: 'rendah' }];
  for (const o of bad) {
    const r = await api(s.base, q(o));
    assert.equal(r.status, 400, JSON.stringify(o));
    assert.equal(r.body.error, 'invalid_parameter');
  }
});

test('the MCP tool calculate_net_salary answers the same as the route', async () => {
  const list = await rpc(s.base, 'tools/list', {});
  assert.ok(list.body.result.tools.some((t) => t.name === 'calculate_net_salary'));
  const r = await rpc(s.base, 'tools/call', { name: 'calculate_net_salary', arguments: { gross: 10_000_000, ptkp: 'K/0', jkk_band: 'sangat_rendah' } });
  assert.equal(r.body.result.structuredContent.take_home_idr, 9_339_000);
});

/* ---------- the pages ---------- */
for (const f of ['kalkulator-gaji.html', 'kalkulator-pph21.html', 'kalkulator-bpjs.html']) {
  test(`${f}: no inline script or style, module script from the same origin, plain copy`, () => {
    const html = readFileSync(`${ROOT}site/${f}`, 'utf8');
    assert.deepEqual([...html.matchAll(/<script([^>]*)>/g)].map((m) => /src="\/calc-ui\.js"/.test(m[1])), [true]);
    assert.doesNotMatch(html, /\sstyle=|\son\w+=/);
    assert.doesNotMatch(html, /\u2014|\p{Extended_Pictographic}/u);
    assert.equal((html.match(/<h1>/g) || []).length, 1);
    assert.match(html, /href="\/kalkulator-gaji\.html"/);
  });
}
test('the disclaimer line is in the page script and nothing else loads from outside', () => {
  const js = readFileSync(`${ROOT}site/calc-ui.js`, 'utf8');
  assert.match(js, /Perkiraan berdasarkan aturan yang berlaku; slip gaji resmi dari pemberi kerja yang menentukan\./);
  assert.doesNotMatch(js, /https?:\/\//);
});

test('jkk_band defaults to sangat_rendah when omitted', async () => {
  const a = await api(s.base, q({ gross: '10000000', ptkp: 'TK/0' }));
  const b = await api(s.base, q({ gross: '10000000', ptkp: 'TK/0', jkk_band: 'sangat_rendah' }));
  assert.equal(a.status, 200);
  assert.deepEqual(a.body, b.body);
});

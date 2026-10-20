import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, api, rpc, ROOT } from './helpers.mjs';
import { parseRows, parseLatest } from '../scripts/load/food_prices.mjs';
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
  assert.deepEqual(r.body.markets, ['tradisional', 'modern']);
  assert.match(r.body.latest_observed_on.modern, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(r.body.commodities.reduce((n, c) => n + c.items.length, 0), 21);
  const beras = r.body.commodities.find((c) => c.code === 'beras');
  assert.equal(beras.pihps_id, '1');
  assert.equal(beras.items[2].code, 'beras_medium_1');
  assert.equal(beras.items[2].pihps_id, '1_3');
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

test('latest with no filter lists the 10 groups once per province and commodity (tradisional first, else modern)', async () => {
  const r = await api(s.base, '/v1/food-prices/latest');
  const keys = r.body.prices.map((p) => `${p.province_code}|${p.commodity}`);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(new Set(r.body.prices.map((p) => p.commodity)).size, 10);
  assert.ok([...new Set(r.body.prices.map((p) => p.market))].every((m) => m === 'modern' || m === 'tradisional')); // modern only shows where a snapshot leaves a province out of tradisional
  assert.ok(keys.length > 250 && keys.length < 1100);
  // the same province-and-commodity set as the union of both markets, and tradisional wins where it exists
  const trad = new Map((await api(s.base, '/v1/food-prices/latest?market=tradisional')).body.prices.map((p) => [`${p.province_code}|${p.commodity}`, p.price_idr_per_kg]));
  const mod = (await api(s.base, '/v1/food-prices/latest?market=modern')).body.prices.map((p) => `${p.province_code}|${p.commodity}`);
  assert.equal(keys.length, new Set([...trad.keys(), ...mod]).size);
  for (const p of r.body.prices) if (trad.has(`${p.province_code}|${p.commodity}`)) assert.equal(p.market, 'tradisional');
  const b31 = await api(s.base, '/v1/food-prices/latest?commodity=beras&province_code=31');
  assert.equal(b31.body.prices[0].market, trad.has('31|beras') ? 'tradisional' : 'modern');
  assert.ok(r.body.prices.every((p) => p.observed_on <= r.body.observed_on_max));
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

test('latest: an item code in a province, per market, with the national average', async () => {
  const r = await api(s.base, '/v1/food-prices/latest?commodity=beras_medium_1&province_code=32&market=tradisional');
  assert.equal(r.status, 200);
  assert.equal(r.body.market, 'tradisional');
  assert.equal(r.body.prices.length, 1);
  assert.equal(r.body.prices[0].commodity, 'beras_medium_1');
  assert.equal(r.body.prices[0].market, 'tradisional');
  assert.equal(r.body.prices[0].observed_on, r.body.observed_on_max);
  assert.deepEqual(r.body.national.map((n) => n.market), ['tradisional']);
  assert.ok(r.body.national[0].price_idr_per_kg > 1000);
});

test('latest: each market lists provinces, and a province missing in a market answers 404 for it', async () => {
  const get = async (m) => (await api(s.base, `/v1/food-prices/latest?commodity=beras&market=${m}`)).body.prices.map((p) => p.province_code);
  const [mod, trad] = [await get('modern'), await get('tradisional')];
  assert.ok(mod.length > 10 && trad.length > 10);
  // snapshot-independent: whichever market lacks a province must say so with 404
  const miss = mod.find((c) => !trad.includes(c));
  if (miss) assert.equal((await api(s.base, `/v1/food-prices/latest?commodity=beras&province_code=${miss}&market=tradisional`)).status, 404);
  const miss2 = trad.find((c) => !mod.includes(c));
  if (miss2) assert.equal((await api(s.base, `/v1/food-prices/latest?commodity=beras&province_code=${miss2}&market=modern`)).status, 404);
});

test('latest: national rows hold the PIHPS average for each market, and province 00 is never a price row', async () => {
  const r = await api(s.base, '/v1/food-prices/latest?commodity=beras');
  assert.deepEqual(r.body.national.map((n) => n.market).sort(), ['modern', 'tradisional']);
  assert.ok(r.body.prices.every((p) => p.province_code !== '00'));
});

test('latest with month: an item code or the modern market is 404 with an explanation; a bad market is 400', async () => {
  const item = await api(s.base, '/v1/food-prices/latest?commodity=beras_medium_1&month=2024-03');
  assert.equal(item.status, 404);
  assert.match(item.body.message, /monthly series/);
  assert.equal((await api(s.base, '/v1/food-prices/latest?commodity=beras&month=2024-03&market=modern')).status, 404);
  assert.equal((await api(s.base, '/v1/food-prices/latest?commodity=beras&month=2024-03&market=tradisional')).body.market, 'tradisional');
  const bad = await api(s.base, '/v1/food-prices/latest?market=grosir');
  assert.equal(bad.status, 400);
  assert.doesNotMatch(bad.body.message, /grosir/);
  assert.equal((await api(s.base, '/v1/food-prices/series?commodity=beras_medium_1&province_code=32')).status, 400);
});

test('the snapshot loader rejects an unknown market, a zero price, a duplicate and an unknown id', () => {
  const prov = new Map([['31', 'DKI Jakarta']]);
  const head = 'observed_on\tprovince_code\tpihps_id\tmarket\tprice_idr\n';
  const ok = '2026-10-14\t31\t1_3\tmodern\t16000\n';
  assert.equal(parseLatest(head + ok + '2026-10-14\t00\t1_3\tmodern\t16400\n', prov).length, 2);
  assert.throws(() => parseLatest(head + '2026-10-14\t31\t1_3\tgrosir\t16000\n', prov), /market/);
  assert.throws(() => parseLatest(head + '2026-10-14\t31\t1_3\tmodern\t0\n', prov), /positive/);
  assert.throws(() => parseLatest(head + ok + ok, prov), /duplicate/);
  assert.throws(() => parseLatest(head + '2026-10-14\t31\t11_1\tmodern\t16000\n', prov), /commodity/);
});

// ---- the fetch CLI against a local stub of the PIHPS endpoints ----
const FIX = fileURLToPath(new URL('./fixtures/pihps/', import.meta.url));
const grid = JSON.parse(readFileSync(`${FIX}grid.json`, 'utf8'));
const MONS = { Jan: 'Jan', Feb: 'Feb', Mar: 'Mar', Apr: 'Apr', May: 'Mei', Jun: 'Jun', Jul: 'Jul', Aug: 'Agt', Sep: 'Sep', Oct: 'Okt', Nov: 'Nov', Dec: 'Des' };
function stub(mode) {
  const srv = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    res.setHeader('Content-Type', 'application/json');
    if (u.pathname.endsWith('GetCommoditiesTree')) return res.end(readFileSync(`${FIX}tree.json`));
    if (u.pathname.endsWith('GetRefPriceType')) return res.end(readFileSync(`${FIX}pricetypes.json`));
    const q = u.searchParams;
    const [mon, day, year] = q.get('tanggal').replace(',', '').split(' ');
    let ids = grid[q.get('priceType') === '2' ? 'modern' : 'tradisional'];
    if (mode.rows) ids = ids.slice(0, Math.floor(ids.length * mode.rows));
    const base = 10000 + q.get('commodity').length * 1000;
    res.end(JSON.stringify({ data: ids.map((id) => ({ ProvID: id, Provinsi: `Prov ${id} `, Tanggal: `${day} ${MONS[mon]} ${year.slice(2)}`, Nilai: base + id * 50, SemuaProvinsi: base + 500 })) }));
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}
const cli = (args, env) => new Promise((resolve) => {
  execFile(process.execPath, ['--disable-warning=ExperimentalWarning', fileURLToPath(new URL('../scripts/fetch-pihps.mjs', import.meta.url)), ...args], { env: { ...process.env, PIHPS_PACE_MS: '0', PIHPS_BACKOFF_MS: '0', ...env } }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr }));
});
const days = (d) => readdirSync(d).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f));

test('fetch-pihps --latest: exit 0 writes the snapshot, 3 on the same data, 1 with too few rows and the data untouched', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pihps-'));
  const raw = `${dir}/raw`;
  const data = `${dir}/data`;
  const srv = await stub({});
  const env = { PIHPS_BASE: `http://127.0.0.1:${srv.address().port}`, FOOD_DATA_DIR: data };
  const thin = await stub({ rows: 0.4 });
  try {
    const first = await cli([raw, '--latest'], env);
    assert.equal(first.code, 0, first.stderr);
    const tsv = readFileSync(`${data}/food-prices-latest.tsv`, 'utf8');
    const lines = tsv.trim().split('\n');
    assert.equal(lines[0], 'observed_on\tprovince_code\tpihps_id\tmarket\tprice_idr');
    assert.equal(lines.length - 1, 31 * (12 + 1) + 31 * (30 + 1));
    assert.ok(lines.some((l) => /\t00\t1_3\tmodern\t/.test(l)));
    const meta = JSON.parse(readFileSync(`${data}/food-prices.meta.json`, 'utf8'));
    assert.equal(meta.items.length, 31);
    assert.deepEqual(meta.markets, ['tradisional', 'modern']);
    assert.equal(meta.items.find((i) => i.pihps_id === '7_14').name_id, 'Cabai Merah Keriting');
    assert.equal(days(raw).length, 1);
    assert.equal(readdirSync(raw).filter((f) => f.endsWith('.part')).length, 0);

    assert.equal((await cli([raw, '--latest', '--no-fetch'], env)).code, 3);
    assert.equal((await cli([raw, '--latest'], env)).code, 3);

    const bad = await cli([raw, '--latest'], { ...env, PIHPS_BASE: `http://127.0.0.1:${thin.address().port}` });
    assert.equal(bad.code, 1);
    assert.equal(readFileSync(`${data}/food-prices-latest.tsv`, 'utf8'), tsv);
    assert.equal(readdirSync(raw).filter((f) => f.endsWith('.part')).length, 0);
  } finally { srv.close(); thin.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('fetch-pihps --latest --fetch-only keeps the raw folder and writes no data file; a dead server is exit 1', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pihps-'));
  const srv = await stub({});
  const env = { PIHPS_BASE: `http://127.0.0.1:${srv.address().port}`, FOOD_DATA_DIR: `${dir}/data` };
  try {
    assert.equal((await cli([`${dir}/raw`, '--latest', '--fetch-only'], env)).code, 0);
    assert.equal(existsSync(`${dir}/data/food-prices-latest.tsv`), false);
    assert.equal(days(`${dir}/raw`).length, 1);
  } finally { srv.close(); }
  try {
    assert.equal((await cli([`${dir}/raw2`, '--latest'], env)).code, 1);
    assert.deepEqual(days(`${dir}/raw2`), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the monthly rebuild merges raw files into the TSV: raw wins, rows without a raw file stay', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pihps-'));
  try {
    mkdirSync(`${dir}/data`); mkdirSync(`${dir}/raw`);
    writeFileSync(`${dir}/data/food-prices.tsv`, 'month\tobs_date\tprovince_code\tcommodity\tprice_idr_per_kg\n2026-01\t2026-01-02\t31\t1\t10000\n2026-02\t2026-02-02\t31\t1\t11000\n');
    writeFileSync(`${dir}/raw/1_2026-02-01.json`, JSON.stringify({ data: [{ ProvID: 13, Tanggal: '02 Feb 26', Nilai: 11500 }] }));
    const r = await cli([`${dir}/raw`, '--no-fetch'], { FOOD_DATA_DIR: `${dir}/data` });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(readFileSync(`${dir}/data/food-prices.tsv`, 'utf8').trim().split('\n').slice(1).join('|'), '2026-01\t2026-01-02\t31\t1\t10000|2026-02\t2026-02-02\t31\t1\t11500');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

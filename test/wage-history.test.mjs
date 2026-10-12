import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';
import { parseAmount } from '../scripts/build-wage-history.mjs';

const ump = JSON.parse(readFileSync(`${ROOT}data/ump-history.json`, 'utf8'));
const umk = JSON.parse(readFileSync(`${ROOT}data/umk-history.json`, 'utf8'));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('parseAmount reads dots, commas, Rp prefixes and sen', () => {
  assert.equal(parseAmount('Rp2.479.106,00'), 2479106);
  assert.equal(parseAmount('4,725,479,00'), 4725479);
  assert.equal(parseAmount('Rp. 3.451.584,95,-'), 3451584.95);
  assert.equal(parseAmount('5.999.443'), 5999443);
  assert.ok(Number.isNaN(parseAmount('12a')));
});

test('UMP history: no 2017, none before a province existed, every row sourced', () => {
  assert.ok(!ump.rows.some((r) => r.year === 2017));
  const start = { 19: 2000, 36: 2000, 75: 2000, 82: 1999, 21: 2002, 76: 2004, 92: 2003, 65: 2012, 93: 2022, 94: 2022, 95: 2022, 96: 2022 };
  for (const r of ump.rows) {
    assert.ok(r.year >= (start[r.province_code] ?? 1997), `${r.province_code} ${r.year}`);
    assert.match(r.source_instrument, /^BPS table (220|2824)/);
    assert.match(r.source_url, /^https:\/\/\S+bps\.go\.id\//);
  }
  assert.ok(!ump.rows.some((r) => r.province_code === '32' && r.year === 2016), 'Jawa Barat 2016 is not traceable');
});

test('UMP history: no province loses more than 5% from one loaded year to the next', () => {
  const by = new Map();
  for (const r of ump.rows) (by.get(r.province_code) ?? by.set(r.province_code, []).get(r.province_code)).push(r);
  for (const [code, rows] of by) {
    rows.sort((a, b) => a.year - b.year);
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i].amount_idr >= rows[i - 1].amount_idr * 0.95, `${code} ${rows[i - 1].year} to ${rows[i].year}`);
  }
});

test('/v1/wages/ump without a year returns the newest year, 38 provinces', async () => {
  const r = await api(s.base, '/v1/wages/ump');
  assert.equal(r.status, 200);
  assert.equal(r.body.year, 2026);
  assert.equal(r.body.ump.length, 38);
});

test('/v1/wages/ump?year=1997 serves the BPS figure with its table', async () => {
  const r = await api(s.base, '/v1/wages/ump?year=1997&province_code=31');
  assert.equal(r.body.ump[0].amount_idr, 172500);
  assert.match(r.body.ump[0].source_instrument, /BPS table 220/);
  const gap = await api(s.base, '/v1/wages/ump?year=2017');
  assert.equal(gap.status, 404);
});

test('/v1/wages/ump/history: oldest first, decree row for 2026, BPS before; 404 for a bad province', async () => {
  const r = await api(s.base, '/v1/wages/ump/history?province_code=31');
  assert.equal(r.status, 200);
  const years = r.body.history.map((x) => x.year);
  assert.deepEqual(years, [...years].sort((a, b) => a - b));
  assert.equal(years[0], 1997);
  assert.equal(years.at(-1), 2026);
  assert.ok(!years.includes(2017));
  assert.match(r.body.history.at(-1).source_instrument, /Keputusan Gubernur/);
  for (const h of r.body.history) for (const k of ['amount_idr', 'source_instrument', 'effective_date', 'source_url']) assert.ok(h[k], `${h.year} ${k}`);
  const young = await api(s.base, '/v1/wages/ump/history?province_code=36');
  assert.equal(young.body.history[0].year, 2000, 'Banten starts when the province did');
  assert.equal((await api(s.base, '/v1/wages/ump/history?province_code=99')).status, 404);
  assert.equal((await api(s.base, '/v1/wages/ump/history?province_code=abc')).status, 400);
});

test('/v1/wages/ump/history without province_code returns every province and year in one call', async () => {
  const all = await api(s.base, '/v1/wages/ump/history');
  assert.equal(all.status, 200);
  assert.equal(all.body.province_code, null);
  const one = (await api(s.base, '/v1/wages/ump/history?province_code=31')).body.history;
  const rows = all.body.history;
  assert.deepEqual(rows.filter((x) => x.province_code === '31'), one, 'the per-province rows are the same as the single call');
  assert.equal(new Set(rows.map((x) => x.province_code)).size, 38);
  assert.equal(rows.filter((x) => x.year === 2026).length, 38);
  assert.ok(!rows.some((x) => x.year === 2017));
  const keys = rows.map((x) => `${x.province_code}|${x.year}`);
  assert.deepEqual(keys, [...keys].sort(), 'ordered by province then year');
  const m = await rpc(s.base, 'tools/call', { name: 'get_ump_history', arguments: {} });
  assert.equal(m.body.result.structuredContent.history.length, rows.length);
});

test('UMK history: every row names a decree and a .go.id file; Jawa Tengah 2022 is complete', () => {
  assert.equal(umk.dropped.length, 0);
  for (const r of umk.rows) {
    assert.match(r.source_instrument, /Keputusan Gubernur/);
    assert.match(r.source_url, /^https:\/\/\S+\.go\.id\//);
    assert.ok(r.year >= 2022 && r.year <= 2025);
  }
  assert.equal(umk.rows.filter((r) => r.province_code === '33' && r.year === 2022).length, 35);
  assert.equal(umk.rows.find((r) => r.regency_code === '33.74' && r.year === 2022).amount_idr, 2835021.29);
});

test('/v1/wages/umk defaults to the newest year; the history route lists all years', async () => {
  const latest = await api(s.base, '/v1/wages/umk?regency_code=33.74');
  assert.equal(latest.body.year, 2026);
  const old = await api(s.base, '/v1/wages/umk?regency_code=33.74&year=2023');
  assert.equal(old.body.umk[0].amount_idr, umk.rows.find((r) => r.regency_code === '33.74' && r.year === 2023).amount_idr);
  const h = await api(s.base, '/v1/wages/umk/history?regency_code=33.74');
  assert.deepEqual(h.body.history.map((x) => x.year), [2022, 2023, 2024, 2025, 2026]);
  const bali = await api(s.base, '/v1/wages/umk/history?regency_code=51.03');
  assert.deepEqual(bali.body.history.map((x) => x.year).slice(0, 1), [2024]);
  assert.equal((await api(s.base, '/v1/wages/umk/history?regency_code=94.01')).status, 404);
  assert.equal((await api(s.base, '/v1/wages/umk?regency_code=94.01&year=2024')).status, 404);
});

test('MCP get_ump_history and get_umk_history', async () => {
  const a = await rpc(s.base, 'tools/call', { name: 'get_ump_history', arguments: { province_code: '31' } });
  assert.equal(a.body.result.structuredContent.history[0].year, 1997);
  const b = await rpc(s.base, 'tools/call', { name: 'get_umk_history', arguments: { regency_code: '33.74' } });
  assert.equal(b.body.result.structuredContent.history.length, 5);
});

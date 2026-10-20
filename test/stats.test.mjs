import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

const get = async (path) => (await api(s.base, path));

test('indicator list: 21 indicators, each with unit, level, source table, periods and a note', async () => {
  const r = await get('/v1/stats/indicators');
  assert.equal(r.status, 200);
  const list = r.body.indicators;
  assert.equal(list.length, 21);
  for (const i of list) {
    for (const k of ['id', 'title', 'unit', 'level', 'source_instrument', 'source_url', 'source_files', 'note']) assert.ok(i[k], `${i.id} ${k}`);
    assert.ok(i.periods.length > 0 && i.first_period === i.periods[0] && i.last_period === i.periods.at(-1));
  }
  const tpt = list.find((i) => i.id === 'unemployment_rate');
  assert.equal(tpt.first_period, '1986');
  assert.equal(tpt.last_period, '2026-02');
  assert.ok(!tpt.periods.includes('1995'), 'BPS offers no 1995');
  assert.equal(list.find((i) => i.id === 'hdi_regency').level, 'kabupaten');
});

test('values: a province map in one call carries every province and the national figure', async () => {
  const r = await get('/v1/stats/values?indicator=unemployment_rate&period=2026-02');
  assert.equal(r.status, 200);
  assert.equal(r.body.count, 38);
  assert.equal(r.body.values.length, 38);
  const byCode = Object.fromEntries(r.body.values.map((v) => [v.region_code, v]));
  assert.equal(byCode['11'].value, 5.88); // ACEH, saved tpt_2026.csv
  assert.equal(byCode['11'].region_name, 'Aceh');
  assert.equal(byCode['51'].value, 1.59); // BALI
  assert.equal(r.body.indicator.unit, 'percent');
});

test('values: a bare year on a semester indicator resolves to the latest period in that year and says so', async () => {
  const r = await get('/v1/stats/values?indicator=poverty_rate&period=2025');
  assert.equal(r.body.period, '2025-09');
  assert.equal(r.body.requested_period, '2025');
  const m = await get('/v1/stats/values?indicator=poverty_rate&period=2025-03');
  const pp = m.body.values.find((v) => v.region_code === '95');
  assert.equal(pp.value, 30.03); // Papua Pegunungan, March 2025
  assert.equal(m.body.national, 8.47);
});

test('values: omitting the period gives the latest; kabupaten/kota indicators return all 514', async () => {
  const r = await get('/v1/stats/values?indicator=hdi_regency');
  assert.equal(r.body.period, '2024');
  assert.equal(r.body.count, 514);
  assert.equal(r.body.national, null);
  assert.equal(r.body.values.find((v) => v.region_code === '11.09').value, 69.01); // Simeulue
  assert.equal(r.body.values.find((v) => v.region_code === '96.03').region_name, 'Kabupaten Raja Ampat');
});

test('series: one province over time; the 1995 gap and the dropped national 2018 rate are really absent', async () => {
  const r = await get('/v1/stats/series?indicator=unemployment_rate&region_code=31');
  assert.equal(r.body.region_name, 'Daerah Khusus Ibukota Jakarta');
  assert.ok(r.body.series.length > 35);
  assert.ok(!r.body.series.some((p) => p.period === '1995'));
  const nat = await get('/v1/stats/series?indicator=poverty_rate&region_code=00');
  assert.equal(nat.body.region_name, 'Indonesia');
  assert.ok(!nat.body.series.some((p) => p.period === '2018-03'), 'the saved cell holds a wrong figure');
});

test('Jakarta has no rural poverty line; urban 2026-03 Aceh matches the saved table', async () => {
  const rural = await get('/v1/stats/series?indicator=poverty_line_rural&region_code=31');
  assert.equal(rural.status, 404);
  const urban = await get('/v1/stats/values?indicator=poverty_line_urban&period=2026-03');
  assert.equal(urban.body.values.find((v) => v.region_code === '11').value, 783774);
});

test('errors: unknown indicator lists the ids; bad period and bad region code are 400/404', async () => {
  const a = await get('/v1/stats/values?indicator=nope');
  assert.equal(a.status, 404);
  assert.match(a.body.message, /unemployment_rate/);
  assert.equal((await get('/v1/stats/values?indicator=unemployment_rate&period=1995')).status, 404);
  assert.equal((await get('/v1/stats/values?indicator=unemployment_rate&period=26')).status, 400);
  assert.equal((await get('/v1/stats/series?indicator=unemployment_rate&region_code=3')).status, 400);
  assert.equal((await get('/v1/stats/series?indicator=unemployment_rate&region_code=99')).status, 404);
  assert.equal((await get('/v1/stats/series?indicator=unemployment_rate&region_code=32.73')).status, 404);
});

test('MCP tool get_stat_values returns the same payload', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_stat_values', arguments: { indicator: 'life_expectancy_female', period: '2024' } });
  assert.equal(r.body.result.structuredContent.count, 38);
  assert.equal(r.body.result.structuredContent.indicator.unit, 'years');
});

test('data file: every row obeys the value range of its unit and no kab/kota repeats', () => {
  const rows = readFileSync(`${ROOT}data/bps-stats.tsv`, 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t'));
  assert.ok(rows.length > 12000);
  assert.equal(new Set(rows.map((r) => r.slice(0, 3).join('|'))).size, rows.length);
  for (const [ind, , , v] of rows) {
    const n = Number(v);
    assert.ok(Number.isFinite(n) && n > 0, `${ind} ${v}`);
    if (['unemployment_rate', 'poverty_rate'].includes(ind)) assert.ok(n < 60, `${ind} ${v}`);
    if (ind.startsWith('hdi_')) assert.ok(n > 20 && n < 95, `${ind} ${v}`);
  }
});

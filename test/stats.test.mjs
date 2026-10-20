import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

const get = async (path) => (await api(s.base, path));

test('indicator list: 65 indicators, each with unit, level, source table, periods and a note', async () => {
  const r = await get('/v1/stats/indicators');
  assert.equal(r.status, 200);
  const list = r.body.indicators;
  assert.equal(list.length, 65);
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
    assert.ok(Number.isFinite(n) && (n > 0 || (n === 0 && ['poverty_depth_p1', 'poverty_severity_p2'].includes(ind)) || (n < 0 && ['grdp_growth', 'inflation_yoy_national'].includes(ind))), `${ind} ${v}`);
    if (['unemployment_rate', 'poverty_rate'].includes(ind)) assert.ok(n < 60, `${ind} ${v}`);
    if (ind.startsWith('hdi_')) assert.ok(n > 20 && n < 95, `${ind} ${v}`);
  }
});

// Economy, employment and food indicators from the BPS WebAPI (read 2026-10-20). Known values below are copied from the saved
// responses under _local_state/sources/bps-2026-10-20/ (v<var>.json for variables, st<id>.json for statictables).
const one = async (indicator, period, code) => {
  const r = await get(`/v1/stats/values?indicator=${indicator}&period=${period}`);
  return code === '00' ? r.body.national : r.body.values.find((v) => v.region_code === code)?.value;
};

test('economy, employment and food indicators: row counts and periods as saved from the BPS WebAPI', async () => {
  const list = (await get('/v1/stats/indicators')).body.indicators;
  const by = Object.fromEntries(list.map((i) => [i.id, i]));
  const want = {
    poverty_depth_p1: [1171, '2007', '2026-03'], poverty_severity_p2: [1164, '2007', '2026-03'], gini_ratio: [1257, '2002', '2026-03'],
    grdp_growth: [533, '2011', '2025'], grdp_current: [569, '2010', '2025'], grdp_constant: [569, '2010', '2025'], inflation_yoy_national: [249, '2006-01', '2026-09'],
    labour_force_participation: [405, '2021-02', '2026-02'], underemployment_rate: [393, '2015', '2025'], informal_employment_share: [288, '2018', '2025'],
    calorie_intake_per_capita: [665, '2007', '2025'], protein_intake_per_capita: [665, '2007', '2025'],
    rice_harvested_area: [253, '2018', '2024'], rice_yield: [253, '2018', '2024'], rice_production: [253, '2018', '2024'],
    spending_food_per_capita: [529, '2011', '2025'], spending_nonfood_per_capita: [529, '2011', '2025'], spending_total_per_capita: [529, '2011', '2025'],
    wage_net_edu_university: [7, '2016-02', '2026-02'], wage_net_job_sales: [7, '2016-02', '2026-02'], wage_net_age_25_29: [5, '2024-02', '2026-02']
  };
  const rows = readFileSync(`${ROOT}data/bps-stats.tsv`, 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t'));
  for (const [id, [n, first, last]] of Object.entries(want)) {
    assert.ok(by[id], id);
    assert.equal(rows.filter((r) => r[0] === id).length, n, `${id} rows`);
    assert.equal(by[id].first_period, first, `${id} first`);
    assert.equal(by[id].last_period, last, `${id} last`);
    assert.equal(by[id].level, 'provinsi');
  }
  assert.equal(by.inflation_yoy_national.regions, 0, 'national-only');
  assert.equal(by.inflation_yoy_national.has_national_row, true);
  assert.equal(by.wage_net_edu_none.regions, 0);
  assert.equal(by.gini_ratio.regions, 38);
  assert.equal(by.gini_ratio.unit, 'ratio, 0 to 1');
  assert.ok(by.poverty_depth_p1.source_instrument.includes('503'));
});

test('economy indicators: known values from the saved responses', async () => {
  assert.equal(await one('poverty_depth_p1', '2025-03', '11'), 1.84);   // Aceh, var 503
  assert.equal(await one('poverty_depth_p1', '2025-03', '00'), 1.37);
  assert.equal(await one('poverty_severity_p2', '2025-09', '95'), 1.71); // Papua Pegunungan, var 504
  assert.equal(await one('gini_ratio', '2025-03', '31'), 0.441);          // DKI Jakarta, var 98
  assert.equal(await one('gini_ratio', '2002', '00'), 0.341);             // annual figure where BPS has no semester
  assert.equal(await one('grdp_growth', '2020', '00'), -2.07);            // var 291
  assert.equal(await one('grdp_growth', '2025', '11'), 2.97);
  assert.equal(await one('grdp_current', '2025', '35'), 3403166.85);      // Jawa Timur, billion rupiah, var 286 turvar 530
  assert.equal(await one('grdp_constant', '2010', '31'), 1075183.48);
  const inf = await get('/v1/stats/series?indicator=inflation_yoy_national&region_code=00');
  assert.equal(inf.body.count, 249);
  assert.equal(inf.body.series.find((p) => p.period === '2006-02').value, 17.92); // statictable 915
  assert.equal(inf.body.series.find((p) => p.period === '2026-09').value, 3.28);
  assert.equal((await get('/v1/stats/series?indicator=inflation_yoy_national&region_code=31')).status, 404);
});

test('employment indicators: known values from the saved responses', async () => {
  assert.equal(await one('labour_force_participation', '2025-08', '51'), 77.31); // Bali, var 2396
  assert.equal(await one('underemployment_rate', '2025', '52'), 13.94);          // NTB, var 1181
  assert.equal(await one('informal_employment_share', '2025', '75'), 61.14);     // Gorontalo, var 2153
  assert.equal(await one('wage_net_edu_university', '2025-08', '00'), 4804860);  // var 575, vervar 8, turvar 752
  assert.equal(await one('wage_net_job_professional', '2026-02', '00'), 3918683); // var 575, vervar 9, turvar 744
  assert.equal(await one('wage_net_age_25_29', '2025-08', '00'), 3123993);       // var 2470, vervar 3, turvar 752
  // the all-education average of the education table equals the existing wage_employee_net national row for the same month
  assert.equal(await one('wage_employee_net', '2025-08', '00'), 3331012);
});

test('food indicators: known values from the saved responses', async () => {
  assert.equal(await one('calorie_intake_per_capita', '2007', '11'), 2210.02);   // Aceh, statictable 951 ("2 210.02")
  assert.equal(await one('protein_intake_per_capita', '2025', '11'), 61.56);
  assert.equal(await one('rice_production', '2024', '32'), 8626879.91);          // Jawa Barat, tonnes, var 1498 turvar 1193
  assert.equal(await one('rice_harvested_area', '2018', '00'), 11377934.44);     // hectares, turvar 1191
  assert.equal(await one('rice_yield', '2019', '63'), 37.69);                    // Kalimantan Selatan, ku/ha, turvar 1192
  assert.equal(await one('spending_food_per_capita', '2025', '11'), 741980);     // statictable 945 ("741 980")
  assert.equal(await one('spending_total_per_capita', '2011', '00'), 593664);
});

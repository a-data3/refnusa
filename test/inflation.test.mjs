// Monthly inflation and CPI (BPS WebAPI, saved responses): the API, the CPI cross-check, the pages and the story.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { startServer, api, rpc, ROOT, TEST_SITE } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());
const db = new DatabaseSync(join(ROOT, 'build/refnusa.db'), { readOnly: true });
const page = (p) => readFileSync(join(TEST_SITE, p, 'index.html'), 'utf8');

test('five inflation indicators, 33 monthly periods from 2024-01 to 2026-09, 2022=100', async () => {
  const list = (await api(s.base, '/v1/stats/indicators')).body.indicators;
  for (const id of ['inflation_mom', 'inflation_yoy', 'inflation_ytd', 'cpi', 'inflation_yoy_regency']) {
    const i = list.find((x) => x.id === id);
    assert.ok(i, id);
    assert.equal(i.periods.length, 33, id);
    assert.equal(i.first_period, '2024-01');
    assert.equal(i.last_period, '2026-09');
    assert.match(i.note, /2022=100/);
    assert.match(i.note, /manual/);
  }
  assert.equal(list.find((i) => i.id === 'inflation_yoy_regency').level, 'kabupaten');
});

test('latest month for all regions: 38 provinces plus the national row; values equal the BPS response', async () => {
  const r = (await api(s.base, '/v1/stats/values?indicator=inflation_yoy')).body;
  assert.equal(r.period, '2026-09');
  assert.equal(r.count, 38);
  assert.equal(r.national, 3.28);
  assert.equal(r.values.find((v) => v.region_code === '35').value, 3.33); // Jawa Timur
  const m = (await api(s.base, '/v1/stats/values?indicator=inflation_mom&period=2026-09')).body;
  assert.equal(m.national, 0.3);
  const c = (await api(s.base, '/v1/stats/values?indicator=cpi')).body;
  assert.equal(c.national, 112.31);
  const k = (await api(s.base, '/v1/stats/values?indicator=inflation_yoy_regency')).body;
  assert.equal(k.count, 149);
  assert.equal(k.national, null);
  assert.equal(k.values.find((v) => v.region_code === '11.04').value, 5.86); // Aceh Tengah
});

test('series for one region, and the list of periods; MCP gives the same', async () => {
  const r = (await api(s.base, '/v1/stats/series?indicator=inflation_yoy&region_code=00')).body;
  assert.equal(r.count, 33);
  assert.equal(r.series[0].period, '2024-01');
  assert.equal(r.series[0].value, 2.57);
  const k = (await api(s.base, '/v1/stats/series?indicator=inflation_yoy_regency&region_code=11.04')).body;
  assert.equal(k.count, 33);
  const t = await rpc(s.base, 'tools/call', { name: 'get_stat_series', arguments: { indicator: 'inflation_mom', region_code: '31' } });
  assert.equal(t.body.result.structuredContent.count, 33);
});

test('CPI agrees with month-on-month, year-on-year and year-to-date inflation in every region (rounding only)', () => {
  const v = new Map(db.prepare("SELECT indicator || '|' || region_code || '|' || period AS k, value FROM stats WHERE indicator IN ('cpi','inflation_mom','inflation_yoy','inflation_ytd')").all().map((r) => [r.k, r.value]));
  const shift = (p, n) => { const [y, m] = p.split('-').map(Number); const t = y * 12 + m - 1 - n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
  let n = 0;
  for (const k of v.keys()) {
    const [ind, code, p] = k.split('|');
    if (ind !== 'cpi') continue;
    const cpi = v.get(k);
    for (const [other, baseP] of [['inflation_mom', shift(p, 1)], ['inflation_yoy', shift(p, 12)], ['inflation_ytd', `${Number(p.slice(0, 4)) - 1}-12`]]) {
      const base = v.get(`cpi|${code}|${baseP}`), pub = v.get(`${other}|${code}|${p}`);
      if (base === undefined || pub === undefined) continue;
      assert.ok(Math.abs(pub - (cpi / base - 1) * 100) <= 0.02, `${other} ${code} ${p}`);
      n++;
    }
  }
  assert.ok(n > 2500, `only ${n} comparisons`);
});

test('pages: index, a province and the national page carry the figures, a Dataset block and the BPS source', () => {
  const idx = page('/inflasi');
  assert.match(idx, /Inflasi per provinsi/);
  assert.equal(idx.match(/<a href="\/inflasi\/[a-z-]+\/">/g).length, 39);
  const jt = page('/inflasi/jawa-timur');
  assert.match(jt, /<strong>3,33%<\/strong>/);
  assert.match(jt, /"@type":"Dataset"/);
  assert.match(jt, /"creator":\{"@type":"Organization","name":"Badan Pusat Statistik"/);
  assert.match(jt, /"license":"https:\/\/[^"]+\/data\/statistik-wilayah-bps\/#lisensi"/);
  assert.match(jt, /id="lisensi"|webapi\.bps\.go\.id/);
  assert.equal(jt.match(/<tbody>[\s\S]*?<\/tbody>/g)[0].match(/<tr>/g).length, 33);
  assert.match(jt, /Kota Surabaya/);
  assert.match(page('/inflasi/indonesia'), /<strong>3,28%<\/strong>/);
});

test('story: highest and lowest province and the national figure come from the data', () => {
  const rows = db.prepare("SELECT w.name, s.value FROM stats s JOIN wilayah w ON w.code = s.region_code WHERE s.indicator = 'inflation_yoy' AND s.period = '2026-09' ORDER BY s.value DESC").all();
  const f = (v) => v.toFixed(2).replace('.', ',');
  const html = page('/sorotan/inflasi-2026-09');
  assert.match(html, /"datePublished":"2026-10-20"/);
  assert.ok(html.includes(`${rows[0].name}</strong>`) || html.includes(`${rows[0].name} (${f(rows[0].value)}%)`));
  assert.ok(html.includes(`${f(rows.at(-1).value)}%`));
  assert.ok(html.includes('3,28%'));
  assert.match(html, /<h2>Cara menghitung<\/h2>/);
  assert.match(html, /<a href="https:[^"]+" rel="noopener">Sumber resmi/);
  assert.equal(html.match(/<tbody>[\s\S]*?<\/tbody>/g).at(-1).match(/<tr>/g).length, 38);
});

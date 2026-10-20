import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT, TEST_SITE } from './helpers.mjs';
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

test('UMP history: 2017 present for all 34 provinces, none before a province existed, every row sourced', () => {
  assert.equal(ump.rows.filter((r) => r.year === 2017).length, 34);
  assert.equal(ump.rows.find((r) => r.province_code === '14' && r.year === 2017).amount_idr, 2266723);
  const start = { 19: 2000, 36: 2000, 75: 2000, 82: 1999, 21: 2002, 76: 2004, 92: 2003, 65: 2012, 93: 2022, 94: 2022, 95: 2022, 96: 2022 };
  for (const r of ump.rows) {
    assert.ok(r.year >= (start[r.province_code] ?? 1997), `${r.province_code} ${r.year}`);
    assert.match(r.source_instrument, /^(BPS table (220|2824)|BPS, Statistik Indonesia 2018, Tabel 3\.2\.23, hlm\. 129$)/);
    assert.match(r.source_url, /^https?:\/\/\S+bps\.go\.id\//);
  }
  assert.equal(ump.rows.find((r) => r.province_code === '32' && r.year === 2016).amount_idr, 1312355, 'Jawa Barat 2016 from the yearbook');
  assert.equal(ump.rows.find((r) => r.province_code === '14' && r.year === 2016).amount_idr, 2095000, 'Riau 2016 keeps the web-table figure (yearbook prints 2,093,970)');
  assert.ok(!ump.dropped.some((d) => d.province_code === '32' && d.year === 2016));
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
  const gap = await api(s.base, '/v1/wages/ump?year=2020&province_code=96');
  assert.equal(gap.status, 404);
});

test('/v1/wages/ump/history: oldest first, decree row for 2026, BPS before; 404 for a bad province', async () => {
  const r = await api(s.base, '/v1/wages/ump/history?province_code=31');
  assert.equal(r.status, 200);
  const years = r.body.history.map((x) => x.year);
  assert.deepEqual(years, [...years].sort((a, b) => a - b));
  assert.equal(years[0], 1997);
  assert.equal(years.at(-1), 2026);
  assert.ok(years.includes(2017));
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
  assert.equal(rows.filter((x) => x.year === 2017).length, 34);
  const keys = rows.map((x) => `${x.province_code}|${x.year}`);
  assert.deepEqual(keys, [...keys].sort(), 'ordered by province then year');
  const m = await rpc(s.base, 'tools/call', { name: 'get_ump_history', arguments: {} });
  assert.equal(m.body.result.structuredContent.history.length, rows.length);
});

test('UMK history: every row names a decree, a .go.id open-data portal or a BPS table; Jawa Tengah 2022 is complete', () => {
  for (const d of umk.dropped) assert.ok(d.reason, 'every dropped row says why');
  for (const r of umk.rows) {
    assert.match(r.source_instrument, /^(Keputusan Gubernur|Portal (Satu )?Data|BPS table \d{4}-\d+, ")/);
    assert.match(r.source_url, /^https?:\/\/\S+\.go\.id\//);
    assert.ok(r.year >= 2007 && r.year <= 2025);
  }
  assert.equal(umk.rows.filter((r) => r.province_code === '33' && r.year === 2022).length, 35);
  assert.equal(umk.rows.find((r) => r.regency_code === '33.74' && r.year === 2022).amount_idr, 2835021.29);
});

test('UMK history, open-data portals: figures pinned to the saved files, decree wins over portal, no UMK below its UMP', () => {
  const at = (c, y) => umk.rows.find((r) => r.regency_code === c && r.year === y);
  assert.equal(at('61.71', 2022).amount_idr, 2579616.01, 'Kota Pontianak 2022, Kalbar portal table');
  assert.match(at('61.71', 2022).source_instrument, /Nomor 1461\/DISNAKERTRANS\/2021/);
  assert.equal(at('61.09', 2022), undefined, 'Sekadau 2022 prints 2.486.031,138 and is dropped');
  assert.ok(umk.dropped.some((d) => /2\.486\.031,138/.test(d.amt) && /three decimal/.test(d.reason)));
  assert.equal(at('36.71', 2022).amount_idr, 4285798, 'Kota Tangerang 2022, Banten portal (BPS 3.2.25)');
  assert.equal(umk.rows.filter((r) => r.province_code === '36').length, 88, 'Banten: 40 portal rows (2020-2024) and 48 BPS rows (2014-2019)');
  assert.equal(at('16.71', 2024).amount_idr, 3677592, 'Kota Palembang 2024, Sumsel portal');
  assert.equal(umk.rows.filter((r) => r.province_code === '16').length, 7, 'zero cells are no value');
  assert.equal(at('64.09', 2025).amount_idr, 3957587, 'PPU 2025');
  assert.equal(at('64.09', 2008), undefined, 'PPU 2008 prints below the Kaltim UMP and is dropped');
  assert.equal(at('64.07', 2023).amount_idr, 3551179.24, 'Kutai Barat 2023: three files agree, the odd one out is dropped');
  assert.equal(at('64.72', 2020).amount_idr, 3112156);
  assert.equal(at('64.03', 2025).amount_idr, 4081396.31);
  assert.equal(at('64.08', 2022).amount_idr, 3175427);
  assert.equal(at('33.08', 2020).amount_idr, 2042200, 'Kabupaten Magelang 2020');
  assert.equal(at('33.08', 2018).amount_idr, 1742000, 'Magelang 2018: the two Magelang files agree');
  assert.equal(at('33.76', 2021).amount_idr, 1982750, 'Kota Tegal 2021');
  assert.equal(at('33.17', 2019).amount_idr, 1660000, 'Rembang 2019');
  assert.equal(umk.rows.filter((r) => r.province_code === '62').length, 0, 'Kalteng 2020 is held back: year label not confirmed');
  assert.equal(umk.dropped.filter((d) => /tahun belum terkonfirmasi/.test(d.reason)).length, 14);
  assert.ok(Math.abs(at('36.01', 2022).amount_idr - at('36.01', 2021).amount_idr) < 2 && /whole rupiah/.test(at('36.01', 2022).source_instrument), 'Banten rounding noted');
  assert.equal(at('35.78', 2020), undefined, 'Jatim portal table is dropped: its year labels run one year behind the decrees');
  assert.equal(at('32.79', 2021), undefined, 'Kota Banjar portal table is dropped for the same reason');
  assert.deepEqual(umk.disagreements, [], 'the portal tables agree with every decree row they overlap');
  const um = new Map(ump.rows.map((r) => [`${r.province_code}|${r.year}`, r.amount_idr]));
  for (const r of umk.rows) {
    const u = um.get(`${r.province_code}|${r.year}`);
    if (u) assert.ok(r.amount_idr >= u - 1, `${r.regency_code} ${r.year} is below the UMP`);
  }
});

test('Bengkulu 2026: UMP K.646 and five UMK from decree K.647, read off the saved scans', async () => {
  const k = await api(s.base, '/v1/wages/umk?regency_code=17.06&year=2026');
  assert.equal(k.body.umk[0].amount_idr, 3217086);
  assert.match(k.body.umk[0].source_instrument, /K\.647/);
  const all = await api(s.base, '/v1/wages/umk?province_code=17&year=2026');
  assert.deepEqual(all.body.umk.map((x) => [x.regency_code, x.amount_idr]).sort(), [['17.02', 2841749.59], ['17.03', 2906158.92], ['17.06', 3217086], ['17.09', 2945142.2], ['17.71', 3089218.66]]);
  const p = await api(s.base, '/v1/wages/ump?province_code=17&year=2026');
  assert.equal(p.body.ump[0].amount_idr, 2827250.9);
  assert.match(p.body.ump[0].source_instrument, /K\.646/);
});

test('Banten 2026: eight UMK from Kepgub 703/2025, read off the saved PDF', async () => {
  const all = await api(s.base, '/v1/wages/umk?province_code=36&year=2026');
  assert.deepEqual(all.body.umk.map((x) => [x.regency_code, x.amount_idr]).sort(), [['36.01', 3360078.06], ['36.02', 3330010.62], ['36.03', 5210377], ['36.04', 5178521.19], ['36.71', 5399405.69], ['36.72', 5469922.59], ['36.73', 4665927.94], ['36.74', 5247870]]);
  assert.match(all.body.umk[0].source_instrument, /Nomor 703 Tahun 2025/);
});

test('/v1/wages/umk defaults to the newest year; the history route lists all years', async () => {
  const latest = await api(s.base, '/v1/wages/umk?regency_code=33.74');
  assert.equal(latest.body.year, 2026);
  const old = await api(s.base, '/v1/wages/umk?regency_code=33.74&year=2023');
  assert.equal(old.body.umk[0].amount_idr, umk.rows.find((r) => r.regency_code === '33.74' && r.year === 2023).amount_idr);
  const h = await api(s.base, '/v1/wages/umk/history?regency_code=33.74');
  assert.deepEqual(h.body.history.map((x) => x.year), [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
  const bali = await api(s.base, '/v1/wages/umk/history?regency_code=51.03');
  assert.deepEqual(bali.body.history.map((x) => x.year).slice(0, 1), [2024]);
  assert.equal((await api(s.base, '/v1/wages/umk/history?regency_code=94.01')).status, 404);
  assert.equal((await api(s.base, '/v1/wages/umk?regency_code=94.01&year=2024')).status, 404);
});

test('MCP get_ump_history and get_umk_history', async () => {
  const a = await rpc(s.base, 'tools/call', { name: 'get_ump_history', arguments: { province_code: '31' } });
  assert.equal(a.body.result.structuredContent.history[0].year, 1997);
  const b = await rpc(s.base, 'tools/call', { name: 'get_umk_history', arguments: { regency_code: '33.74' } });
  assert.equal(b.body.result.structuredContent.history.length, 10);
});

test('UMK from BPS provincial tables: decree and portal rows win, overlap is reported, 2026 only fills regions without a decree row', async () => {
  const at = (c, y) => umk.rows.find((r) => r.regency_code === c && r.year === y);
  assert.equal(at('12.71', 2024).amount_idr, 3769082, 'Kota Medan 2024, BPS table 1200-188');
  assert.equal(at('33.10', 2024).amount_idr, 2244012, 'Klaten 2024 keeps the decree row; the BPS figure 2,224,012 is not loaded');
  assert.match(at('33.10', 2021).source_instrument, /^BPS table 3300-708, /);
  assert.equal(at('53.71', 2019), undefined, 'NTT has no 2019 table');
  assert.equal(at('21.71', 2025).amount_idr, 4989600);
  for (const r of umk.rows.filter((x) => /^BPS table/.test(x.source_instrument))) {
    assert.match(r.source_url, /^https:\/\/[a-z]+\.bps\.go\.id\/$/);
    assert.equal(r.effective_date, `${r.year}-01-01`);
  }
  const o = umk.bps_overlap;
  assert.deepEqual(Object.keys(o).sort(), ['1200-188', '1800-687', '2100-427', '3300-708', '3400-272', '3600-491', '5300-1419']);
  assert.equal(o['3300-708'].overlap, 195);
  assert.equal(o['3300-708'].decree_agree_pct, 98.9);
  assert.equal(o['3600-491'].agree_pct, 100);
  for (const t of Object.values(o)) if (t.decree_overlap) assert.ok(t.decree_agree / t.decree_overlap >= 0.98);
  const um = new Map(ump.rows.map((r) => [`${r.province_code}|${r.year}`, r.amount_idr]));
  for (const r of umk.rows.filter((x) => /^BPS table/.test(x.source_instrument))) {
    const u = um.get(`${r.province_code}|${r.year}`);
    if (u) assert.ok(r.amount_idr >= u - 1, `${r.regency_code} ${r.year} is below the UMP`);
  }
  const d26 = JSON.parse(readFileSync(`${ROOT}data/umk-2026.json`, 'utf8')).rows;
  const b26 = d26.filter((r) => /^BPS table/.test(r.source_instrument));
  assert.equal(b26.length, 3);
  assert.equal(d26.length, 139);
  assert.deepEqual([...new Set(b26.map((r) => r.province_code))].sort(), ['18', '53']);
  // BPS cells equal to the UMP are excluded, with the reason on file.
  const ex = JSON.parse(readFileSync(`${ROOT}data/umk-history.json`, 'utf8')).bps_excluded_equal_ump;
  assert.equal(ex.filter((x) => x.year === 2026).length, 31);
  assert.ok(ex.every((x) => /sama dengan UMP/.test(x.reason)));
  for (const r of b26) assert.ok(!ex.some((x) => x.regency_code === r.regency_code && x.year === 2026));
  // Jateng 2017: the portal labels are rotated; BPS 3300-708 is right.
  const pw = JSON.parse(readFileSync(`${ROOT}data/umk-history.json`, 'utf8')).rows.find((x) => x.regency_code === '33.06' && x.year === 2017);
  assert.equal(pw.amount_idr, 1445000);
  assert.match(pw.source_instrument, /^BPS table 3300-708/);
  for (const r of b26) assert.equal(d26.filter((x) => x.regency_code === r.regency_code).length, 1, `${r.regency_code} has a decree row too`);
  const k = await api(s.base, '/v1/wages/umk?regency_code=53.71&year=2026');
  assert.equal(k.body.umk[0].amount_idr, 2532852);
  assert.match(k.body.umk[0].source_instrument, /^BPS table 5300-1419/);
});

test('BPS-sourced region page says Tabel BPS and Tahun, with no decree claim', () => {
  const p = `${TEST_SITE}/umk/2024/kota-medan/index.html`;
  const html = readFileSync(p, 'utf8');
  assert.match(html, /Tabel BPS 1200-188/);
  assert.match(html, /Tahun 2024/);
  assert.doesNotMatch(html, /Berlaku sejak|Keputusan Gubernur/);
});

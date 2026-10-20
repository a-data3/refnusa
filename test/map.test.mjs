// The committed map geometry (scripts/build-map.mjs output) must parse and agree with wilayah.tsv.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

const codes = new Set(readFileSync(join(ROOT, 'data/wilayah.tsv'), 'utf8').split('\n').slice(1).map((l) => l.split('\t')[0]).filter((c) => /^\d{2}(\.\d{2})?$/.test(c)));
const load = (f) => { const p = join(ROOT, 'site/map', f); assert.ok(existsSync(p), `${f} missing; run node scripts/build-map.mjs`); return JSON.parse(readFileSync(p, 'utf8')); };

test('provinsi.json has 38 provinces, all in wilayah.tsv, each with a path', () => {
  const g = load('provinsi.json');
  assert.equal(g.regions.length, 38);
  assert.equal(g.viewBox.length, 4);
  for (const r of g.regions) { assert.ok(codes.has(r.c), `${r.c} not in wilayah.tsv`); assert.match(r.d, /^M\d/); }
});

test('kab-<prov>.json files cover 514 kabupaten/kota, all in wilayah.tsv under their province', () => {
  const prov = load('provinsi.json').regions.map((r) => r.c);
  let n = 0;
  for (const p of prov) {
    for (const r of load(`kab-${p}.json`).regions) { n += 1; assert.ok(codes.has(r.c), `${r.c} not in wilayah.tsv`); assert.ok(r.c.startsWith(`${p}.`)); assert.match(r.d, /^M\d/); }
  }
  assert.equal(n, 514);
});

test('kab-all.json holds all 514 kabupaten/kota in one viewBox', () => {
  const g = load('kab-all.json');
  assert.equal(g.regions.length, 514);
  for (const r of g.regions) { assert.ok(codes.has(r.c), `${r.c} not in wilayah.tsv`); assert.match(r.d, /^M\d/); }
});

test('the map page and its script stay within the CSP (no inline script or style, same-origin assets only)', () => {
  const html = readFileSync(join(ROOT, 'site/peta.html'), 'utf8');
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)/);
  assert.doesNotMatch(html, /\sstyle=|<style/);
  for (const [, u] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)) if (/\.(js|css)$/.test(u)) assert.ok(existsSync(join(ROOT, 'site', u)), u);
  const js = readFileSync(join(ROOT, 'site/map.js'), 'utf8');
  assert.doesNotMatch(js, /setAttribute\(\s*['"]style|innerHTML|eval\(|https?:\/\/(?!www\.w3\.org)/);
});

test('the map has a spec and caveat for every BPS indicator, and states the IPM break and the Papua split', () => {
  const js = readFileSync(join(ROOT, 'site/map.js'), 'utf8');
  const ids = [...JSON.parse(readFileSync(join(ROOT, 'data/bps-indicators.json'), 'utf8')).indicators.map((i) => i.id), 'inflation_yoy', 'cpi', 'inflation_yoy_regency'];
  // national-only indicators (every row is region 00) have no map and no map spec
  const provincial = new Set(readFileSync(join(ROOT, 'data/bps-stats.tsv'), 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t')).filter((r) => r[1] !== '00').map((r) => r[0]));
  for (const id of ids.filter((i) => provincial.has(i))) assert.ok(js.includes(`  ${id}: { label:`), `STATS.${id}`);
  for (const id of ids.filter((i) => provincial.has(i))) assert.ok(js.includes(`  ${id}: '`), `CAVEAT.${id}`);
  assert.match(js, /patahan deret pada 2020/);
  assert.match(js, /Papua Selatan \(93\)/);
});

test('map-state: every hash form in Appendix C parses and formats back to itself', async () => {
  const { parseHash, formatHash } = await import('../site/map-state.js');
  const base = { dataset: 'ump', stat: 'poverty_rate', year: 2026, period: '2025-09', prov: null, commodity: 'beras', month: 'terbaru', market: 'tradisional', view: 'map', cmp: null };
  const forms = [
    '#ump/2026', '#ump/2026/31', '#umk/2026', '#umk/2026/32/tabel', '#stat/poverty_rate/2025-09', '#stat/hdi_regency/2024/32', '#stat/unemployment_rate/2026-02/tabel',
    '#pangan/beras/2026-10', '#pangan/beras/terbaru', '#pangan/beras_medium_1/terbaru/modern', '#pangan/beras/2026-10/tabel',
    '#umk/2026/banding/32.73/35.78', '#ump/2026/banding/31/35', '#umk/2026/banding/32.73', '#stat/poverty_rate/2025-09/banding/31/35',
    '#pangan/beras_medium_1/terbaru/modern/banding/31/32'
  ];
  for (const f of forms) {
    const p = parseHash(f);
    assert.ok(p.dataset, f);
    assert.equal(formatHash({ ...base, ...p }), f, f);
  }
  assert.deepEqual(parseHash('#umk/2026/banding/32.73/35.78').cmp, { a: '32.73', b: '35.78' });
  assert.deepEqual(parseHash('#ump/2026/banding/31').cmp, { a: '31', b: null });
  assert.equal(parseHash('#pangan/beras/2026-10/tradisional').market, 'tradisional');
});

test('map-state: malformed hashes fall back to the default view and never throw', async () => {
  const { parseHash } = await import('../site/map-state.js');
  for (const bad of ['', '#', '#nonsense', '#ump', '#//', '#stat/%%%/x', undefined, null, 5]) {
    let p;
    assert.doesNotThrow(() => { p = parseHash(bad); }, String(bad));
    assert.ok(!p.cmp && !p.year && !p.month && !p.prov && !p.commodity && !p.stat, String(bad));
  }
  for (const part of ['#ump/20x6', '#umk/2026/banding', '#umk/2026/banding/zz/yy', '#pangan/BERAS/2026-1']) { const p = parseHash(part); assert.ok(!p.cmp && !p.month && !p.commodity, part); }
  assert.equal(parseHash('#ump/20x6').year, undefined);
  assert.deepEqual(parseHash('#nonsense'), {});
  assert.equal(parseHash('#umk/2026/banding/32.73/32.73').cmp.b, null);
});

test('the map page offers compare, the market switch and the Terbaru period', () => {
  const html = readFileSync(join(ROOT, 'site/peta.html'), 'utf8');
  for (const id of ['cmp', 'cmp-result', 'f-market']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /id="cmp-result"[^>]*aria-live="polite"/);
  const js = readFileSync(join(ROOT, 'site/map.js'), 'utf8');
  assert.match(js, /from '\.\/map-state\.js'/);
  assert.match(js, /unitsFor/);
  assert.match(js, /COMPARE_CAVEAT/);
});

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
  const ids = JSON.parse(readFileSync(join(ROOT, 'data/bps-indicators.json'), 'utf8')).indicators.map((i) => i.id);
  for (const id of ids) assert.ok(js.includes(`  ${id}: { label:`), `STATS.${id}`);
  for (const id of ids) assert.ok(js.includes(`  ${id}: '`), `CAVEAT.${id}`);
  assert.match(js, /patahan deret pada 2020/);
  assert.match(js, /Papua Selatan \(93\)/);
});

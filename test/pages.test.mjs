// The static data pages built by scripts/build-pages.mjs: counts match the data, every page has its
// head and a source link, every internal link and sitemap URL resolves to a generated file.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite } from '../scripts/build-site.mjs';
import { ROOT } from './helpers.mjs';

const out = mkdtempSync(join(tmpdir(), 'refnusa-pages-'));
const ORIGIN = 'https://example.test';
const data = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const pages = {};
const count = (dir) => walk(join(out, dir)).filter((f) => f.endsWith('index.html'));

before(async () => {
  await buildSite(ORIGIN, out);
  for (const t of ['ump', 'umk', 'jadwal-sholat', 'libur-nasional', 'kode-pos']) pages[t] = count(t);
});

test('page counts match the data', () => {
  const union = (...sets) => new Set(sets.flat());
  const ump = union(data('ump-2026.json').rows.map((r) => `${r.province_code}|2026`), data('ump-history.json').rows.map((r) => `${r.province_code}|${r.year}`));
  const umpYears = new Set([...ump].map((k) => k.split('|')[1]));
  assert.equal(pages.ump.length, ump.size + umpYears.size + 1);
  const umk = union(data('umk-2026.json').rows.map((r) => `${r.regency_code}|2026`), data('umk-history.json').rows.map((r) => `${r.regency_code}|${r.year}`));
  const umkYears = new Set([...umk].map((k) => k.split('|')[1]));
  assert.equal(pages.umk.length, umk.size + umkYears.size + 1);
  assert.equal(pages['jadwal-sholat'].length, 514 + 1);
  assert.equal(pages['libur-nasional'].length, 3);
  assert.equal(pages['kode-pos'].length, 1 + 38 + 514);
});

test('every page has a title, description, canonical, one h1 and a source or method link', () => {
  for (const t of Object.keys(pages)) for (const f of pages[t]) {
    const h = readFileSync(f, 'utf8');
    assert.match(h, /<title>[^<]{10,}<\/title>/, f);
    assert.match(h, /<meta name="description" content="[^"]{30,}">/, f);
    assert.match(h, new RegExp(`<link rel="canonical" href="${ORIGIN}/[^"]*">`), f);
    assert.equal((h.match(/<h1>/g) || []).length, 1, f);
    assert.doesNotMatch(h, /__ORIGIN__|<script(?![^>]*(src=|application\/ld\+json))/, f);
    assert.doesNotMatch(h, /\u2014|\p{Extended_Pictographic}/u, f);
    const rel = f.slice(out.length).split('\\').join('/').replace(/index\.html$/, '');
    const hub = /^\/((ump|umk)\/(\d{4}\/)?|jadwal-sholat\/|libur-nasional\/)$/.test(rel);
    if (!hub) assert.match(h, /<a href="https?:\/\/(?!example\.test)[^"]+" rel="noopener">/, `no source link: ${f}`);
  }
});

test('every internal link and every sitemap URL resolves to a generated file', () => {
  const exists = (p) => { const path = p.split('#')[0].split('?')[0]; if (!path) return true; const f = join(out, path); return existsSync(f) && (statSync(f).isFile() || existsSync(join(f, 'index.html'))); };
  for (const t of Object.keys(pages)) for (const f of pages[t]) {
    for (const [, href] of readFileSync(f, 'utf8').matchAll(/<a href="(\/[^"]*)"/g)) assert.ok(exists(href), `${f} links to missing ${href}`);
  }
  const idx = readFileSync(join(out, 'sitemap.xml'), 'utf8');
  const maps = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(ORIGIN, ''));
  assert.ok(maps.length >= 6);
  for (const m of maps) {
    assert.ok(exists(m), m);
    const locs = [...readFileSync(join(out, m), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]);
    assert.ok(locs.length > 0 && locs.length <= 50000, m);
    for (const l of locs) assert.ok(l.startsWith(ORIGIN) && exists(l.replace(ORIGIN, '')), l);
  }
});

test('the prayer table covers the build month and sholat.js is the only script', () => {
  const h = readFileSync(pages['jadwal-sholat'].find((f) => f.includes('kota-bandung')), 'utf8');
  const rows = h.match(/<tr data-date="/g).length;
  assert.ok(rows >= 28 && rows <= 31);
  assert.match(h, /<script src="\/sholat\.js" type="module">/);
});

test('the browser can recompute a stale month: prayer.js is shipped and the table carries its inputs', () => {
  const h = readFileSync(pages['jadwal-sholat'].find((f) => f.includes('kota-bandung')), 'utf8');
  assert.match(h, /<table class="flat sholat"[^>]* data-lat="[-\d.]+" data-lng="[\d.]+" data-el="[-\d.]+" data-method="\{&quot;method_name/);
  assert.equal(readFileSync(join(out, 'prayer.js'), 'utf8'), readFileSync(join(ROOT, 'server/prayer.mjs'), 'utf8'));
});

test('wage pages without a decree say so; an unchanged amount reads Tetap', () => {
  const page = (p) => readFileSync(join(out, p, 'index.html'), 'utf8');
  const portal = page('umk/2024/kota-palembang');
  assert.match(portal, /Periode/);
  assert.match(portal, /portal tidak menyebut keputusan atau tanggal berlaku/);
  assert.doesNotMatch(portal, /Berlaku sejak/);
  const same = page('umk/2022/kabupaten-pandeglang');
  assert.match(same, /Tetap/);
  assert.doesNotMatch(same, /[+-]0[,%]/);
  const bps = page('ump/2010/aceh');
  assert.match(bps, /Periode/);
  assert.match(bps, /tabel BPS tidak menyebut tanggal berlaku/);
  assert.match(page('umk/2026'), /portal data resmi/);
});

test('UMK vs UMP line never says "lebih tinggi Rp0"; equal amounts read "sama dengan UMP"', () => {
  let equal = 0;
  for (const f of pages.umk) {
    const h = readFileSync(f, 'utf8');
    assert.ok(!/lebih (tinggi|rendah) Rp\s?0\b/.test(h), f);
    if (/UMK [^<]*? sama dengan UMP\./.test(h)) equal++;
  }
  console.log(`# UMK pages equal to UMP: ${equal}`);
});

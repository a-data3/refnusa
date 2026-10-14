// The Sorotan data stories (scripts/build-stories.mjs): structure, links, and every headline number recomputed from the DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, TEST_SITE } from './helpers.mjs';
import { unitsFor } from '../site/purchasing.js';

const SLUGS = ['umk-tertinggi-2026', 'kenaikan-ump-1997-2026', 'harga-beras-per-provinsi', 'daya-beli-ump-2026', 'selisih-umk-dalam-provinsi-2026'];
const page = (p) => readFileSync(join(TEST_SITE, p, 'index.html'), 'utf8');
const db = new DatabaseSync(join(ROOT, 'build/refnusa.db'), { readOnly: true });
const num = (s) => Number(s.replace(/\./g, ''));
const firstRow = (html) => /<tbody><tr>([\s\S]*?)<\/tr>/.exec(html)[1];
const cells = (tr) => [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

test('hub and five stories: one h1, Article JSON-LD, method, caveat, official source, links resolve', () => {
  const paths = ['/sorotan/', ...SLUGS.map((s) => `/sorotan/${s}/`)];
  for (const p of paths) {
    const html = page(p);
    assert.equal(html.match(/<h1>/g).length, 1, p);
    if (p === '/sorotan/') { assert.equal(html.match(/class="ui-card rel"/g).length, 5); continue; }
    assert.match(html, /"@type":"Article"/, p);
    assert.match(html, /"datePublished":"2026-10-15"/, p);
    assert.match(html, /<h2>Cara menghitung<\/h2>/, p);
    assert.match(html, /<h2>Catatan<\/h2>/, p);
    assert.match(html, /<a href="https?:[^"]+" rel="noopener">Sumber resmi/, p);
    assert.match(html, /<h2>Ambil lewat API<\/h2>/, p);
  }
  for (const p of paths) for (const [, href] of page(p).matchAll(/<a [^>]*href="(\/[^"#?]*)/g)) {
    const t = href.endsWith('/') ? join(TEST_SITE, href, 'index.html') : join(TEST_SITE, href);
    assert.ok(existsSync(t), `${p} links to missing ${href}`);
  }
  assert.ok(readFileSync(join(TEST_SITE, 'sitemap.xml'), 'utf8').includes('sitemap-sorotan.xml'));
  assert.equal(readFileSync(join(TEST_SITE, 'sitemap-sorotan.xml'), 'utf8').match(/<loc>/g).length, 6);
});

test('UMK story: top row is the maximum UMK 2026', () => {
  const max = db.prepare('SELECT MAX(amount_idr) m FROM wages_umk WHERE year = 2026').get().m;
  const n = db.prepare('SELECT COUNT(*) n FROM wages_umk WHERE year = 2026').get().n;
  const html = page('/sorotan/umk-tertinggi-2026');
  assert.equal(num(cells(firstRow(html))[3].replace('Rp', '')), max);
  assert.equal(html.match(/<tbody>[\s\S]*<\/tbody>/)[0].match(/<tr>/g).length, n);
});

test('UMP story: median 2026 and 1997 match the DB, 2017 stays a gap', () => {
  const med = (y) => median(db.prepare('SELECT amount_idr a FROM wages_ump WHERE year = ?').all(y).map((r) => r.a));
  const html = page('/sorotan/kenaikan-ump-1997-2026');
  assert.ok(html.includes(`Rp${new Intl.NumberFormat('id-ID').format(med(2026))}`));
  assert.ok(html.includes(`Rp${new Intl.NumberFormat('id-ID').format(med(1997))}`));
  assert.match(html, /Angka tahun 2017 tidak ada/);
  assert.doesNotMatch(html.match(/<details>[\s\S]*?<\/details>/)[0], /<td class="num">2017<\/td>/);
});

test('purchasing story: top row equals floor(UMP / modern beras price) maximum', () => {
  const rows = db.prepare("SELECT u.amount_idr w, f.price_idr p FROM wages_ump u JOIN food_prices_latest f ON f.province_code = u.province_code AND f.commodity = 'beras' AND f.market = 'modern' WHERE u.year = 2026").all();
  const best = Math.max(...rows.map((r) => unitsFor(r.w, r.p)));
  const html = page('/sorotan/daya-beli-ump-2026');
  assert.equal(num(cells(firstRow(html))[2].replace(' kg', '')), best);
  assert.match(html, /tidak ada data PIHPS/);
  assert.match(html, /Papua Selatan/);
});

test('rice story: states the market and the observation day; no HET column', () => {
  const html = page('/sorotan/harga-beras-per-provinsi');
  const day = db.prepare("SELECT observed_on d FROM food_prices_latest LIMIT 1").get().d;
  assert.match(html, /pasar modern/);
  assert.match(html, /pasar tradisional/);
  assert.ok(html.includes(String(Number(day.slice(8)))));
  assert.doesNotMatch(html.match(/<thead>[\s\S]*?<\/thead>/)[0], /HET/);
});

test('province gap story: only provinces with 3 or more UMK 2026 regions', () => {
  const n = db.prepare('SELECT COUNT(*) n FROM (SELECT province_code FROM wages_umk WHERE year = 2026 GROUP BY province_code HAVING COUNT(*) >= 3)').get().n;
  const html = page('/sorotan/selisih-umk-dalam-provinsi-2026');
  assert.equal(html.match(/<tbody>[\s\S]*<\/tbody>/)[0].match(/<tr>/g).length, n);
});

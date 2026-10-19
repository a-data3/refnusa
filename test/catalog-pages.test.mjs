// The catalogue family built into TEST_SITE: hub, 20 dataset pages, downloads, sitemap, Atom feed, and the API/MCP twins.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { api, ROOT, rpc, startServer, TEST_SITE } from './helpers.mjs';

const catalog = JSON.parse(readFileSync(join(ROOT, 'data/catalog.json'), 'utf8'));
const read = (p) => readFileSync(join(TEST_SITE, p), 'utf8');
const ids = Object.keys(catalog);
const ldOf = (html) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1])['@graph'];
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the hub lists all 20 datasets with source links and a status tag each', () => {
  const html = read('data/index.html');
  assert.match(html, /<h1>Katalog data dan status sumber<\/h1>/);
  assert.equal((html.match(/data-status /g) ?? []).length, 20);
  assert.ok(ldOf(html).some((n) => n['@type'] === 'DataCatalog' && n.dataset.length === 20));
  assert.match(html, /href="\/changelog\.xml"/);
  for (const e of Object.values(catalog)) assert.ok(html.includes(`href="/data/${e.slug}/"`), e.slug);
});

test('each dataset page has Dataset JSON-LD, a licence line, a source link, a caveat and at most 10 preview rows', () => {
  for (const [id, e] of Object.entries(catalog)) {
    const html = read(`data/${e.slug}/index.html`);
    const ld = ldOf(html).find((n) => n['@type'] === 'Dataset');
    assert.ok(ld, id);
    assert.ok(ld.name && ld.description.length >= 50 && ld.url && ld.temporalCoverage && ld.isAccessibleForFree === true, id);
    assert.equal(ld.url, `https://example.test/data/${e.slug}/`);
    assert.equal(ld.license, e.licence_url || `https://example.test/data/${e.slug}/#lisensi`, `${id} license is the publisher URL, else our own #lisensi section`);
    assert.equal((ld.distribution ?? []).length, e.downloads.length * 3, id);
    for (const d of ld.distribution ?? []) assert.ok(existsSync(join(TEST_SITE, new URL(d.contentUrl).pathname)), d.contentUrl);
    assert.match(html, /<dt>Lisensi<\/dt><dd>[^<]{10,}/, id);
    assert.ok(html.includes(`href="${e.source_url.replaceAll('&', '&amp;')}"`), `${id} source link`);
    assert.ok(html.includes(e.caveat.replaceAll('&', '&amp;')), `${id} caveat`);
    const prev = /<h2>Contoh data<\/h2>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/.exec(html);
    assert.equal(Boolean(prev), e.downloads.length > 0, id);
    if (prev) assert.ok((prev[1].match(/<tr>/g) ?? []).length <= 10, id);
  }
});

test('CSV and JSON agree with the database, and no CSV cell starts with = + or @', () => {
  const db = new DatabaseSync(join(ROOT, 'build/refnusa.db'), { readOnly: true });
  for (const e of Object.values(catalog)) for (const d of e.downloads) {
    const csv = read(`data/${d.file}.csv`);
    const json = JSON.parse(read(`data/${d.file}.json`));
    assert.equal(json.rows.length, db.prepare(`SELECT COUNT(*) AS n FROM ${d.table}`).get().n, d.file);
    assert.equal(csv.slice(0, csv.indexOf('\r\n')), json.columns.join(','), d.file);
    assert.ok(json.retrieved && json.licence && json.source_url, d.file);
    // Every row starts a line or follows a comma outside quotes; checking the start of each field is enough for the formula rule.
    for (const line of csv.split('\r\n')) for (const cell of line.split(',')) assert.doesNotMatch(cell, /^[=+@]/, `${d.file}: ${cell.slice(0, 30)}`);
  }
  db.close();
});

test('every download is at most 12 MB and all downloads together at most 30 MB', () => {
  let total = 0;
  for (const f of readdirSync(join(TEST_SITE, 'data')).filter((n) => /\.(csv|json|xlsx)$/.test(n))) {
    const bytes = statSync(join(TEST_SITE, 'data', f)).size;
    assert.ok(bytes <= 12e6, `${f} ${bytes}`);
    total += bytes;
  }
  assert.ok(total > 0 && total <= 30e6, `downloads ${(total / 1e6).toFixed(1)} MB`);
});

test('sitemap-data.xml lists the hub and the 20 dataset pages, and the index names it', () => {
  assert.equal((read('sitemap-data.xml').match(/<loc>/g) ?? []).length, 21);
  assert.match(read('sitemap.xml'), /sitemap-data\.xml/);
});

test('changelog.xml is Atom with the feed id, at most 50 unique, escaped entries and the food snapshot', () => {
  const xml = read('changelog.xml');
  assert.match(xml, /<id>tag:refnusa\.dev,2026-09-23:changelog<\/id>/);
  const entryIds = [...xml.matchAll(/<entry>\s*<id>([^<]+)<\/id>/g)].map((m) => m[1]);
  assert.ok(entryIds.length > 0 && entryIds.length <= 50);
  assert.equal(new Set(entryIds).size, entryIds.length);
  assert.ok(entryIds.some((i) => /^tag:refnusa\.dev,\d{4}-\d{2}-\d{2}:food_prices\/snapshot$/.test(i)));
  assert.doesNotMatch(xml.replace(/<\?xml[^>]*>/, '').replace(/<\/?[a-z][^>]*>/g, ''), /[<>]|&(?!amp;|lt;|gt;|quot;|#)/);
  assert.equal((xml.match(/<entry>/g) ?? []).length, (xml.match(/<\/entry>/g) ?? []).length);
});

test('/v1/datasets carries last_checked, licence and catalog_path for all 20, and MCP list_datasets answers the same rows', async () => {
  const r = await api(s.base, '/v1/datasets');
  assert.deepEqual(r.body.datasets.map((d) => d.dataset), ids);
  for (const d of r.body.datasets) {
    assert.match(d.last_checked, /^\d{4}-\d{2}-\d{2}$/, d.dataset);
    assert.ok(d.licence && d.caveat && d.fallback && d.publisher, d.dataset);
    assert.equal(d.catalog_path, `/data/${catalog[d.dataset].slug}/`);
  }
  const m = await rpc(s.base, 'tools/call', { name: 'list_datasets', arguments: {} });
  assert.deepEqual(m.body.result.structuredContent, r.body);
});

test('het_prices is marked Perlu dicek on its page, the hub and the /id/ table, with the Bapanas 299/2025 caveat', () => {
  const page = read('data/harga-eceran-tertinggi/index.html');
  assert.match(page, /ui-tag warn" data-status[^>]*>Perlu dicek</);
  assert.match(page, /299\/2025/);
  assert.match(read('data/index.html'), /harga-eceran-tertinggi[\s\S]*?ui-tag warn" data-status[^>]*>Perlu dicek</);
  assert.match(read('id/index.html'), /harga-eceran-tertinggi[\s\S]*?<span class="status">Perlu dicek<\/span>/);
});

test('the Indonesian pages and the feed read summary_id, not the English summary', () => {
  const xml = read('changelog.xml');
  assert.match(xml, /Snapshot harian terbaru kini jadi bawaan/);
  assert.doesNotMatch(xml, /Loaded the|Added the/);
  assert.match(read('data/harga-pangan/index.html'), /Snapshot harian terbaru kini jadi bawaan/);
});

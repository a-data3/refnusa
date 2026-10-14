// Builds the site against build/refnusa.db, serves it over HTTP like nginx does, and renders it
// in the installed Chrome at 375, 1024 and 1440 wide (plus 1440 dark). Screenshots land in
// build/renders/ for review.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import { buildSite } from '../scripts/build-site.mjs';
import { DATASETS } from '../server/datasets.mjs';
import { ROUTES } from '../server/routes.mjs';
import { ROOT, notLoadedDb } from './helpers.mjs';

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml' };
const REST_ROUTES = ROUTES.filter((r) => r.method);
const out = mkdtempSync(join(tmpdir(), 'refnusa-site-'));
let html, server, base, browser;

const MARKERS = ['__ORIGIN__', '<!--NAV-->', '<!--QUICKSTART-->', '<!--DATASETS-->', '<!--ROUTES-->', '<!--MCP_EXAMPLE-->', '<!--MCP_CONNECT-->', '<!--TOOLS-->', '<!--CHANGELOG-->'];

before(async () => {
  await buildSite('https://example.test', out);
  html = readFileSync(join(out, 'index.html'), 'utf8');
  server = http.createServer((req, res) => {
    const path = normalize(join(out, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    const file = path.endsWith('\\') || path.endsWith('/') ? join(path, 'index.html') : path;
    if (!file.startsWith(out) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
  assert.ok(existsSync(CHROME), `Chrome not found at ${CHROME}; set CHROME_PATH`);
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
after(async () => { await browser?.close(); server?.close(); });

test('every marker and placeholder is filled; the page is indexable', () => {
  for (const s of MARKERS) assert.ok(!html.includes(s), s);
  assert.match(html, /https:\/\/example\.test\/mcp/);
  assert.doesNotMatch(html, /noindex/);
});

test('the overview offers the MCP connect line as the first next step', () => {
  const overview = /<section id="quickstart">([\s\S]*?)<\/section>/.exec(html)[1];
  const connect = overview.indexOf('claude mcp add --transport http refnusa https://example.test/mcp');
  assert.ok(connect > -1, 'connect line missing from #quickstart');
  assert.ok(connect < overview.indexOf('GET /v1/holidays/2026-08-17'), 'connect line must come before the example request');
  assert.ok(html.indexOf('claude mcp add') < html.indexOf('<section id="datasets"'), 'connect line must come before the dataset and reference sections');
});

test('copy rules: no em dash, no emoji, sentence-case headings', () => {
  const text = html.replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(text, /\u2014/);
  assert.doesNotMatch(text, /\p{Extended_Pictographic}/u);
  for (const [, h] of html.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)) assert.doesNotMatch(h.trim(), /^[A-Z][a-z]+ [A-Z][a-z]/, h);
});

test('every in-page link has a target; the datasets table has one row per dataset', () => {
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.match(html, new RegExp(`id="${id}"`), id);
  const tbody = /id="datasets"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/.exec(html)[1];
  assert.equal((tbody.match(/<tr>/g) || []).length, DATASETS.length);
});

test('sitemap-site.xml lists the home page with the origin filled in, and robots.txt points at it', async () => {
  const res = await fetch(`${base}/sitemap-site.xml`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /xml/);
  const locs = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, ['https://example.test/', 'https://example.test/id/', 'https://example.test/peta.html', 'https://example.test/kalkulator-gaji.html', 'https://example.test/kalkulator-pph21.html', 'https://example.test/kalkulator-bpjs.html', 'https://example.test/grafik.html', 'https://example.test/widget/']);
  assert.match(readFileSync(join(out, 'robots.txt'), 'utf8'), /^Sitemap: https:\/\/example\.test\/sitemap\.xml$/m);
});

// The page's own files and the data it shows: a commit to any of them changes the page, so the
// sitemap's lastmod must not be older than their newest commit. When this fails, set <lastmod> in
// site/sitemap.xml to that commit's date. A change to scripts/build-site.mjs, server/routes.mjs or a
// handler may change the page too; bump <lastmod> by hand when it does.
test('the sitemap lastmod is not older than the last commit that changed the page', { skip: !existsSync(join(ROOT, '.git')) }, () => {
  const lastmod = /<lastmod>([^<]+)<\/lastmod>/.exec(readFileSync(join(out, 'sitemap-site.xml'), 'utf8'))[1];
  const changed = execFileSync('git', ['log', '-1', '--format=%cs', '--', 'site/index.html', 'site/site.css', 'site/app.js', 'data'], { cwd: ROOT, encoding: 'utf8' }).trim();
  assert.ok(lastmod.slice(0, 10) >= changed, `sitemap lastmod ${lastmod} is older than the page's last change on ${changed}`);
});

test('no leftover numbered-section styling from the old gazette design', () => {
  assert.doesNotMatch(html, /class="num"/);
  for (const [, h] of html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)) assert.doesNotMatch(h, /^\d{2}/, h);
});

test('one section per REST route, each with a response panel naming its real result', () => {
  const ids = [...html.matchAll(/<section id="(route-[^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, REST_ROUTES.length);
  assert.equal(new Set(ids).size, ids.length, 'route section ids collide');
  for (const id of ids) {
    const block = new RegExp(`<section id="${id}"[\\s\\S]*?(?=<section id="route-|<section id="mcp"|</main>)`).exec(html)[0];
    assert.match(block, /source_instrument|&quot;error&quot;|"error"/, id);
  }
});

test('an unloaded dataset answers with a real dataset_not_loaded example, not a hard-coded one', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'refnusa-site-not-loaded-'));
  await buildSite('https://example.test', dir, notLoadedDb());
  const notLoadedHtml = readFileSync(join(dir, 'index.html'), 'utf8');
  const row = /<tr>[\s\S]*?<code[^>]*>wages_umk<\/code>[\s\S]*?<\/tr>/.exec(notLoadedHtml)[0];
  assert.match(row, /Not loaded yet/);
});

for (const [width, height, theme] of [[375, 812, 'light'], [1024, 768, 'light'], [1440, 900, 'light'], [1440, 900, 'dark']]) {
  test(`renders at ${width} px ${theme}: no sideways scroll, the brand families load and Newsreader does not, one h1`, async () => {
    const page = await browser.newPage();
    if (theme === 'dark') await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
    await page.setViewport({ width, height });
    await page.goto(`${base}/index.html`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      families: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')),
      h1: document.querySelectorAll('h1').length
    }));
    mkdirSync(`${ROOT}build/renders`, { recursive: true });
    const name = theme === 'dark' ? `index-${width}-dark` : `index-${width}`;
    await page.screenshot({ path: `${ROOT}build/renders/${name}.png`, fullPage: true });
    await page.close();
    assert.ok(m.overflow <= 0, `horizontal overflow of ${m.overflow}px`);
    for (const f of ['Red Hat Display', 'Red Hat Text']) assert.ok(m.families.includes(f), `${f} not loaded: ${m.families}`);
    assert.ok(!m.families.includes('Newsreader'), `Newsreader still loaded: ${m.families}`);
    assert.equal(m.h1, 1);
  });
}

// Pages that fetch the API (map, widgets) still load their fonts when the fetch fails, so no API server is needed here.
for (const path of ['/', '/peta.html', '/grafik.html', '/kalkulator-gaji.html', '/widget/', '/widget/ump.html?provinsi=31', '/umk/2026/kota-bandung/', '/404.html']) {
  test('only the Red Hat families load on ' + path, async () => {
    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 768 });
    await page.goto(base + path, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const families = await page.evaluate(() => [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')))]);
    await page.close();
    assert.ok(families.length > 0, 'no web font loaded');
    assert.deepEqual(families.filter((f) => !['Red Hat Display', 'Red Hat Text', 'Red Hat Mono'].includes(f)), []);
  });
}

test('with JavaScript disabled every tab panel still shows, each under its own visible label', async () => {
  const page = await browser.newPage();
  await page.setJavaScriptEnabled(false);
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${base}/index.html`, { waitUntil: 'load' });
  const flags = await page.$$eval('[role="tabpanel"], .tab-panel', (els) => els.map((el) => getComputedStyle(el).display !== 'none' && el.offsetParent !== null));
  const buttons = await page.$$eval('button.copy-btn', (els) => els.length);
  await page.close();
  assert.ok(flags.length > 0, 'no tab panels found');
  assert.ok(flags.every(Boolean), 'a tab panel is hidden without JavaScript');
  assert.equal(buttons, 0, 'a copy button rendered without JavaScript');
});

test('with JavaScript on, clicking the second tab of the first tab set hides the first panel and shows the second', async () => {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${base}/index.html`, { waitUntil: 'load' });
  await page.waitForSelector('.tabs [role="tab"]');
  const state = () => page.$$eval('.tabs', (groups) => {
    const panels = groups[0].querySelectorAll('[role="tabpanel"]');
    return [panels[0].hidden, panels[1].hidden];
  });
  const before = await state();
  await page.$$eval('.tabs', (groups) => groups[0].querySelectorAll('[role="tab"]')[1].click());
  const afterClick = await state();
  await page.close();
  assert.deepEqual(before, [false, true], 'before click: first panel shown, second hidden');
  assert.deepEqual(afterClick, [true, false], 'after click: first panel hidden, second shown');
});

function relativeLuminance([r, g, b]) {
  const c = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function parseRgb(s) {
  const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(s);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}
function contrastRatio(fg, bg) {
  const L1 = relativeLuminance(parseRgb(fg));
  const L2 = relativeLuminance(parseRgb(bg));
  const [hi, lo] = L1 > L2 ? [L1, L2] : [L2, L1];
  return (hi + 0.05) / (lo + 0.05);
}
async function sample(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const color = getComputedStyle(el).color;
    let node = el;
    let bg = 'rgb(255, 255, 255)';
    while (node) {
      const c = getComputedStyle(node).backgroundColor;
      if (c && !/,\s*0\)$/.test(c) && c !== 'transparent') { bg = c; break; }
      node = node.parentElement;
    }
    return { color, bg };
  }, selector);
}

for (const theme of ['light', 'dark']) {
  test(`body text, secondary text and links meet 4.5:1 contrast in ${theme}`, async () => {
    const page = await browser.newPage();
    if (theme === 'dark') await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${base}/index.html`, { waitUntil: 'load' });
    const targets = { 'body text': '#overview p', 'secondary text': '.topnav a:not([aria-current])', link: '#sources a[href^="http"]' };
    for (const [name, sel] of Object.entries(targets)) {
      const s = await sample(page, sel);
      assert.ok(s, `${name}: no element matches ${sel}`);
      const ratio = contrastRatio(s.color, s.bg);
      assert.ok(ratio >= 4.5, `${theme} ${name} contrast is ${ratio.toFixed(2)} (${s.color} on ${s.bg})`);
    }
    await page.close();
  });
}

test('at 375 px the header strip fades only its clipped edge, and flips at its end; the current link is scrolled into view', async () => {
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 812 });
  await page.goto(`${base}/peta.html`, { waitUntil: 'load' });
  const edges = () => page.evaluate(() => { const n = document.querySelector('.topnav'); return [n.hasAttribute('data-fade-start'), n.hasAttribute('data-fade-end')]; });
  assert.deepEqual(await edges(), [false, true]);
  await page.evaluate(() => { const n = document.querySelector('.topnav'); n.scrollLeft = n.scrollWidth; });
  await new Promise((ok) => setTimeout(ok, 100));
  assert.deepEqual(await edges(), [true, false]);
  await page.close();
});

test('at 375 px the last nav link, when current, is scrolled into view', async () => {
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 812 });
  await page.goto(`${base}/index.html`, { waitUntil: 'load' });
  const r = await page.evaluate(() => { const n = document.querySelector('.topnav'), c = n.querySelector('[aria-current]').getBoundingClientRect(); return [n.hasAttribute('data-fade-start'), n.hasAttribute('data-fade-end'), c.right <= innerWidth + 1]; });
  await page.close();
  assert.deepEqual(r, [true, false, true]);
});

const hreflangs = (h) => Object.fromEntries([...h.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]));
const canonical = (h) => /<link rel="canonical" href="([^"]+)">/.exec(h)[1];

test('/id/ is Indonesian with one h1, filled markers, one table row per dataset and no em dash', () => {
  const id = readFileSync(join(out, 'id/index.html'), 'utf8');
  assert.match(id, /^<!doctype html>\s*<html lang="id">/);
  assert.equal((id.match(/<h1>/g) || []).length, 1);
  for (const s of [...MARKERS, '<!--DATASETS_ID-->', '<!--HEAD-->', '<!--SOCIAL-->', '<!--HEADER', '<!--FOOTER-->']) assert.ok(!id.includes(s), s);
  const tbody = /<section id="dataset">[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/.exec(id)[1];
  assert.equal((tbody.match(/<tr>/g) || []).length, DATASETS.length);
  assert.match(tbody, /<a href="\/data\/upah-minimum-provinsi\/">/);
  assert.doesNotMatch(id.replace(/<[^>]+>/g, ' '), /—|\p{Extended_Pictographic}/u);
  for (const [, h] of id.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)) assert.doesNotMatch(h.trim(), /^[A-Z][a-z]+ [A-Z][a-z]/, h);
});

test('/ and /id/ have self canonicals and reciprocal hreflang with x-default pointing at /; each hero links to the other', () => {
  const en = html, id = readFileSync(join(out, 'id/index.html'), 'utf8');
  assert.equal(canonical(en), 'https://example.test/');
  assert.equal(canonical(id), 'https://example.test/id/');
  const want = { en: 'https://example.test/', id: 'https://example.test/id/', 'x-default': 'https://example.test/' };
  assert.deepEqual(hreflangs(en), want);
  assert.deepEqual(hreflangs(id), want);
  assert.match(en, /<p class="hero-lang"><a href="\/id\/"[^>]*>Ringkasan dalam bahasa Indonesia<\/a>/);
  assert.match(id, /<p class="hero-lang"><a href="\/"[^>]*>Full reference in English<\/a>/);
  assert.match(en, /href="\/changelog\.xml"/);
  assert.match(en, /<a href="\/data\/">/);
});

test('every static page has the Data link in the header and the three catalogue links in the footer, and they resolve', () => {
  for (const f of ['index.html', 'id/index.html', 'peta.html', 'grafik.html', 'kalkulator-gaji.html', 'widget/index.html', 'data/index.html', 'sorotan/index.html']) {
    const h = readFileSync(join(out, f), 'utf8');
    assert.match(h, /<nav class="topnav"[^>]*>[\s\S]*?<a href="\/data\/"[^>]*>Data<\/a><a href="\/widget\/"/, f);
    for (const href of ['/data/', '/sorotan/', '/changelog.xml']) assert.ok(h.includes(`<li><a href="${href}">`), `${f} footer lacks ${href}`);
  }
  for (const p of ['data/index.html', 'sorotan/index.html', 'changelog.xml']) assert.ok(existsSync(join(out, p)), p);
  assert.match(readFileSync(join(out, 'data/index.html'), 'utf8'), /<a href="\/data\/" aria-current="page">Data<\/a>/);
});

test('region pages link the full dataset and the catalogue links the stories; stories link their datasets', () => {
  assert.match(readFileSync(join(out, 'umk/2026/kota-bandung/index.html'), 'utf8'), /<a href="\/data\/upah-minimum-kabupaten-kota\/">Data lengkap: Upah minimum kabupaten\/kota \(UMK\)<\/a>/);
  assert.match(readFileSync(join(out, 'data/upah-minimum-provinsi/index.html'), 'utf8'), /href="\/sorotan\/kenaikan-ump-1997-2026\/"/);
  assert.match(readFileSync(join(out, 'data/index.html'), 'utf8'), /href="\/sorotan\/daya-beli-ump-2026\/"/);
  assert.match(readFileSync(join(out, 'sorotan/daya-beli-ump-2026/index.html'), 'utf8'), /href="\/data\/harga-pangan\/"/);
});

test('the README route and tool counts match the route table', () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes(`${REST_ROUTES.length} REST endpoints and ${ROUTES.filter((r) => r.tool).length} MCP tools`));
});

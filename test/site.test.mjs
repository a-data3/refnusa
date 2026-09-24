// Builds the site against build/refnusa.db, serves it over HTTP like nginx does, and renders it
// in the installed Chrome at 375 and 1440 wide. Screenshots land in build/renders/ for review.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import { buildSite } from '../scripts/build-site.mjs';
import { DATASETS } from '../server/datasets.mjs';
import { ROOT, notLoadedDb } from './helpers.mjs';

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const out = mkdtempSync(join(tmpdir(), 'refnusa-site-'));
let html, server, base, browser;

before(async () => {
  buildSite('https://example.test', out);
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

test('every marker and placeholder is filled; the page is noindex', () => {
  for (const s of ['__ORIGIN__', '<!--DATASETS-->', '<!--ROUTES-->', '<!--TOOLS-->']) assert.ok(!html.includes(s), s);
  assert.match(html, /https:\/\/example\.test\/mcp/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
});

test('copy rules: no em dash, no emoji, sentence-case headings', () => {
  const text = html.replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(text, /\u2014/);
  assert.doesNotMatch(text, /\p{Extended_Pictographic}/u);
  for (const [, h] of html.matchAll(/<h2[^>]*>(?:<span[^>]*>[^<]*<\/span>\s*)?([^<]+)<\/h2>/g)) assert.doesNotMatch(h.trim(), /^[A-Z][a-z]+ [A-Z][a-z]/, h);
});

test('every in-page link has a target; the datasets table has one row per dataset', () => {
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.match(html, new RegExp(`id="${id}"`), id);
  const tbody = /id="datasets"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/.exec(html)[1];
  assert.equal((tbody.match(/<tr>/g) || []).length, DATASETS.length);
});

test('an unloaded dataset with no note of its own has no note span in its row', () => {
  const dir = mkdtempSync(join(tmpdir(), 'refnusa-site-'));
  buildSite('https://example.test', dir, notLoadedDb());
  const notLoadedHtml = readFileSync(join(dir, 'index.html'), 'utf8');
  const row = /<tr><td[^>]*><code>wages_umk<\/code>[\s\S]*?<\/tr>/.exec(notLoadedHtml)[0];
  assert.doesNotMatch(row, /<span class="note">/);
});

for (const [width, height] of [[375, 812], [1440, 900]]) {
  test(`renders at ${width} px: no sideways scroll, the three families load, one h1`, async () => {
    const page = await browser.newPage();
    await page.setViewport({ width, height });
    await page.goto(`${base}/index.html`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      families: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')),
      h1: document.querySelectorAll('h1').length
    }));
    mkdirSync(`${ROOT}build/renders`, { recursive: true });
    await page.screenshot({ path: `${ROOT}build/renders/index-${width}.png`, fullPage: true });
    await page.close();
    assert.ok(m.overflow <= 0, `horizontal overflow of ${m.overflow}px`);
    for (const f of ['Newsreader', 'IBM Plex Sans', 'IBM Plex Mono']) assert.ok(m.families.includes(f), `${f} not loaded: ${m.families}`);
    assert.equal(m.h1, 1);
  });
}

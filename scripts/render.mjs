// Full-page renders for review: node scripts/render.mjs <baseUrl> <outDir> <name>=<path> ... [--widths 375,1440] [--themes light,dark] [--width 390]
// Writes <name>-<m|d|wNNN>-<light|dark>.png (375 = m, 1440 = d, any other width = wNNN) and prints, per page and size,
// sideways overflow, console errors (CSP violations show up here) and the font families that loaded.
// Exits 1 on any overflow or console error. Chrome: CHROME_PATH or the default install.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
const widths = (flag('--width') ?? flag('--widths') ?? '375,1440').split(',').map(Number);
const themes = (flag('--themes') ?? 'light,dark').split(',');
const [base, outDir, ...pages] = args;
const jobs = pages.map((a) => { const i = a.indexOf('='); return i > 0 ? [a.slice(0, i), a.slice(i + 1)] : null; });
if (!base || !outDir || !pages.length || jobs.includes(null) || widths.some(Number.isNaN)) {
  console.error('usage: node scripts/render.mjs <baseUrl> <outDir> <name>=<path> ... [--widths 375,1440] [--themes light,dark] [--width 390]');
  process.exit(2);
}
const tag = (w) => (w === 375 ? 'm' : w === 1440 ? 'd' : `w${w}`);
mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
let failed = false;
try {
  for (const [name, path] of jobs) {
    for (const width of widths) {
      for (const theme of themes) {
        const page = await browser.newPage();
        const errors = [];
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.setViewport({ width, height: width < 768 ? 812 : 900 });
        await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
        await page.goto(new URL(path, base).href, { waitUntil: 'networkidle0' });
        await page.evaluate(() => document.fonts.ready);
        const { overflow, fonts } = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          fonts: [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')))]
        }));
        const file = `${name}-${tag(width)}-${theme}.png`;
        await page.screenshot({ path: join(outDir, file), fullPage: true });
        const bad = overflow > 0 || errors.length > 0;
        failed ||= bad;
        console.log(`${bad ? 'FAIL' : 'ok  '} ${file} overflow=${overflow}px fonts=[${fonts.join(', ')}]${errors.length ? ` errors=${JSON.stringify(errors)}` : ''}`);
        await page.close();
      }
    }
  }
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);

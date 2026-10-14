// Brand tokens: every text/background pair meets WCAG AA in both themes, and no stylesheet outside the token file hard-codes a colour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { headLinks } from '../scripts/shell.mjs';

const SITE = join(fileURLToPath(new URL('..', import.meta.url)), 'site');
const css = readFileSync(join(SITE, 'tokens.css'), 'utf8');
const vars = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const light = vars(css.slice(css.indexOf(':root {'), css.indexOf('@media (prefers-color-scheme: dark)')));
const darkBlock = css.slice(css.indexOf(':root[data-theme="dark"]'));
const dark = { ...light, ...vars(darkBlock.slice(0, darkBlock.indexOf('}'))) };

const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [text token, background token, minimum]; 4.5 for text, 3 for large figures and the focus ring
const PAIRS = [
  ['--text', '--bg'], ['--text', '--surface'], ['--text', '--surface-2'], ['--text', '--surface-3'],
  ['--text-muted', '--bg'], ['--text-muted', '--surface'], ['--text-muted', '--surface-2'], ['--text-muted', '--surface-3'], ['--text-muted', '--tint'],
  ['--link', '--bg'], ['--link', '--surface'], ['--link', '--tint'], ['--primary', '--surface'], ['--on-primary', '--primary'], ['--on-primary', '--primary-hover'],
  ['--primary-hover', '--primary-soft'], ['--link', '--primary-soft'],
  ['--accent-text', '--surface'], ['--accent-text', '--bg'], ['--accent-text', '--accent-soft'], ['--malam', '--accent'],
  ['--success', '--success-bg'], ['--warning', '--warning-bg'], ['--danger', '--danger-bg'], ['--info', '--info-bg'],
  ['--code-text', '--code-bg'], ['--code-muted', '--code-bg'], ['--code-key', '--code-bg'], ['--code-string', '--code-bg'],
  ['--band-text', '--band-bg'], ['--band-muted', '--band-bg'], ['--band-accent', '--band-bg'],
  ['--bg', '--text'], ['--focus', '--surface', 3], ['--focus', '--bg', 3]
];
for (const [name, theme] of [['light', light], ['dark', dark]]) {
  test(`token pairs meet WCAG AA in ${name}`, () => {
    const resolve = (t) => { let v = theme[t]; while (v?.startsWith('var(')) v = theme[v.slice(4, -1)]; return v; };
    const bad = [];
    for (const [fg, bg, min = 4.5] of PAIRS) {
      const [f, b] = [resolve(fg), resolve(bg)];
      assert.match(f ?? '', /^#[0-9A-Fa-f]{6}$/, `${fg} is not a hex token`);
      assert.match(b ?? '', /^#[0-9A-Fa-f]{6}$/, `${bg} is not a hex token`);
      const r = ratio(f, b);
      if (r < min) bad.push(`${fg} ${f} on ${bg} ${b} = ${r.toFixed(2)} (< ${min})`);
    }
    assert.deepEqual(bad, []);
  });
}

const ROOT = join(SITE, '..');
const walk = (dir, ext) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), ext) : e.name.endsWith(ext) ? [join(dir, e.name)] : []));
const code = [...walk(SITE, '.css'), ...walk(SITE, '.js'), ...walk(SITE, '.html'), ...walk(join(ROOT, 'scripts'), '.mjs'), ...walk(join(ROOT, 'server'), '.mjs')];

test('stylesheets other than tokens.css hold no hard-coded colour', () => {
  const sheets = walk(SITE, '.css').filter((f) => !f.endsWith('tokens.css'));
  assert.ok(sheets.length >= 7);
  for (const f of sheets) {
    const text = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/, f);
  }
});

test('the pre-brand alias tokens are gone from styles, scripts and pages', () => {
  const alias = /--(space-(xs|sm|md|lg|xl|2xl)|on-surface(-variant)?|outline(-variant)?|surface-container(-low)?|primary-container|on-primary-container|code-surface|on-code)(?![\w-])/;
  for (const f of code) assert.doesNotMatch(readFileSync(f, 'utf8'), alias, f);
});

test('no IBM Plex or Newsreader reference in site, scripts or server', () => {
  for (const f of code) assert.doesNotMatch(readFileSync(f, 'utf8'), /plex|newsreader/i, f);
});

test('every static page takes the brand head, and the head links the tokens and preloads the Red Hat fonts', () => {
  for (const f of walk(SITE, '.html')) {
    const t = readFileSync(f, 'utf8');
    assert.ok(t.includes('<!--HEAD-->') || t.includes('/tokens.css'), f);
  }
  const head = headLinks();
  for (const need of ['href="/tokens.css"', 'red-hat-display-var.woff2', 'red-hat-text-var.woff2']) assert.ok(head.includes(need), need);
});

test('no IBM Plex left, and the brand fonts and licence ship', () => {
  for (const f of ['red-hat-display-var.woff2', 'red-hat-text-var.woff2', 'red-hat-mono-var.woff2', 'OFL-red-hat.txt']) assert.ok(readFileSync(join(SITE, 'fonts', f)).length > 1000, f);
  assert.doesNotMatch(css, /Plex/);
});

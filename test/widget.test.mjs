// Embeddable widgets: files, size budget, CSP-safe markup, embed.js origin check, and framing allowed only under /widget/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const FILES = ['index.html', 'sholat.html', 'ump.html', 'embed.js', 'widget.css', 'common.js', 'sholat.js', 'ump.js', 'builder.js', 'builder.css'];

test('widget files exist and each page stays under 30 KB with its assets', () => {
  for (const f of FILES) assert.ok(existsSync(join(ROOT, 'site/widget', f)), f);
  const size = (...fs) => fs.reduce((n, f) => n + statSync(join(ROOT, 'site/widget', f)).size, 0);
  assert.ok(size('sholat.html', 'widget.css', 'common.js', 'sholat.js') < 30720);
  assert.ok(size('ump.html', 'widget.css', 'common.js', 'ump.js') < 30720);
  assert.ok(size('index.html', 'builder.css', 'builder.js', 'common.js') < 30720);
});

test('widget pages carry no inline script, inline handler or style attribute, and link back to Refnusa', () => {
  for (const f of ['index.html', 'sholat.html', 'ump.html']) {
    const html = read(`site/widget/${f}`);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)/i, f);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, f);
    assert.doesNotMatch(html, /\sstyle\s*=/i, f);
  }
  assert.match(read('site/widget/common.js'), /href: 'https:\/\/refnusa\.dev'/);
  assert.match(read('site/widget/sholat.js'), /credit\(\)/);
  assert.match(read('site/widget/ump.js'), /credit\(\)/);
});

test('embed.js has no eval and only accepts resize messages from its own origin and frames', () => {
  const js = read('site/widget/embed.js');
  assert.doesNotMatch(js, /\beval\s*\(|new Function|document\.write|innerHTML|setTimeout\(\s*['"`]/);
  assert.match(js, /e\.origin !== origin/);
  assert.match(js, /contentWindow === e\.source/);
  assert.match(js, /new URL\(script\.src\)\.origin/);
});

test('nginx frames are denied everywhere except the widget pages', () => {
  const conf = read('deploy/vps/nginx/refnusa-https.conf');
  const server = conf.slice(conf.indexOf('listen 443'));
  const widget = /location ~ \^\/widget\/[^\n]*\{([\s\S]*?)\n    \}/.exec(server);
  assert.ok(widget, 'widget location missing');
  const rest = server.replace(widget[0], '');
  assert.match(rest, /frame-ancestors 'none'/);
  assert.match(rest, /X-Frame-Options "DENY"/);
  assert.match(widget[1], /frame-ancestors \*/);
  assert.match(widget[1], /frame-src 'self'/);
  assert.doesNotMatch(widget[1], /X-Frame-Options/);
  assert.match(widget[1], /script-src 'self'/);
  assert.doesNotMatch(widget[1], /unsafe-inline|unsafe-eval/);
  assert.equal((conf.match(/add_header [^\n]*frame-ancestors \*/g) || []).length, 1);
});

test('API answers CORS GET so the widgets also work cross-origin', async () => {
  const { startServer, ip } = await import('./helpers.mjs');
  const s = await startServer();
  try {
    const r = await fetch(`${s.base}/v1/wages/ump?province_code=31`, { headers: { 'x-real-ip': ip() } });
    assert.equal(r.headers.get('access-control-allow-origin'), '*');
  } finally { await s.stop(); }
});

test('widget footers link the official source in a new tab without opener', () => {
  const ump = read('site/widget/ump.js'), sholat = read('site/widget/sholat.js');
  assert.match(ump, /const BPS = 'https:\/\/www\.bps\.go\.id\/id\/statistics-table[^']*';[\s\S]*href: BPS, target: '_blank', rel: 'noopener'/);
  assert.match(sholat, /href: 'https:\/\/kemenag\.go\.id\/nasional\/kriteria-waktu-subuh[^']*', target: '_blank', rel: 'noopener'/);
  assert.ok((ump.match(/withSrc\(/g) || []).length >= 2);
  assert.doesNotMatch(ump, /\bfoot\('/);
});

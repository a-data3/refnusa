// Every schema.org Dataset in the built site must carry what Google's Dataset rich result asks for (GSC 2026-10-19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TEST_SITE } from './helpers.mjs';

const found = [];
const dig = (n, where) => {
  if (Array.isArray(n)) return n.forEach((x) => dig(x, where));
  if (!n || typeof n !== 'object') return;
  if (n['@type'] === 'Dataset') found.push([where, n]);
  Object.values(n).forEach((x) => dig(x, where));
};
(function walk(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'index.html') for (const m of readFileSync(p, 'utf8').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) dig(JSON.parse(m[1]), p);
  }
})(TEST_SITE);

test('every Dataset JSON-LD has name, description, creator, license and url', () => {
  assert.ok(found.length > 1500, `only ${found.length} Dataset blocks found`);
  for (const [p, n] of found) {
    assert.ok(n.name, `${p}: name`);
    assert.ok(typeof n.description === 'string' && n.description.length >= 50, `${p}: description`);
    assert.ok(n.url, `${p}: url`);
    assert.ok([n.creator].flat().every((c) => c?.name) && n.creator, `${p}: creator`);
    assert.ok(n.license, `${p}: license`);
    assert.equal(n.isAccessibleForFree, true, `${p}: isAccessibleForFree`);
  }
});

test('license anchors point at a real #lisensi section', () => {
  const anchors = new Set(found.map(([, n]) => n.license).filter((l) => l.endsWith('#lisensi')));
  assert.ok(anchors.size > 0);
  for (const a of anchors) {
    const path = new URL(a).pathname;
    assert.match(readFileSync(join(TEST_SITE, path, 'index.html'), 'utf8'), /id="lisensi"/, a);
  }
});

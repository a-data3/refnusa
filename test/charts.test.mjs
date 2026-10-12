import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROUTES } from '../server/routes.mjs';
import { ROOT, startServer, api } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

const file = join(ROOT, 'site/charts.js');

test('charts.js parses as a module', () => {
  execFileSync(process.execPath, ['--check', file]);
});

test('every API path charts.js calls exists in ROUTES', () => {
  const src = readFileSync(file, 'utf8');
  const paths = [...new Set([...src.matchAll(/['"`](\/v1\/[a-z0-9\-/]+)/g)].map((m) => m[1].replace(/\/$/, '')))];
  assert.ok(paths.length >= 8, 'expected the chart page to call several endpoints');
  const known = ROUTES.filter((r) => r.method === 'GET').map((r) => r.path);
  for (const p of paths) assert.ok(known.includes(p), `${p} is not a GET route`);
});

test('charts.js has no inline style attribute and no inline script hooks (CSP)', () => {
  const src = readFileSync(file, 'utf8');
  assert.doesNotMatch(src, /setAttribute\(['"]style|innerHTML|eval\(/);
});

test('TER brackets: one request returns contiguous brackets that agree with the per-income lookup', async () => {
  const all = (await api(s.base, '/v1/tax/pph21-ter/brackets')).body.brackets;
  for (const c of ['A', 'B', 'C']) {
    const b = all.filter((r) => r.category === c);
    assert.ok(b.length > 10 && b[0].lower_idr === 0 && b.at(-1).upper_idr === null);
    for (let i = 1; i < b.length; i++) assert.equal(b[i].lower_idr, b[i - 1].upper_idr + 1);
    const mid = (await api(s.base, `/v1/tax/pph21-ter?category=${c}&income_idr=${b[5].lower_idr}`)).body;
    assert.equal(mid.rate_percent, b[5].rate_percent);
  }
  assert.equal((await api(s.base, '/v1/tax/pph21-ter/brackets?category=D')).status, 400);
});

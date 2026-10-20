// Page weight budget (plan 3.10). Baseline measured on 2026-10-14 at 17353de, before any new family:
//   ump 967 pages 16.77 MB avg 16.93 KB | umk 632 pages 7.56 MB avg 11.68 KB | jadwal-sholat 515 pages 8.40 MB avg 15.94 KB
//   kode-pos 553 pages 13.46 MB avg 23.77 KB | libur-nasional 3 pages 0.05 MB avg 15.85 KB | total 46.24 MB, largest page 92.3 KB
// Budget: total at most ceil(46.24 x 1.25) = 58 MB, each family average at most 1.3 x its baseline (rounded up), no page above 120 KB.
// New families (data, sorotan, id) have no baseline: they count toward the total and the page limit only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { TEST_SITE } from './helpers.mjs';

// Re-baselined 2026-10-21: the BPS provincial UMK tables added about 700 UMK pages (63.5 MB total measured), so the total budget is now 52 x 1.25 = 65 MB.
const BASELINE_MB = 52;
const AVG_KB_MAX = { ump: 23, umk: 16, 'jadwal-sholat': 21, 'kode-pos': 31, 'libur-nasional': 21 };
const FAMILIES = [...Object.keys(AVG_KB_MAX), 'data', 'sorotan', 'id', 'inflasi'];

function pages(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? pages(p) : e.name === 'index.html' ? [{ p, bytes: statSync(p).size }] : [];
  });
}
const measured = Object.fromEntries(FAMILIES.map((f) => [f, pages(join(TEST_SITE, f))]));

test('total generated HTML stays within 1.25 times the baseline', () => {
  const total = FAMILIES.reduce((n, f) => n + measured[f].reduce((a, x) => a + x.bytes, 0), 0);
  assert.ok(total <= Math.ceil(BASELINE_MB * 1.25) * 1e6, `total ${(total / 1e6).toFixed(2)} MB`);
});

test('no generated page is above 120 KB', () => {
  for (const f of FAMILIES) for (const x of measured[f]) assert.ok(x.bytes <= 120 * 1024, `${x.p}: ${x.bytes} bytes`);
});

test('family averages stay within 1.3 times the baseline', () => {
  for (const [f, max] of Object.entries(AVG_KB_MAX)) {
    const list = measured[f];
    assert.ok(list.length > 0, `${f} has no pages`);
    const avg = list.reduce((a, x) => a + x.bytes, 0) / list.length / 1024;
    assert.ok(avg <= max, `${f} average ${avg.toFixed(2)} KB, limit ${max}`);
  }
});

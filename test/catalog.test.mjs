import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATASETS } from '../server/datasets.mjs';
import { ROOT } from './helpers.mjs';

const catalog = JSON.parse(readFileSync(join(ROOT, 'data/catalog.json'), 'utf8'));
const schema = readFileSync(join(ROOT, 'server/schema.sql'), 'utf8');
const tables = new Set([...schema.matchAll(/CREATE TABLE (\w+)/g)].map((m) => m[1]));
const entries = Object.entries(catalog);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const CADENCE = ['daily', 'weekly', 'monthly', 'yearly', 'on_issue', 'static', 'computed'];

test('the catalogue covers every dataset and nothing else', () => {
  assert.deepEqual(Object.keys(catalog).sort(), DATASETS.map(([id]) => id).sort());
});

test('slugs are unique and URL-safe', () => {
  const slugs = entries.map(([, e]) => e.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const s of slugs) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test('text fields have the sizes the pages rely on', () => {
  for (const [id, e] of entries) {
    assert.ok(e.description.length >= 50 && e.description.length <= 400, `${id} description ${e.description.length}`);
    assert.ok(e.caveat.length > 0 && e.caveat.length <= 160, `${id} caveat ${e.caveat.length}`);
    for (const k of ['title', 'publisher', 'licence', 'cadence_note', 'fallback']) assert.ok(e[k]?.trim(), `${id} ${k}`);
    assert.ok(Array.isArray(e.keywords) && e.keywords.length > 0, `${id} keywords`);
    assert.match(e.source_url, /^https:\/\//, `${id} source_url`);
    assert.ok(e.licence_url === null || /^https:\/\//.test(e.licence_url), `${id} licence_url`);
    assert.ok(['Sumber resmi', 'Sumber data', 'Dasar metode'].includes(e.source_label), `${id} source_label`);
    assert.ok(e.hub === null || /^\/[a-z-]+\/$/.test(e.hub), `${id} hub`);
  }
});

test('cadence, age limit and dates are valid', () => {
  for (const [id, e] of entries) {
    assert.ok(CADENCE.includes(e.cadence), `${id} cadence`);
    assert.ok(Number.isInteger(e.max_age_days) && e.max_age_days > 0, `${id} max_age_days`);
    assert.ok(e.next_expected === null || isDate(e.next_expected), `${id} next_expected`);
    assert.ok(e.checked === null || isDate(e.checked), `${id} checked`);
  }
});

test('files are data files that record when they were retrieved', () => {
  for (const [id, e] of entries) {
    for (const f of e.files) {
      assert.match(f, /^[a-z0-9.-]+\.(json|tsv)$/, `${id} file ${f}`);
      // food-prices.meta.json arrives with B2, so a missing file is allowed here (build-db checks existence later).
      if (existsSync(join(ROOT, 'data', f))) {
        assert.match(JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8')).retrieved ?? '', /^\d{4}-\d{2}-\d{2}$/, `${f} has no top-level retrieved`);
      }
    }
    if (e.files.length === 0) assert.ok(e.checked, `${id} has no file, so it needs a checked date`);
  }
});

test('download tables exist in the schema and their names are unique', () => {
  const names = [];
  for (const [id, e] of entries) {
    for (const d of e.downloads) {
      assert.ok(tables.has(d.table), `${id}: no table ${d.table}`);
      assert.match(d.file, /^[a-z0-9]+(-[a-z0-9]+)*$/);
      names.push(d.file);
    }
  }
  assert.equal(new Set(names).size, names.length);
});

test('no value holds an em dash or a pictographic character', () => {
  const bad = /\u2014|\p{Extended_Pictographic}/u;
  const walk = (v, where) => {
    if (typeof v === 'string') assert.ok(!bad.test(v), `${where}: ${v.slice(0, 60)}`);
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`);
  };
  walk(catalog, 'catalog');
});

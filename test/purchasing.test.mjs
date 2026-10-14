import test from 'node:test';
import assert from 'node:assert/strict';
import { unitsFor, timesFor, PP_ITEMS, PP_METHOD, PP_CAVEAT, COMPARE_CAVEAT } from '../site/purchasing.js';

test('unitsFor rounds down and refuses a missing or zero price', () => {
  assert.equal(unitsFor(4482914, 15000), 298);
  assert.equal(unitsFor(4482914, 0), null);
  assert.equal(unitsFor(4482914, undefined), null);
  assert.equal(unitsFor(0, 15000), null);
});

test('timesFor keeps one decimal, rounded down', () => {
  assert.equal(timesFor(4482914, 575499), 7.7);
  assert.equal(timesFor(4482914, 0), null);
  assert.equal(timesFor(null, 575499), null);
});

test('five staples and the fixed sentences', () => {
  assert.deepEqual(PP_ITEMS.map((i) => i.code), ['beras', 'telur_ayam', 'daging_ayam', 'gula_pasir', 'minyak_goreng']);
  for (const s of [PP_METHOD, PP_CAVEAT, COMPARE_CAVEAT]) assert.doesNotMatch(s, /—|!/);
});

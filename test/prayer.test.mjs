import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { prayerTimes } from '../server/prayer.mjs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

const method = JSON.parse(readFileSync(`${ROOT}data/prayer-method.json`, 'utf8'));
const REF = `${ROOT}data/prayer-reference.json`;
const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the six times come in order on an ordinary day in Jakarta', () => {
  const t = prayerTimes('2026-03-01', -6.172913, 106.818696, 7, 5, method);
  const order = ['fajr', 'sunrise', 'dzuhur', 'ashr', 'maghrib', 'isha'].map((k) => toMin(t[k]));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(toMin(t.dzuhur) > 11 * 60 + 40 && toMin(t.dzuhur) < 12 * 60 + 20, t.dzuhur);
});

test('within 2 minutes of the published Kemenag schedule for Jakarta', { skip: !existsSync(REF) && 'scout task D4 found no Kemenag schedule; the controller rules on this' }, () => {
  const ref = JSON.parse(readFileSync(REF, 'utf8'));
  const keys = { subuh: 'fajr', terbit: 'sunrise', dzuhur: 'dzuhur', ashar: 'ashr', maghrib: 'maghrib', isya: 'isha' };
  for (const row of ref.rows) {
    const t = prayerTimes(row.date, -6.172913, 106.818696, 7, 5, method);
    for (const [kemenag, ours] of Object.entries(keys)) {
      const delta = Math.abs(toMin(t[ours]) - toMin(row[kemenag]));
      assert.ok(delta <= 2, `${row.date} ${kemenag}: ours ${t[ours]}, Kemenag ${row[kemenag]}, delta ${delta} min`);
    }
  }
});

test('GET /v1/prayer-times labels the method and falls back to the parent kabupaten', async () => {
  const r = await api(s.base, '/v1/prayer-times?city_code=31.71&date=2026-03-01');
  assert.equal(r.status, 200);
  assert.equal(r.body.timezone, 'WIB');
  assert.equal(r.body.method, 'computed, not an official Kemenag feed');
  for (const k of ['fajr', 'sunrise', 'dzuhur', 'ashr', 'maghrib', 'isha']) assert.match(r.body[k], /^\d{2}:\d{2}$/);
  const kel = await api(s.base, '/v1/prayer-times?city_code=31.71.01.1002&date=2026-03-01');
  assert.equal(kel.body.city_code, '31.71');
  assert.equal(kel.body.dzuhur, r.body.dzuhur);
  assert.equal((await api(s.base, '/v1/prayer-times?city_code=31&date=2026-03-01')).status, 400);
  assert.equal((await api(s.base, '/v1/prayer-times?city_code=99.99&date=2026-03-01')).status, 404);
});

test('WITA and WIT cities use their own offset', async () => {
  assert.equal((await api(s.base, '/v1/prayer-times?city_code=51.71&date=2026-03-01')).body.timezone, 'WITA');
  assert.equal((await api(s.base, '/v1/prayer-times?city_code=81.71&date=2026-03-01')).body.timezone, 'WIT');
});

test('MCP get_prayer_times', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_prayer_times', arguments: { city_code: '32.73', date: '2026-03-01' } });
  assert.equal(r.body.result.structuredContent.city_name, 'Kota Bandung');
});

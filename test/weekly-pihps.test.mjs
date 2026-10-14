// scripts/weekly-pihps.mjs run|ping against a temp copy of the app, a temp state and a local stub of PIHPS / IndexNow.
// The CLI runs as a child process so the stub servers in this process keep answering.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './helpers.mjs';

const FIX = fileURLToPath(new URL('./fixtures/pihps/', import.meta.url));
const grid = JSON.parse(readFileSync(`${FIX}grid.json`, 'utf8'));
const MONS = { Jan: 'Jan', Feb: 'Feb', Mar: 'Mar', Apr: 'Apr', May: 'Mei', Jun: 'Jun', Jul: 'Jul', Aug: 'Agt', Sep: 'Sep', Oct: 'Okt', Nov: 'Nov', Dec: 'Des' };
const ORIGIN = 'https://example.test';
const DEAD = 'http://127.0.0.1:1'; // nothing listens: the fetch fails and the run continues with the stored snapshot
const FOOD = ['food-prices-latest.tsv', 'food-prices.meta.json', 'food-prices.tsv'];

function pihpsStub(thin) { // the same answers as test/food.test.mjs
  const srv = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    res.setHeader('Content-Type', 'application/json');
    if (u.pathname.endsWith('GetCommoditiesTree')) return res.end(readFileSync(`${FIX}tree.json`));
    if (u.pathname.endsWith('GetRefPriceType')) return res.end(readFileSync(`${FIX}pricetypes.json`));
    const q = u.searchParams;
    const [mon, day, year] = q.get('tanggal').replace(',', '').split(' ');
    let ids = grid[q.get('priceType') === '2' ? 'modern' : 'tradisional'];
    if (thin) ids = ids.slice(0, Math.floor(ids.length * 0.4));
    const base = 10000 + q.get('commodity').length * 1000;
    res.end(JSON.stringify({ data: ids.map((id) => ({ ProvID: id, Provinsi: `Prov ${id} `, Tanggal: `${day} ${MONS[mon]} ${year.slice(2)}`, Nilai: base + id * 50, SemuaProvinsi: base + 500 })) }));
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}
const url = (srv) => `http://127.0.0.1:${srv.address().port}`;
const node = (script, args, env = {}) => new Promise((resolve) => {
  execFile(process.execPath, ['--disable-warning=ExperimentalWarning', isAbsolute(script) ? script : join(ROOT, script), ...args], { maxBuffer: 1 << 26, env: { ...process.env, PIHPS_PACE_MS: '0', PIHPS_BACKOFF_MS: '0', PUBLIC_ORIGIN: ORIGIN, ...env } },
    (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr }));
});

const days = (d) => readdirSync(d).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f));

test('weekly-pihps run: READY with changed URLs; same data is "no new data"; a half-size snapshot fails with no READY', { timeout: 300000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'weekly-'));
  const app = `${dir}/app`;
  const srv = await pihpsStub(false);
  const thin = await pihpsStub(true);
  const opts = (state) => ['run', '--app', app, '--state', state, '--live-site', `${app}/livesite`, '--live-db', `${app}/build/refnusa.db`];
  try {
    mkdirSync(app);
    for (const n of ['data', 'scripts', 'server', 'site']) cpSync(join(ROOT, n), `${app}/${n}`, { recursive: true });
    cpSync(join(ROOT, 'package.json'), `${app}/package.json`);

    // The app starts from stub-shaped food data dated like the newest monthly row, built into a "live" DB and site.
    const seed = await node(`${app}/scripts/fetch-pihps.mjs`, [`${dir}/seed`, '--latest'], { PIHPS_BASE: url(srv), FOOD_DATA_DIR: `${dir}/seed-data` });
    assert.equal(seed.code, 0, seed.stderr);
    for (const f of FOOD.slice(0, 2)) cpSync(`${dir}/seed-data/${f}`, `${app}/data/${f}`);
    const latest = `${app}/data/food-prices-latest.tsv`;
    const was = readFileSync(`${app}/data/food-prices.tsv`, 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t')[1]).sort().at(-1); // the loader wants latest >= monthly
    writeFileSync(latest, readFileSync(latest, 'utf8').replace(/^\d{4}-\d{2}-\d{2}\t/gm, `${was}\t`));
    const meta = JSON.parse(readFileSync(`${app}/data/food-prices.meta.json`, 'utf8'));
    writeFileSync(`${app}/data/food-prices.meta.json`, JSON.stringify({ ...meta, observed_on_max: was }));
    const old = Object.fromEntries(FOOD.map((f) => [f, readFileSync(`${app}/data/${f}`, 'utf8')]));
    const bdb = await node(`${app}/scripts/build-db.mjs`, []);
    assert.equal(bdb.code, 0, bdb.stderr);
    const bst = await node(`${app}/scripts/build-site.mjs`, [ORIGIN, `${app}/livesite`]);
    assert.equal(bst.code, 0, bst.stderr);

    // 1. New data: READY, and the changed list names real sitemap URLs.
    const state = `${dir}/state`;
    const first = await node(`${app}/scripts/weekly-pihps.mjs`, opts(state), { PIHPS_BASE: url(srv) });
    assert.equal(first.code, 0, first.stdout + first.stderr);
    assert.equal(readFileSync(`${state}/work/READY`, 'utf8').split('\n')[0], 'dev');
    const changed = readFileSync(`${state}/work/changed-urls.txt`, 'utf8').trim().split('\n');
    assert.ok(changed.length > 0 && changed.every((u) => u.startsWith(`${ORIGIN}/`)), changed.slice(0, 3).join(' '));
    assert.equal(days(`${state}/pihps-latest`).length, 1);
    assert.ok(readdirSync(`${state}/pihps-history`).some((f) => /^1_\d{4}-\d{2}-01\.json$/.test(f)), 'current month fetched');
    assert.equal(JSON.parse(readFileSync(`${state}/last-run.json`, 'utf8')).status, 'ready');
    assert.equal(readFileSync(`${app}/data/food-prices-latest.tsv`, 'utf8'), old[FOOD[0]], 'the live app tree is untouched');

    // 2. What the swap would do, then the same data again, PIHPS unreachable: "no new data", no READY.
    for (const f of FOOD) cpSync(`${state}/work/app/data/${f}`, `${app}/data/${f}`);
    const second = await node(`${app}/scripts/weekly-pihps.mjs`, opts(state), { PIHPS_BASE: DEAD });
    assert.equal(second.code, 0, second.stdout + second.stderr);
    assert.match(second.stdout, /no new data/);
    assert.match(second.stderr, /fetch failed/);
    assert.equal(existsSync(`${state}/work/READY`), false);

    // 3. A snapshot with 40 percent of the rows: exit 1, no READY.
    for (const f of FOOD) writeFileSync(`${app}/data/${f}`, old[f]);
    const state3 = `${dir}/state3`;
    assert.equal((await node(`${app}/scripts/fetch-pihps.mjs`, [`${state3}/pihps-latest`, '--latest', '--fetch-only'], { PIHPS_BASE: url(thin) })).code, 0);
    const third = await node(`${app}/scripts/weekly-pihps.mjs`, opts(state3), { PIHPS_BASE: DEAD });
    assert.equal(third.code, 1, third.stdout);
    assert.equal(existsSync(`${state3}/work/READY`), false);
    assert.equal(JSON.parse(readFileSync(`${state3}/last-run.json`, 'utf8')).status, 'failed');

    // 4. Not enough disk: exit 1 before anything is built.
    const fourth = await node(`${app}/scripts/weekly-pihps.mjs`, opts(`${dir}/state4`), { PIHPS_BASE: DEAD, MIN_FREE_MB: '99999999' });
    assert.equal(fourth.code, 1);
    assert.match(fourth.stderr, /MB free/);
  } finally { srv.close(); thin.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('weekly-pihps ping: posts changed URLs to IndexNow in batches of 10,000 once, a failing endpoint is only a warning', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'weekly-'));
  const posts = [];
  let status = 200;
  const idx = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { posts.push(JSON.parse(body)); res.statusCode = status; res.end(); });
  });
  await new Promise((r) => idx.listen(0, '127.0.0.1', r));
  const env = { INDEXNOW_URL: `http://127.0.0.1:${idx.address().port}/indexnow` };
  const args = ['ping', '--state', dir];
  try {
    mkdirSync(`${dir}/work`, { recursive: true });
    writeFileSync(`${dir}/work/changed-urls.txt`, `${Array.from({ length: 10001 }, (_, i) => `${ORIGIN}/p/${i}`).join('\n')}
`);
    assert.equal((await node('scripts/weekly-pihps.mjs', args, env)).code, 0);
    assert.equal(posts.length, 0, 'nothing is sent before a swap');

    writeFileSync(`${dir}/work/SWAPPED`, 'x');
    const sent = await node('scripts/weekly-pihps.mjs', args, env);
    assert.equal(sent.code, 0, sent.stderr);
    assert.deepEqual(posts.map((p) => p.urlList.length), [10000, 1]);
    assert.equal(posts[0].host, 'example.test');
    assert.equal(posts[0].key, 'b47cb41bdceefa41d1212d515ea837c4');
    assert.equal(posts[0].keyLocation, `${ORIGIN}/b47cb41bdceefa41d1212d515ea837c4.txt`);
    assert.match(sent.stdout, /HTTP 200/);
    assert.equal(existsSync(`${dir}/work/SWAPPED`), false);
    assert.equal((await node('scripts/weekly-pihps.mjs', args, env)).code, 0);
    assert.equal(posts.length, 2, 'sent once');

    status = 500;
    writeFileSync(`${dir}/work/SWAPPED`, 'x');
    const failed = await node('scripts/weekly-pihps.mjs', args, env);
    assert.equal(failed.code, 0);
    assert.match(failed.stdout, /HTTP 500/);
    writeFileSync(`${dir}/work/SWAPPED`, 'x');
    assert.equal((await node('scripts/weekly-pihps.mjs', args, { INDEXNOW_URL: 'http://127.0.0.1:1/x' })).code, 0, 'unreachable endpoint');
  } finally { idx.close(); rmSync(dir, { recursive: true, force: true }); }
});

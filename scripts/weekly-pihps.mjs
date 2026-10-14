// Weekly PIHPS food-price refresh, run by refnusa-pihps.service (deploy/vps/systemd) as the unprivileged user refnusa-sync.
//   node scripts/weekly-pihps.mjs run  [--app DIR] [--state DIR] [--live-site DIR] [--live-db FILE]
//   node scripts/weekly-pihps.mjs ping [--state DIR]
// run: builds the new DB and site in <state>/work and writes <state>/work/READY; the root step (deploy/vps/pihps-swap.sh) installs them.
//   Exit 0 when READY is written or there is no new data, 1 on failure. Writes nothing outside --state.
// ping: after a swap (<state>/work/SWAPPED), POSTs the changed URLs (work/changed-urls.txt) to IndexNow. Exit 0 always.
// Env: PUBLIC_ORIGIN (from /etc/refnusa/env), INDEXNOW_URL, MIN_FREE_MB (800), PIHPS_BASE and friends (read by fetch-pihps.mjs).
// Output goes to stdout/stderr, which systemd sends to journald (SyslogIdentifier=refnusa-pihps).
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

// Public by design; must equal INDEXNOW_KEY in deploy/vps/deploy.sh (the deploy-kit test checks).
const INDEXNOW_KEY = 'b47cb41bdceefa41d1212d515ea837c4';
const NODE = [process.execPath, '--max-old-space-size=400', '--disable-warning=ExperimentalWarning']; // the children run one at a time beside the parent, so 400M each fits MemoryMax=900M
const log = (m) => console.log(m);
const warn = (m) => console.error(`warning: ${m}`);
const wibToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

const arg = (argv, name, def) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : def; };

function sh(args, env = {}) { // runs node with inherited output; returns the exit code
  const r = spawnSync(NODE[0], [...NODE.slice(1), ...args], { stdio: 'inherit', env: { ...process.env, ...env } });
  return r.status ?? 1;
}

const walk = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => `${e.parentPath ?? e.path}/${e.name}`.replaceAll('\\', '/'));
const htmlOf = (root) => { // relative path -> sha256
  const out = new Map();
  const base = root.replaceAll('\\', '/').replace(/\/$/, '');
  if (existsSync(root)) for (const f of walk(root)) if (f.endsWith('.html')) out.set(f.slice(base.length + 1), createHash('sha256').update(readFileSync(f)).digest('hex'));
  return out;
};
const urlOfFile = (rel) => (rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? `/${rel.slice(0, -10)}` : `/${rel.slice(0, -5)}`);
const sitemapLocs = (site) => new Set(readdirSync(site).filter((n) => /^sitemap-.*\.xml$/.test(n)).flatMap((n) => [...readFileSync(`${site}/${n}`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])));
const count = (db, sql) => db.prepare(sql).get().n;

export function run(argv, env = process.env) {
  const app = arg(argv, '--app', '/opt/refnusa/app');
  const state = arg(argv, '--state', '/var/lib/refnusa-sync');
  const liveSite = arg(argv, '--live-site', '/var/www/refnusa/site');
  const liveDb = arg(argv, '--live-db', env.DB_PATH ?? `${app}/build/refnusa.db`);
  const work = `${state}/work`;
  const latest = `${state}/pihps-latest`;
  const history = `${state}/pihps-history`;
  const origin = (env.PUBLIC_ORIGIN ?? '').replace(/\/$/, '');
  const record = (status, extra = {}) => writeFileSync(`${state}/last-run.json`, `${JSON.stringify({ at: new Date().toISOString(), status, ...extra })}\n`);
  try {
    if (!/^https?:\/\/[a-z0-9.:-]+$/i.test(origin)) throw new Error('PUBLIC_ORIGIN is not set to https://host');
    mkdirSync(state, { recursive: true });
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    mkdirSync(latest, { recursive: true });
    mkdirSync(history, { recursive: true });

    const minFree = Number(env.MIN_FREE_MB ?? 800);
    const s = statfsSync(state);
    const freeMb = Math.floor((s.bavail * s.bsize) / 1048576);
    if (freeMb < minFree) throw new Error(`only ${freeMb} MB free in ${state}, need ${minFree}`);

    // A fresh copy of the app tree (not the DB): the live tree is never written.
    for (const name of ['server', 'scripts', 'data', 'site', 'package.json', 'BUILD_ID']) if (existsSync(`${app}/${name}`)) cpSync(`${app}/${name}`, `${work}/app/${name}`, { recursive: true });
    const buildId = existsSync(`${app}/BUILD_ID`) ? readFileSync(`${app}/BUILD_ID`, 'utf8').trim() : 'dev';
    log(`build ${buildId}; work copy in ${work}/app`);
    const fetchScript = `${work}/app/scripts/fetch-pihps.mjs`;
    const dataDir = `${work}/app/data`;
    const fenv = { FOOD_DATA_DIR: dataDir };

    // 1. Fetch the snapshot. A failure is logged and the run goes on with the newest stored snapshot.
    const fetched = sh([fetchScript, latest, '--latest', '--fetch-only'], fenv) === 0;
    if (!fetched) warn('PIHPS snapshot fetch failed; continuing with the newest stored snapshot');
    const days = readdirSync(latest).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f)).sort();
    for (const old of days.slice(0, -8)) rmSync(`${latest}/${old}`, { recursive: true, force: true });

    // 2. Monthly rows, only after the snapshot fetch worked and only when the current month is missing.
    const ym = wibToday().slice(0, 7);
    if (fetched && !readdirSync(history).some((f) => f.endsWith(`_${ym}-01.json`))) {
      if (sh([fetchScript, history, ym, ym, '--fetch-only'], fenv) !== 0) warn(`monthly fetch for ${ym} failed`);
    }

    // 3. Rebuild the data files: 3 means nothing newer than data/.
    const code = sh([fetchScript, latest, '--latest', '--no-fetch'], fenv);
    if (code === 3) { log('no new data'); record('no-new-data'); return 0; }
    if (code !== 0) throw new Error('rebuilding the latest snapshot failed (see above)');
    if (sh([fetchScript, history, '--no-fetch'], fenv) !== 0) throw new Error('rebuilding the monthly series failed');

    // 4. Build the DB and the site.
    if (sh([`${work}/app/scripts/build-db.mjs`]) !== 0) throw new Error('build-db failed');
    if (sh([`${work}/app/scripts/build-site.mjs`, origin, `${work}/site`]) !== 0) throw new Error('build-site failed');

    // 5. Smoke checks against the live DB and site.
    const db = new DatabaseSync(`${work}/app/build/refnusa.db`, { readOnly: true });
    const datasets = count(db, 'SELECT COUNT(*) AS n FROM datasets');
    const rows = count(db, 'SELECT COUNT(*) AS n FROM food_prices_latest');
    db.close();
    if (datasets < 20) throw new Error(`smoke: ${datasets} dataset rows, need 20`);
    if (existsSync(liveDb)) {
      const live = new DatabaseSync(liveDb, { readOnly: true });
      const liveRows = count(live, 'SELECT COUNT(*) AS n FROM food_prices_latest');
      live.close();
      if (rows * 2 < liveRows) throw new Error(`smoke: ${rows} snapshot rows, live DB has ${liveRows}`);
    }
    const fresh = htmlOf(`${work}/site`);
    const old = htmlOf(liveSite);
    if (existsSync(liveSite) && fresh.size !== old.size) throw new Error(`smoke: ${fresh.size} pages, live site has ${old.size}`);
    if (!existsSync(`${work}/site/sitemap.xml`) || !readdirSync(`${work}/site`).some((n) => /^sitemap-.*\.xml$/.test(n))) throw new Error('smoke: sitemap missing');
    if (walk(`${work}/site`).length === 0 || readdirSync(`${work}/site`, { recursive: true, withFileTypes: true }).some((e) => e.isSymbolicLink())) throw new Error('smoke: site is empty or holds a symlink');

    // 6. Changed pages by hash, as sitemap URLs.
    const locs = sitemapLocs(`${work}/site`);
    const changed = [...fresh].filter(([rel, h]) => old.get(rel) !== h).map(([rel]) => `${origin}${urlOfFile(rel)}`).filter((u) => locs.has(u)).sort();
    writeFileSync(`${work}/changed-urls.txt`, changed.length ? `${changed.join('\n')}\n` : '');
    const meta = JSON.parse(readFileSync(`${dataDir}/food-prices.meta.json`, 'utf8'));
    writeFileSync(`${work}/READY`, `${buildId}\n${meta.observed_on_max}\n`);
    log(`ready: snapshot ${meta.observed_on_max}, ${rows} rows, ${changed.length} changed pages`);
    record('ready', { snapshot: meta.observed_on_max, changed: changed.length });
    return 0;
  } catch (err) {
    console.error(`failed: ${err.message}`);
    try { rmSync(`${work}/READY`, { force: true }); record('failed', { error: err.message }); } catch { /* state may be unwritable */ }
    return 1;
  }
}

export async function ping(argv, env = process.env) {
  const work = `${arg(argv, '--state', '/var/lib/refnusa-sync')}/work`;
  try {
    if (!existsSync(`${work}/SWAPPED`)) { log('ping: nothing swapped, nothing to send'); return 0; }
    const origin = (env.PUBLIC_ORIGIN ?? '').replace(/\/$/, '');
    const urls = existsSync(`${work}/changed-urls.txt`) ? readFileSync(`${work}/changed-urls.txt`, 'utf8').split('\n').filter(Boolean) : [];
    rmSync(`${work}/SWAPPED`, { force: true }); // sent once
    if (!urls.length) { log('ping: no changed pages'); return 0; }
    const host = new URL(origin).host;
    for (let i = 0; i < urls.length; i += 10000) {
      const batch = urls.slice(i, i + 10000);
      try {
        const res = await fetch(env.INDEXNOW_URL ?? 'https://api.indexnow.org/indexnow', {
          method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(30000),
          body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${origin}/${INDEXNOW_KEY}.txt`, urlList: batch })
        });
        log(`ping: IndexNow batch ${i / 10000 + 1}, HTTP ${res.status}, ${batch.length} URLs`);
      } catch (err) { warn(`IndexNow batch ${i / 10000 + 1} failed: ${err.message}`); }
    }
  } catch (err) { warn(`ping failed: ${err.message}`); }
  return 0;
}

if (import.meta.main) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'run') process.exitCode = run(rest);
  else if (cmd === 'ping') process.exitCode = await ping(rest);
  else { console.error(`usage: node ${fileURLToPath(import.meta.url)} run|ping [--app DIR] [--state DIR] [--live-site DIR] [--live-db FILE]`); process.exitCode = 2; }
}

# Refnusa build night implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: the planner runs this plan with
> `.claude/superpowers/subagent-driven-development.md`. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Put Refnusa live on the shared VPS at `https://refnusa.43-156-92-70.sslip.io`: a docs page, the REST routes and the twelve MCP tools of `PRODUCT-SPEC.md`, every record carrying `source_instrument` and `effective_date`, datasets loaded in the brief's priority order, honest "not loaded yet" answers for the rest.

**Architecture:** One zero-dependency Node 24 service (`server/`) serves REST and MCP from a single route table, reading one SQLite file built locally from `data/*.json` and the cached cahyadsn dumps. nginx serves the static docs page and proxies the API paths. The deploy kit is TiadaKesan's, copied and renamed.

**Tech Stack:** Node v24.14.0 (`node:http`, `node:sqlite`, `node:test`), nginx 1.24, certbot 2.9, systemd. Dev only: `puppeteer-core`, `@modelcontextprotocol/sdk`, fontsource packages.

**Spec:** `docs/superpowers/specs/2026-09-23-vps-build-design.md` (delta) over `PRODUCT-SPEC.md` and `docs/superpowers/specs/2026-09-23-build-night-brief.md` (the operator's words win).

## Global Constraints

- Repo root `D:\!! Claude\MONEY MAKING\06 - Refnusa\refnusa`; Git Bash path `/d/!! Claude/MONEY MAKING/06 - Refnusa/refnusa`. Work on `master`. Commit with `git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit`. Never push.
- Zero runtime dependencies. `package.json` `"type": "module"`. Node flags: `--disable-warning=ExperimentalWarning` wherever `node:sqlite` loads.
- Every data row has `source_instrument`, `effective_date` and (transcribed datasets) `source_url`. A figure without a named decree, regulation or attributed open dataset is left out, never estimated.
- Error body is always `{ "error": "<code>", "message": "<text>" }`; the message never contains the caller's input value.
- No NIK, no request body, no query string in any log line or error text.
- Public hostname `refnusa.43-156-92-70.sslip.io`; API on `127.0.0.1:8788`; brand string `Refnusa` only in `site/index.html`, `site/404.html`, `BRAND` in `server/server.mjs`, `server.json`.
- Shared server rules (brief): never touch `/opt/tiadakesan`, `/var/www/tiadakesan`, `/var/lib/tiadakesan`, `/etc/tiadakesan`, TiadaKesan's nginx site, certificates, units or user; `nginx -t` before every reload; reload, never restart; never `default_server`; nginx zone, map and log_format names start `refnusa_`; before and after every deploy `https://tiadakesantanpakehadiranmu.com/` and `/api/health` answer 200.
- Design: `design-system/refnusa/MASTER.md` decision block. One accent `#A31621`, hairline 1 px borders, no one-side accent bars, no emoji, no pill badges, sentence-case labels, no Inter, no Space Grotesk, no shadows. Copy: no em dashes as clause glue, no "it's not X, it's Y", no filler adverbs.
- Nothing is published, no account is created, no money is spent, nothing outside this repo, `..\_local_state` and the Refnusa paths on the server is written.

## Review Focus

1. Malformed or hostile query values (`year=2026abc`, `income_idr=-1`, `status=k/1`, a 400-character `code`) must answer a 400 or 404 JSON error that never echoes the value; pinned in Task 1 (validation test) and Task 8 (status normalisation).
2. A NIK arriving anywhere but a POST body: `GET /v1/validate/nik?nik=...` answers 404 `not_found` and the log line shows the path only; pinned in Task 1 (log privacy test) and Task 6.
3. A request for the whole kelurahan list (`/v1/wilayah?level=kelurahan`) must be refused with guidance, not answered with 83,762 rows; pinned in Task 5.
4. MCP clients that batch, send notifications, ask for an unknown protocol version or GET `/mcp`; pinned in Task 1 (MCP tests) and the SDK interop test.
5. Well-formed but impossible dates (`2026-02-30`) and holidays for a year that is not loaded must answer 400 and 404 with messages naming the loaded years; pinned in Task 2.

---

### Task 1: Server core, route table, MCP endpoint, rate limit, harness base

**Agent:** implementer (sonnet)

**Files:**
- Create: `package.json`, `LICENSE`, `.gitignore` (modify), `server/server.mjs`, `server/core.mjs`, `server/http.mjs`, `server/routes.mjs`, `server/mcp.mjs`, `server/db.mjs`, `server/datasets.mjs`, `server/schema.sql`, `server/openapi.json`, `scripts/build-db.mjs`, `data/changelog.json`, `test/helpers.mjs`, `test/server.test.mjs`, `test/mcp.test.mjs`, `test/mcp-sdk.test.mjs`

**Interfaces:**
- Produces: `ApiError(status, code, message)` and `requireLoaded(db, dataset)` in `server/core.mjs` (also re-exported by `server/routes.mjs`); `send(res, status, body, headers)` and `json(res, status, body, headers)` in `server/http.mjs`; `ROUTES` array in `server/routes.mjs` (entries `{ method, path, tool, description, params, handler }`), `runTool(db, route, args)`; `DATASETS` in `server/datasets.mjs`; loader contract `scripts/load/<dataset>.mjs` exporting `load(db) -> { status, row_count, source_instrument?, effective_date?, note }`; test helper `startServer()` and `api(path, opts)` in `test/helpers.mjs`. Handler modules added by later tasks import from `server/core.mjs`, never from `server/routes.mjs`, so no import cycle exists.
- Consumes: nothing.

- [ ] **Step 1: package files**

`package.json`:

```json
{
  "name": "refnusa",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "description": "Indonesian reference data as a remote MCP server and REST API. Every record names its source instrument and effective date.",
  "license": "MIT",
  "engines": { "node": ">=24" },
  "scripts": {
    "build": "node --disable-warning=ExperimentalWarning scripts/build-db.mjs",
    "pretest": "npm run build",
    "test": "node --disable-warning=ExperimentalWarning --test \"test/*.test.mjs\"",
    "start": "node --disable-warning=ExperimentalWarning server/server.mjs"
  }
}
```

Run `npm i -D @modelcontextprotocol/sdk@1.30.0` (dev only; it is used by one test). Append to `.gitignore`: `build/` and `.superpowers/`. `LICENSE`: the MIT text with `Copyright (c) 2026 the Refnusa project`. `data/changelog.json`: `[]`.

- [ ] **Step 2: schema and datasets list**

`server/schema.sql`:

```sql
CREATE TABLE datasets (
  dataset TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('loaded','partial','not_loaded')),
  row_count INTEGER NOT NULL,
  source_instrument TEXT,
  effective_date TEXT,
  note TEXT NOT NULL
);
CREATE TABLE changelog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset TEXT NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  summary TEXT NOT NULL,
  recorded_at TEXT NOT NULL
);
CREATE TABLE holidays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('libur_nasional','cuti_bersama')),
  year INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE INDEX idx_holidays_year ON holidays(year);
CREATE INDEX idx_holidays_date ON holidays(date);
CREATE TABLE wages_ump (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  province_code TEXT NOT NULL,
  province_name TEXT NOT NULL,
  year INTEGER NOT NULL,
  amount_idr INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL,
  UNIQUE(province_code, year)
);
CREATE TABLE wages_umk (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  regency_code TEXT NOT NULL,
  regency_name TEXT NOT NULL,
  province_code TEXT NOT NULL,
  year INTEGER NOT NULL,
  amount_idr INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL,
  UNIQUE(regency_code, year)
);
CREATE TABLE wilayah (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('provinsi','kabupaten','kecamatan','kelurahan')),
  parent_code TEXT,
  latitude REAL,
  longitude REAL,
  elevation_m REAL,
  utc_offset INTEGER,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL
);
CREATE INDEX idx_wilayah_parent ON wilayah(parent_code);
CREATE TABLE postal_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wilayah_code TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL
);
CREATE INDEX idx_postal_wilayah ON postal_codes(wilayah_code);
CREATE INDEX idx_postal_code ON postal_codes(postal_code);
CREATE TABLE tax_pph21_ter (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ter_category TEXT NOT NULL CHECK (ter_category IN ('A','B','C')),
  income_lower_idr INTEGER NOT NULL,
  income_upper_idr INTEGER,
  rate_percent REAL NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE tax_ptkp (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  status_code TEXT NOT NULL,
  amount_idr INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL,
  UNIQUE(status_code, effective_date)
);
CREATE TABLE prayer_method (
  id INTEGER PRIMARY KEY,
  method_name TEXT NOT NULL,
  fajr_angle REAL NOT NULL,
  isha_angle REAL NOT NULL,
  asr_factor INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  notes TEXT NOT NULL
);
CREATE TABLE plate_prefixes (
  prefix TEXT PRIMARY KEY,
  region_name TEXT NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
```

`server/datasets.mjs`:

```js
// One row per dataset in the datasets table; the order is the load order (prayer_times needs wilayah).
export const DATASETS = [
  ['holidays', 'Hari libur nasional dan cuti bersama (SKB 3 Menteri)'],
  ['wages_ump', 'Upah minimum provinsi (Kepgub per provinsi)'],
  ['wages_umk', 'Upah minimum kabupaten/kota, starter set'],
  ['wilayah', 'Kode wilayah administrasi (Kepmendagri, via cahyadsn/wilayah)'],
  ['postal_codes', 'Kode pos per kelurahan/desa (cahyadsn/wilayah_kodepos)'],
  ['tax_pph21_ter', 'Tarif efektif rata-rata PPh 21 (PP 58/2023)'],
  ['tax_ptkp', 'Penghasilan tidak kena pajak (PMK 101/PMK.010/2016)'],
  ['prayer_times', 'Jadwal salat, dihitung (hisab), bukan feed resmi Kemenag'],
  ['plate_prefixes', 'Kode wilayah plat nomor kendaraan']
];
```

- [ ] **Step 3: build script**

`scripts/build-db.mjs`:

```js
// node scripts/build-db.mjs -> build/refnusa.db, rebuilt from scratch on every run.
// Each dataset with a loader in scripts/load/<dataset>.mjs is loaded inside one transaction;
// a dataset without a loader is recorded as not_loaded so the API can say so honestly.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DATASETS } from '../server/datasets.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}build/refnusa.db`;

mkdirSync(`${ROOT}build`, { recursive: true });
for (const f of [OUT, `${OUT}-journal`]) rmSync(f, { force: true });
const db = new DatabaseSync(OUT);
db.exec(readFileSync(`${ROOT}server/schema.sql`, 'utf8'));

const record = db.prepare('INSERT INTO datasets (dataset, status, row_count, source_instrument, effective_date, note) VALUES (?, ?, ?, ?, ?, ?)');
for (const [dataset, what] of DATASETS) {
  const loader = `${ROOT}scripts/load/${dataset}.mjs`;
  let r = { status: 'not_loaded', row_count: 0, note: 'not loaded yet' };
  if (existsSync(loader)) {
    const { load } = await import(pathToFileURL(loader).href);
    db.exec('BEGIN');
    try { r = load(db); db.exec('COMMIT'); } catch (err) { db.exec('ROLLBACK'); throw err; }
  }
  record.run(dataset, r.status, r.row_count, r.source_instrument ?? null, r.effective_date ?? null, `${what}. ${r.note}`);
  console.log(`${dataset}: ${r.status} (${r.row_count} rows)`);
}

const entries = JSON.parse(readFileSync(`${ROOT}data/changelog.json`, 'utf8'));
const log = db.prepare('INSERT INTO changelog (dataset, source_instrument, effective_date, summary, recorded_at) VALUES (?, ?, ?, ?, ?)');
for (const e of entries) {
  for (const k of ['dataset', 'source_instrument', 'effective_date', 'summary', 'recorded_at']) {
    if (!e[k]) throw new Error(`data/changelog.json: an entry lacks ${k}`);
  }
  log.run(e.dataset, e.source_instrument, e.effective_date, e.summary, e.recorded_at);
}
db.exec('VACUUM');
db.close();
console.log(`wrote ${OUT}`);
```

`server/db.mjs`:

```js
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const DEFAULT_DB = fileURLToPath(new URL('../build/refnusa.db', import.meta.url));

// Read-only: the service never writes; the file is rebuilt by npm run build and shipped by the deploy.
export function openDb(path = process.env.DB_PATH || DEFAULT_DB) {
  if (!existsSync(path)) throw new Error(`database not found at ${path}; run: npm run build`);
  return new DatabaseSync(path, { readOnly: true });
}
```

- [ ] **Step 4: write the failing tests**

`test/helpers.mjs`:

```js
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

// Boots the real server on an ephemeral port against build/refnusa.db (built by npm pretest).
// Returns { base, child, logs() } where logs() is everything the server printed so far.
export async function startServer(extraEnv = {}) {
  const env = { ...process.env, PORT: '0', BIND: '127.0.0.1', ...extraEnv };
  delete env.PUBLIC_ORIGIN;
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/server.mjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  const base = await new Promise((ok, fail) => {
    const look = () => { const m = /listening on 127\.0\.0\.1:(\d+)/.exec(out); if (m) ok(`http://127.0.0.1:${m[1]}`); };
    child.stdout.on('data', look);
    child.on('exit', (code) => fail(new Error(`server exited ${code}: ${out}`)));
  });
  return { base, child, logs: () => out, stop: () => new Promise((ok) => { child.once('exit', ok); child.kill('SIGTERM'); }) };
}

// Each call gets its own client address unless one is passed, so tests never share a rate-limit bucket.
export function ip() {
  const b = () => 1 + Math.floor(Math.random() * 253);
  return `10.${b()}.${b()}.${b()}`;
}

export async function api(base, path, { method = 'GET', body, headers = {}, ip: addr = ip() } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'x-real-ip': addr, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
  });
  const text = await res.text();
  let parsed = text;
  try { parsed = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, headers: res.headers, body: parsed };
}

export const rpc = (base, method, params, id = 1) =>
  api(base, '/mcp', { method: 'POST', body: { jsonrpc: '2.0', id, method, params } });
```

`test/server.test.mjs`:

```js
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, ip, ROOT } from './helpers.mjs';
import { ROUTES } from '../server/routes.mjs';
import { DATASETS } from '../server/datasets.mjs';

const pkg = JSON.parse(readFileSync(`${ROOT}package.json`, 'utf8'));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('health answers status ok with the package version and CORS', async () => {
  const r = await api(s.base, '/health');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { status: 'ok', version: pkg.version });
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
});

test('unknown path is a JSON 404', async () => {
  const r = await api(s.base, '/nope');
  assert.equal(r.status, 404);
  assert.equal(r.body.error, 'not_found');
});

test('/v1/datasets lists every dataset with its coverage fields', async () => {
  const r = await api(s.base, '/v1/datasets');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.datasets.map((d) => d.dataset), DATASETS.map(([name]) => name));
  for (const d of r.body.datasets) {
    assert.ok(['loaded', 'partial', 'not_loaded'].includes(d.status), d.dataset);
    assert.equal(typeof d.row_count, 'number');
    assert.equal(typeof d.note, 'string');
  }
});

test('a route whose dataset is not loaded answers 404 dataset_not_loaded, never a figure', async () => {
  const r = await api(s.base, '/v1/wages/umk?year=2026&regency_code=32.73');
  assert.equal(r.status, 404);
  assert.equal(r.body.error, 'dataset_not_loaded');
  assert.match(r.body.message, /wages_umk/);
});

test('invalid parameters answer 400 without echoing the value', async () => {
  for (const path of ['/v1/holidays?year=2026abc', '/v1/holidays?year=', '/v1/holidays', '/v1/tax/pph21-ter?category=A&income_idr=-1', '/v1/wilayah/' + 'x'.repeat(400)]) {
    const r = await api(s.base, path);
    assert.equal(r.status, 400, path);
    assert.equal(r.body.error, 'invalid_parameter', path);
    assert.doesNotMatch(r.body.message, /2026abc|xxxx/, path);
  }
});

test('61st request in a minute from one address is 429 with Retry-After; another address is unaffected', async () => {
  const addr = ip();
  for (let i = 0; i < 60; i++) assert.equal((await api(s.base, '/v1/datasets', { ip: addr })).status, 200, `request ${i + 1}`);
  const r = await api(s.base, '/v1/datasets', { ip: addr });
  assert.equal(r.status, 429);
  assert.equal(r.body.error, 'rate_limited');
  const retry = Number(r.headers.get('retry-after'));
  assert.ok(retry >= 1 && retry <= 60, `retry-after ${retry}`);
  assert.equal((await api(s.base, '/v1/datasets')).status, 200);
});

test('log lines carry the path only, never the query string', async () => {
  await api(s.base, '/v1/datasets?secret=zq7abc123');
  await new Promise((ok) => setTimeout(ok, 100));
  assert.match(s.logs(), /GET \/v1\/datasets 200/);
  assert.doesNotMatch(s.logs(), /zq7abc123/);
});

test('POST bodies over 64 KB are refused', async () => {
  const r = await api(s.base, '/v1/validate/nik', { method: 'POST', body: JSON.stringify({ nik: 'x'.repeat(70000) }) });
  assert.equal(r.status, 413);
  assert.equal(r.body.error, 'body_too_large');
});

test('/sse points at /mcp', async () => {
  const r = await api(s.base, '/sse');
  assert.equal(r.status, 404);
  assert.match(r.body.message, /\/mcp/);
});

test('/changelog.json returns an entries array', async () => {
  const r = await api(s.base, '/changelog.json');
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.entries));
});

test('/openapi.json lists exactly the REST routes, with this server as the origin', async () => {
  const r = await api(s.base, '/openapi.json');
  assert.equal(r.status, 200);
  assert.equal(r.body.servers[0].url, s.base);
  const fromRoutes = ROUTES.filter((x) => x.method).map((x) => `${x.method.toLowerCase()} ${x.path.replace(/:(\w+)/g, '{$1}')}`).sort();
  const fromSpec = Object.entries(r.body.paths).flatMap(([p, ops]) => Object.keys(ops).map((m) => `${m} ${p}`)).sort();
  assert.deepEqual(fromSpec, fromRoutes);
});
```

`test/mcp.test.mjs`:

```js
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, rpc } from './helpers.mjs';

const TOOLS = ['get_holidays', 'check_holiday', 'get_ump', 'get_umk', 'get_wilayah', 'get_postal_code', 'reverse_postal_code',
  'get_pph21_ter', 'get_ptkp', 'get_prayer_times', 'validate_nik', 'validate_plate'];
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('initialize echoes the protocol version and names the server', async () => {
  const r = await rpc(s.base, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.result.protocolVersion, '2025-06-18');
  assert.equal(r.body.result.serverInfo.name, 'Refnusa');
  assert.deepEqual(r.body.result.capabilities, { tools: {} });
  assert.match(r.body.result.instructions, /source_instrument/);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('a notification is accepted with 202 and no body', async () => {
  const r = await api(s.base, '/mcp', { method: 'POST', body: { jsonrpc: '2.0', method: 'notifications/initialized' } });
  assert.equal(r.status, 202);
  assert.equal(r.body, '');
});

test('tools/list names the twelve tools with object schemas', async () => {
  const r = await rpc(s.base, 'tools/list', {});
  assert.deepEqual(r.body.result.tools.map((t) => t.name), TOOLS);
  for (const t of r.body.result.tools) {
    assert.equal(t.inputSchema.type, 'object', t.name);
    assert.ok(t.description.length > 20, t.name);
  }
});

test('tools/call on an unloaded dataset is a tool error, not a JSON-RPC error', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_umk', arguments: { year: 2026, regency_code: '32.73' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.result.isError, true);
  assert.match(r.body.result.content[0].text, /dataset_not_loaded/);
});

test('tools/call with a missing argument is a tool error that names the argument only', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_holidays', arguments: {} });
  assert.equal(r.body.result.isError, true);
  assert.match(r.body.result.content[0].text, /year is required/);
});

test('protocol errors: unknown tool, unknown method, batch, bad JSON, GET', async () => {
  assert.equal((await rpc(s.base, 'tools/call', { name: 'nope', arguments: {} })).body.error.code, -32602);
  assert.equal((await rpc(s.base, 'resources/list', {})).body.error.code, -32601);
  const batch = await api(s.base, '/mcp', { method: 'POST', body: [{ jsonrpc: '2.0', id: 1, method: 'ping' }] });
  assert.equal(batch.status, 400);
  assert.equal(batch.body.error.code, -32600);
  const bad = await api(s.base, '/mcp', { method: 'POST', body: '{not json' });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, -32700);
  const get = await api(s.base, '/mcp');
  assert.equal(get.status, 405);
  assert.match(get.headers.get('allow'), /POST/);
});

test('ping answers an empty result', async () => {
  assert.deepEqual((await rpc(s.base, 'ping', {})).body.result, {});
});
```

`test/mcp-sdk.test.mjs`:

```js
// The official MCP client against our hand-rolled Streamable HTTP endpoint.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startServer } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the SDK client connects, lists twelve tools and calls one', async () => {
  const client = new Client({ name: 'refnusa-test', version: '0.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${s.base}/mcp`)));
  const { tools } = await client.listTools();
  assert.equal(tools.length, 12);
  const out = await client.callTool({ name: 'validate_plate', arguments: { plate: 'B 1234 XYZ' } });
  assert.ok(Array.isArray(out.content));
  await client.close();
});
```

- [ ] **Step 5: run the tests to verify they fail**

Run: `cd "/d/!! Claude/MONEY MAKING/06 - Refnusa/refnusa" && npm test`
Expected: FAIL (the build script or `server/routes.mjs` does not exist yet).

- [ ] **Step 6: the route table**

`server/routes.mjs`. The twelve tools are all declared now; a handler whose dataset is not loaded yet calls `requireLoaded`, which throws the honest 404. Later tasks replace individual handlers.

`server/core.mjs`:

```js
// Shared by the route table and every handler module.
export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export function requireLoaded(db, dataset) {
  const d = db.prepare('SELECT status, note FROM datasets WHERE dataset = ?').get(dataset);
  if (!d || d.status === 'not_loaded') throw new ApiError(404, 'dataset_not_loaded', `${dataset}: not loaded yet. ${d ? d.note : ''}`.trim());
  return d;
}
```

`server/http.mjs`:

```js
// Response helpers shared by the REST routes and the MCP endpoint.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, accept, mcp-protocol-version, mcp-session-id'
};

export function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'x-content-type-options': 'nosniff', ...CORS, ...headers });
  res.end(body);
  return status;
}

export const json = (res, status, body, headers = {}) =>
  send(res, status, JSON.stringify(body), { 'content-type': 'application/json; charset=utf-8', ...headers });
```

`server/routes.mjs`:

```js
// One table drives REST and MCP: each entry is one route and, when `tool` is set, one MCP tool.
import { ApiError, requireLoaded } from './core.mjs';
export { ApiError, requireLoaded };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isRealDate = (s) => DATE_RE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

// Validates and converts the arguments named in `params`; unknown arguments are ignored; messages never repeat a value.
export function validate(params, args) {
  const out = {};
  for (const [name, p] of Object.entries(params)) {
    let v = args[name];
    if (v === undefined || v === null || v === '') {
      if (p.required) throw new ApiError(400, 'invalid_parameter', `${name} is required`);
      continue;
    }
    if (p.type === 'integer') {
      if (!/^-?\d{1,15}$/.test(String(v))) throw new ApiError(400, 'invalid_parameter', `${name} must be an integer`);
      v = Number(v);
      if (p.min !== undefined && v < p.min) throw new ApiError(400, 'invalid_parameter', `${name} must be at least ${p.min}`);
      if (p.max !== undefined && v > p.max) throw new ApiError(400, 'invalid_parameter', `${name} must be at most ${p.max}`);
    } else {
      if (typeof v !== 'string') throw new ApiError(400, 'invalid_parameter', `${name} must be a string`);
      if (v.length > (p.maxLength ?? 64)) throw new ApiError(400, 'invalid_parameter', `${name} is too long`);
      if (p.upper) v = v.toUpperCase();
      if (p.type === 'date' && !isRealDate(v)) throw new ApiError(400, 'invalid_parameter', `${name} must be a real date in YYYY-MM-DD form`);
      if (p.pattern && !p.pattern.test(v)) throw new ApiError(400, 'invalid_parameter', `${name} is not in the expected format (${p.format})`);
      if (p.enum && !p.enum.includes(v)) throw new ApiError(400, 'invalid_parameter', `${name} must be one of ${p.enum.join(', ')}`);
    }
    out[name] = v;
  }
  return out;
}

export async function runTool(db, route, args) {
  return route.handler(db, validate(route.params, args));
}

const YEAR = { type: 'integer', required: true, min: 2000, max: 2100, description: 'Calendar year, for example 2026' };
const WCODE = { type: 'string', pattern: /^\d{2}(\.\d{2}){0,2}(\.\d{4})?$/, format: '2, 5, 8 or 13 characters like 31, 31.71, 31.71.01, 31.71.01.1001', description: 'Kemendagri wilayah code' };

export const ROUTES = [
  { method: 'GET', path: '/v1/datasets', tool: null, description: 'Coverage of every dataset: status, row count, source instrument, effective date.',
    params: {},
    handler: (db) => ({ datasets: db.prepare('SELECT dataset, status, row_count, source_instrument, effective_date, note FROM datasets').all() }) },
  { method: 'GET', path: '/v1/holidays', tool: 'get_holidays', description: 'Public holidays (libur nasional) and joint leave days (cuti bersama) for one year, from that year\'s SKB 3 Menteri decree.',
    params: { year: YEAR },
    handler: (db) => requireLoaded(db, 'holidays') },
  { method: 'GET', path: '/v1/holidays/:date', tool: 'check_holiday', description: 'Whether one date is a public holiday or cuti bersama, with the decree it was checked against.',
    params: { date: { type: 'date', required: true, description: 'Date in YYYY-MM-DD form' } },
    handler: (db) => requireLoaded(db, 'holidays') },
  { method: 'GET', path: '/v1/wages/ump', tool: 'get_ump', description: 'Provincial minimum wage (UMP) for one year, all provinces or one province, with the governor decree behind each figure.',
    params: { year: YEAR, province_code: { type: 'string', pattern: /^\d{2}$/, format: 'two digits like 31', description: 'Kemendagri province code, optional' } },
    handler: (db) => requireLoaded(db, 'wages_ump') },
  { method: 'GET', path: '/v1/wages/umk', tool: 'get_umk', description: 'Regency or city minimum wage (UMK) for one year, starter set of the largest regencies only.',
    params: { year: YEAR, regency_code: { type: 'string', required: true, pattern: /^\d{2}\.\d{2}$/, format: 'like 32.73', description: 'Kemendagri kabupaten/kota code' } },
    handler: (db) => requireLoaded(db, 'wages_umk') },
  { method: 'GET', path: '/v1/wilayah', tool: 'get_wilayah', description: 'Administrative regions: the 38 provinces, the children of one parent code, or one region by code.',
    params: { level: { type: 'string', enum: ['provinsi', 'kabupaten', 'kecamatan', 'kelurahan'], description: 'Level to list; anything below provinsi needs parent_code' },
      parent_code: { ...WCODE, description: 'List the children of this code' }, code: { ...WCODE, description: 'Return this one region' } },
    handler: (db) => requireLoaded(db, 'wilayah') },
  { method: 'GET', path: '/v1/wilayah/:code', tool: null, description: 'One administrative region by code.',
    params: { code: { ...WCODE, required: true } },
    handler: (db) => requireLoaded(db, 'wilayah') },
  { method: 'GET', path: '/v1/postal-codes/reverse', tool: null, description: 'Regions that carry one postal code.',
    params: { code: { type: 'string', pattern: /^\d{5}$/, format: 'five digits', required: true, description: 'Postal code' } },
    handler: (db) => requireLoaded(db, 'postal_codes') },
  { method: 'GET', path: '/v1/postal-codes/:wilayah_code', tool: 'get_postal_code', description: 'Postal codes of one kelurahan or desa by its wilayah code.',
    params: { wilayah_code: { ...WCODE, required: true } },
    handler: (db) => requireLoaded(db, 'postal_codes') },
  { method: null, path: null, tool: 'reverse_postal_code', description: 'Regions (kelurahan or desa) that carry one postal code.',
    params: { postal_code: { type: 'string', required: true, pattern: /^\d{5}$/, format: 'five digits', description: 'Postal code' } },
    handler: (db) => requireLoaded(db, 'postal_codes') },
  { method: 'GET', path: '/v1/tax/pph21-ter', tool: 'get_pph21_ter', description: 'PPh 21 effective average rate (TER) bracket for a monthly gross income and TER category A, B or C, per PP 58/2023.',
    params: { category: { type: 'string', required: true, upper: true, enum: ['A', 'B', 'C'], description: 'TER category A, B or C' },
      income_idr: { type: 'integer', required: true, min: 0, description: 'Monthly gross income in rupiah' } },
    handler: (db) => requireLoaded(db, 'tax_pph21_ter') },
  { method: 'GET', path: '/v1/tax/ptkp', tool: 'get_ptkp', description: 'Annual non-taxable income (PTKP) for a taxpayer status such as TK/0 or K/1.',
    params: { status: { type: 'string', required: true, upper: true, pattern: /^(TK|K|K\/I)\/[0-3]$/, format: 'TK/0 to TK/3, K/0 to K/3, K/I/0 to K/I/3', description: 'PTKP status code' } },
    handler: (db) => requireLoaded(db, 'tax_ptkp') },
  { method: 'GET', path: '/v1/prayer-times', tool: 'get_prayer_times', description: 'Prayer times for one kabupaten/kota and date, computed by a documented hisab method; not an official Kemenag feed.',
    params: { city_code: { ...WCODE, required: true, description: 'Kemendagri kabupaten/kota code; a kecamatan or kelurahan code falls back to its parent' },
      date: { type: 'date', required: true, description: 'Date in YYYY-MM-DD form' } },
    handler: (db) => requireLoaded(db, 'prayer_times') },
  { method: 'POST', path: '/v1/validate/nik', tool: 'validate_nik', description: 'Checks the structure of a 16-digit NIK and looks up its region digits in the wilayah table. Send the NIK in the JSON body; it is never logged.',
    params: { nik: { type: 'string', required: true, maxLength: 32, description: 'The 16-digit NIK' } },
    handler: (db) => requireLoaded(db, 'wilayah') },
  { method: 'GET', path: '/v1/validate/plate', tool: 'validate_plate', description: 'Checks the format of an Indonesian vehicle plate and names the region of its prefix when the prefix table is loaded.',
    params: { plate: { type: 'string', required: true, maxLength: 16, description: 'Plate such as B 1234 XYZ' } },
    handler: (db, { plate }) => ({ plate, valid: false, reason: 'plate validator not implemented yet' }) }
];
```

The last handler is a placeholder only so the SDK interop test can call one tool before Task 6 exists; Task 6 replaces it.

- [ ] **Step 7: the MCP handler**

`server/mcp.mjs`:

```js
// Streamable HTTP, stateless: one JSON-RPC 2.0 object per POST, JSON back, notifications 202.
import { ROUTES, runTool } from './routes.mjs';
import { ApiError } from './core.mjs';
import { json, send } from './http.mjs';

const PROTOCOL_DEFAULT = '2025-06-18';
const jsonType = (p) => (p.type === 'integer' ? 'integer' : 'string');

export function toolList() {
  return ROUTES.filter((r) => r.tool).map((r) => ({
    name: r.tool,
    description: r.description,
    inputSchema: {
      type: 'object',
      properties: Object.fromEntries(Object.entries(r.params).map(([k, p]) => [k, { type: jsonType(p), description: p.description }])),
      required: Object.entries(r.params).filter(([, p]) => p.required).map(([k]) => k)
    }
  }));
}

const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export async function handleMcp(req, res, body, { db, brand, version, instructions }) {
  if (req.method !== 'POST') return send(res, 405, '', { allow: 'POST, OPTIONS' });
  let msg;
  try { msg = JSON.parse(body.toString('utf8')); } catch { return json(res, 400, rpcError(null, -32700, 'parse error')); }
  if (Array.isArray(msg) || typeof msg !== 'object' || msg === null || msg.jsonrpc !== '2.0') {
    return json(res, 400, rpcError(msg && !Array.isArray(msg) ? msg.id : null, -32600, 'invalid request: one JSON-RPC 2.0 object expected'));
  }
  if (msg.id === undefined) return send(res, 202, '');
  const { id, method, params = {} } = msg;
  const result = (r) => json(res, 200, { jsonrpc: '2.0', id, result: r }, { 'cache-control': 'no-store' });
  switch (method) {
    case 'initialize':
      return result({
        protocolVersion: typeof params.protocolVersion === 'string' ? params.protocolVersion : PROTOCOL_DEFAULT,
        capabilities: { tools: {} },
        serverInfo: { name: brand, version },
        instructions: instructions()
      });
    case 'ping': return result({});
    case 'tools/list': return result({ tools: toolList() });
    case 'tools/call': {
      const route = ROUTES.find((r) => r.tool === params.name);
      if (!route) return json(res, 200, rpcError(id, -32602, `unknown tool: ${String(params.name).slice(0, 64)}`), { 'cache-control': 'no-store' });
      try {
        const out = await runTool(db, route, params.arguments && typeof params.arguments === 'object' ? params.arguments : {});
        return result({ content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out });
      } catch (err) {
        if (err instanceof ApiError) return result({ content: [{ type: 'text', text: `${err.code}: ${err.message}` }], isError: true });
        throw err;
      }
    }
    default:
      return json(res, 200, rpcError(id, -32601, `method not found: ${String(method).slice(0, 64)}`), { 'cache-control': 'no-store' });
  }
}
```

- [ ] **Step 8: the server**

`server/server.mjs`:

```js
// node server/server.mjs
// REST and MCP from one route table over a read-only SQLite file. Logs carry the path only.
import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { openDb } from './db.mjs';
import { ROUTES, runTool } from './routes.mjs';
import { ApiError } from './core.mjs';
import { send, json } from './http.mjs';
import { handleMcp } from './mcp.mjs';

export const BRAND = 'Refnusa';
const PKG = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const PORT = Number(process.env.PORT ?? 8788);
const BIND = process.env.BIND || '127.0.0.1';
const RATE_LIMIT = Number(process.env.RATE_LIMIT_PER_MINUTE ?? 60);
const BODY_LIMIT = 64 * 1024;
const CACHE = { 'cache-control': 'public, max-age=3600' };
const NO_STORE = { 'cache-control': 'no-store' };

/* ---------- rate limit: fixed one-minute window per hashed client address ---------- */
const buckets = new Map();
let seen = 0;
function retryAfter(ip, now = Date.now()) {
  const key = createHash('sha256').update(ip).digest('hex').slice(0, 16);
  const windowStart = now - (now % 60000);
  let b = buckets.get(key);
  if (!b || b.windowStart !== windowStart) { b = { windowStart, count: 0 }; buckets.set(key, b); }
  b.count += 1;
  if (++seen % 1000 === 0) for (const [k, v] of buckets) if (v.windowStart !== windowStart) buckets.delete(k);
  return b.count > RATE_LIMIT ? Math.ceil((windowStart + 60000 - now) / 1000) : 0;
}
// Behind nginx every request arrives from loopback with X-Real-IP set; anywhere else the socket peer is the client.
function clientIp(req) {
  const remote = req.socket.remoteAddress || '';
  const loopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  const real = req.headers['x-real-ip'];
  return loopback && typeof real === 'string' && real ? real : remote;
}

function readBody(req) {
  return new Promise((ok, fail) => {
    if (Number(req.headers['content-length']) > BODY_LIMIT) return ok(null);
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > BODY_LIMIT) { chunks.length = 0; req.removeAllListeners('data'); req.resume(); ok(null); } else chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', fail);
  });
}

/* ---------- routing ---------- */
const db = openDb();
const compiled = ROUTES.filter((r) => r.method).map((r) => ({
  route: r,
  names: [...r.path.matchAll(/:(\w+)/g)].map((m) => m[1]),
  re: new RegExp(`^${r.path.replace(/:(\w+)/g, '([^/]+)')}$`)
}));
function matchRoute(method, pathname) {
  for (const c of compiled) {
    const m = c.re.exec(pathname);
    if (m && c.route.method === method) return { route: c.route, pathParams: Object.fromEntries(c.names.map((n, i) => [n, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

const openapi = JSON.parse(readFileSync(new URL('./openapi.json', import.meta.url), 'utf8'));
openapi.info.version = PKG.version;
let publicOrigin = process.env.PUBLIC_ORIGIN ? process.env.PUBLIC_ORIGIN.replace(/\/+$/, '') : null;

function instructions() {
  const rows = db.prepare('SELECT dataset, status FROM datasets').all();
  const by = (s) => rows.filter((r) => r.status === s).map((r) => r.dataset).join(', ') || 'none';
  return `${BRAND}: Indonesian reference data. Loaded: ${by('loaded')}. Partial: ${by('partial')}. Not loaded yet: ${by('not_loaded')}. ` +
    'Every record carries source_instrument and effective_date. Prayer times are computed by a documented hisab method, not an official Kemenag feed. ' +
    'Pass a NIK only as the validate_nik argument; it is never logged.';
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const { pathname } = url;
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (pathname === '/health') return json(res, 200, { status: 'ok', version: PKG.version });
  const retry = retryAfter(clientIp(req));
  if (retry) return json(res, 429, { error: 'rate_limited', message: `the free tier allows ${RATE_LIMIT} requests a minute per client; retry after ${retry} seconds` }, { 'retry-after': String(retry), ...NO_STORE });
  if (pathname === '/openapi.json') return json(res, 200, { ...openapi, servers: [{ url: publicOrigin }] }, CACHE);
  if (pathname === '/changelog.json') return json(res, 200, { entries: db.prepare('SELECT dataset, source_instrument, effective_date, summary, recorded_at FROM changelog ORDER BY recorded_at DESC, id DESC').all() }, CACHE);
  if (pathname === '/sse') return json(res, 404, { error: 'not_found', message: 'the legacy SSE transport is not offered; connect with Streamable HTTP at /mcp' });

  let body = null;
  if (req.method === 'POST') {
    body = await readBody(req);
    if (body === null) { res.setHeader('connection', 'close'); return json(res, 413, { error: 'body_too_large', message: 'the request body must be 64 KB or smaller' }); }
  }
  if (pathname === '/mcp') return handleMcp(req, res, body ?? Buffer.alloc(0), { db, brand: BRAND, version: PKG.version, instructions });

  const match = matchRoute(req.method, pathname);
  if (!match) return json(res, 404, { error: 'not_found', message: 'no such route; see /openapi.json' });
  let args = { ...match.pathParams };
  if (match.route.method === 'POST') {
    let parsed;
    try { parsed = body.length ? JSON.parse(body.toString('utf8')) : {}; } catch { throw new ApiError(400, 'bad_json', 'the request body must be a JSON object'); }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new ApiError(400, 'bad_json', 'the request body must be a JSON object');
    args = { ...parsed, ...args };
  } else {
    args = { ...Object.fromEntries(url.searchParams), ...args };
  }
  const out = await runTool(db, match.route, args);
  return json(res, 200, out, match.route.method === 'GET' ? CACHE : NO_STORE);
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const pathname = new URL(req.url, 'http://localhost').pathname;
  let status;
  try {
    status = await handle(req, res);
  } catch (err) {
    if (err instanceof ApiError) status = json(res, err.status, { error: err.code, message: err.message });
    else { console.error(`error ${req.method} ${pathname} ${err && err.message}`); status = res.headersSent ? res.statusCode : json(res, 500, { error: 'server_error', message: 'unexpected error' }); }
  }
  console.log(`${new Date().toISOString()} ${req.method} ${pathname} ${status} ${Date.now() - started}ms`);
});

server.listen(PORT, BIND, () => {
  const { address, port } = server.address();
  if (!publicOrigin) publicOrigin = `http://${address}:${port}`;
  console.log(`listening on ${address}:${port}`);
});

function shutdown() { server.close(() => db.close()); server.closeIdleConnections(); }
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
```

- [ ] **Step 9: the OpenAPI file**

`server/openapi.json`: OpenAPI 3.1.0, `info.title` "Refnusa API", `info.description` one sentence on source_instrument and effective_date, `servers: []` (the server fills it), and one `paths` entry per REST route in `ROUTES` with the method in lower case, path parameters written `{code}`, each query and path parameter declared with `name`, `in`, `required`, `schema.type` (`integer` or `string`) and the description from the route table, and one `200` response with `description`. The NIK route declares a `requestBody` with `application/json` schema `{ type: object, required: [nik], properties: { nik: { type: string } } }`. Add a shared `components.responses.Error` with schema `{ error: string, message: string }` and reference it from `400`, `404` and `429` on every operation.

- [ ] **Step 10: run the tests to verify they pass**

Run: `cd "/d/!! Claude/MONEY MAKING/06 - Refnusa/refnusa" && npm test`
Expected: PASS, every test in the three files, no warnings in the output. Also run `node --disable-warning=ExperimentalWarning server/server.mjs` once, `curl -s http://127.0.0.1:8788/health`, then stop it.

- [ ] **Step 11: commit**

```bash
git add package.json package-lock.json LICENSE .gitignore server scripts data/changelog.json test
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "Server core: route table, MCP endpoint, rate limit, harness"
```

Name files explicitly in every `git add` of this plan: scouts may be writing other files under `data/` at the same time, and those belong to the task that consumes them.

```text
(end of Task 1)
```

---

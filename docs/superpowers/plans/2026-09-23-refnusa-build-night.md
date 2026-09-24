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


---

Tasks 2 onward were written by the main session (Opus) at 21:40 WIB on 2026-09-23, after the Fable
planner hit its usage limit, from the planner's design delta and in Task 1's conventions. Data
values in tests marked "the document wins" come from the main session's knowledge and must be
confirmed against the saved source; where they differ, the source wins and the test changes with
a note in the report.

Common rules for Tasks 2 to 10:
- Handler modules live in `server/handlers/` and import `ApiError` and `requireLoaded` from
  `../core.mjs`. `server/routes.mjs` imports the handlers and replaces the placeholder handler of the
  named entries; nothing else in the route table changes unless the task says so.
- Loaders live in `scripts/load/<dataset>.mjs` and follow the Task 1 contract. They validate their
  input and throw on anything malformed, so a bad data file fails `npm run build` instead of shipping.
- Each task appends its entry to `data/changelog.json`: `{ "dataset", "source_instrument",
  "effective_date", "summary", "recorded_at": "2026-09-23" }`.
- Scout output under `data/` is committed by the task that consumes it, with explicit paths.

### Task 2: Holidays and the freshness check

**Agent:** implementer (sonnet)

**Files:**
- Create: `scripts/load/holidays.mjs`, `server/handlers/holidays.mjs`, `scripts/check-freshness.mjs`, `test/holidays.test.mjs`, `test/freshness.test.mjs`
- Modify: `server/routes.mjs` (handlers of `/v1/holidays` and `/v1/holidays/:date`), `data/changelog.json`
- Commit also: `data/holidays-2026.json` and, if present, `data/holidays-2027.json` (written by scout task D1)

**Interfaces:**
- Consumes: `ApiError`, `requireLoaded` (`server/core.mjs`); loader contract; `startServer`, `api`, `rpc`, `ROOT` (`test/helpers.mjs`); `data/holidays-<year>.json` in the D1 shape: `{ year, source_instrument, effective_date, source_url, retrieved, rows: [{ date, name, type }] }`.
- Produces: `freshness(db, today) -> { failures: string[], warnings: string[] }` in `scripts/check-freshness.mjs`; `list(db, { year })` and `check(db, { date })` in `server/handlers/holidays.mjs`.

- [ ] **Step 1: write the failing tests**

`test/holidays.test.mjs`:

```js
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

const doc = JSON.parse(readFileSync(`${ROOT}data/holidays-2026.json`, 'utf8'));
const listed = new Set(doc.rows.map((r) => r.date));
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the 2026 decree file holds New Year as libur nasional, cuti bersama days, no duplicates', () => {
  assert.ok(doc.rows.some((r) => r.date === '2026-01-01' && r.type === 'libur_nasional'));
  assert.ok(doc.rows.some((r) => r.type === 'cuti_bersama'));
  assert.equal(new Set(doc.rows.map((r) => `${r.date} ${r.name}`)).size, doc.rows.length);
});

test('GET /v1/holidays?year=2026 returns every row, sorted, each with its decree', async () => {
  const r = await api(s.base, '/v1/holidays?year=2026');
  assert.equal(r.status, 200);
  assert.equal(r.body.year, 2026);
  assert.equal(r.body.holidays.length, doc.rows.length);
  assert.deepEqual(r.body.holidays.map((h) => h.date), r.body.holidays.map((h) => h.date).sort());
  for (const h of r.body.holidays) {
    assert.equal(h.source_instrument, doc.source_instrument);
    assert.equal(h.effective_date, doc.effective_date);
  }
});

test('a holiday and a working day both name the decree they were checked against', async () => {
  const yes = await api(s.base, '/v1/holidays/2026-01-01');
  assert.equal(yes.status, 200);
  assert.equal(yes.body.is_holiday, true);
  assert.equal(yes.body.type, 'libur_nasional');
  assert.equal(yes.body.source_instrument, doc.source_instrument);
  let day = new Date('2026-01-02T00:00:00Z');
  while (listed.has(day.toISOString().slice(0, 10))) day = new Date(day.getTime() + 86400000);
  const no = await api(s.base, `/v1/holidays/${day.toISOString().slice(0, 10)}`);
  assert.equal(no.status, 200);
  assert.equal(no.body.is_holiday, false);
  assert.equal(no.body.source_instrument, doc.source_instrument);
  assert.equal(no.body.name, undefined);
});

test('impossible dates are 400; years without a decree are 404 naming the loaded years', async () => {
  assert.equal((await api(s.base, '/v1/holidays/2026-02-30')).status, 400);
  const year = await api(s.base, '/v1/holidays?year=2031');
  assert.equal(year.status, 404);
  assert.equal(year.body.error, 'not_found');
  assert.match(year.body.message, /2026/);
  assert.equal((await api(s.base, '/v1/holidays/2031-01-01')).status, 404);
});

test('MCP get_holidays and check_holiday mirror the REST answers', async () => {
  const list = await rpc(s.base, 'tools/call', { name: 'get_holidays', arguments: { year: 2026 } });
  assert.equal(list.body.result.structuredContent.holidays.length, doc.rows.length);
  const one = await rpc(s.base, 'tools/call', { name: 'check_holiday', arguments: { date: '2026-01-01' } });
  assert.equal(one.body.result.structuredContent.is_holiday, true);
});
```

`test/freshness.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { freshness } from '../scripts/check-freshness.mjs';
import { ROOT } from './helpers.mjs';

function memoryDb({ holidays = [], ump = [], wilayahDate = null, taxDate = null } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(`${ROOT}server/schema.sql`, 'utf8'));
  const ds = db.prepare('INSERT INTO datasets (dataset, status, row_count, note) VALUES (?, ?, 0, ?)');
  ds.run('holidays', holidays.length ? 'loaded' : 'not_loaded', 'test');
  ds.run('wages_ump', ump.length ? 'loaded' : 'not_loaded', 'test');
  for (const y of holidays) {
    db.prepare("INSERT INTO holidays (date, name, type, year, source_instrument, effective_date, source_url) VALUES (?, 'x', 'libur_nasional', ?, 's', '2025-09-19', 'u')").run(`${y}-01-01`, y);
  }
  for (const y of ump) {
    db.prepare("INSERT INTO wages_ump (province_code, province_name, year, amount_idr, source_instrument, effective_date, source_url) VALUES ('31', 'x', ?, 1, 's', ?, 'u')").run(y, `${y}-01-01`);
  }
  if (wilayahDate) db.prepare("INSERT INTO wilayah (code, name, level, source_instrument, effective_date) VALUES ('31', 'x', 'provinsi', 's', ?)").run(wilayahDate);
  if (taxDate) db.prepare("INSERT INTO tax_ptkp (status_code, amount_idr, source_instrument, effective_date, source_url) VALUES ('TK/0', 1, 's', ?, 'u')").run(taxDate);
  return db;
}

test('holidays: next year is required only after 31 October', () => {
  assert.deepEqual(freshness(memoryDb({ holidays: [2026] }), '2026-10-31').failures, []);
  assert.match(freshness(memoryDb({ holidays: [2026] }), '2026-11-01').failures.join(), /2027/);
  assert.deepEqual(freshness(memoryDb({ holidays: [2026, 2027] }), '2026-11-01').failures, []);
});

test('UMP: the current year is required after 31 January, only once the dataset is loaded', () => {
  assert.match(freshness(memoryDb({ holidays: [2026], ump: [2025] }), '2026-02-01').failures.join(), /2026/);
  assert.deepEqual(freshness(memoryDb({ holidays: [2026], ump: [2026] }), '2026-02-01').failures, []);
  const absent = freshness(memoryDb({ holidays: [2026] }), '2026-02-01');
  assert.deepEqual(absent.failures, []);
  assert.match(absent.warnings.join(), /wages_ump: not loaded/);
});

test('wilayah older than 12 months and tax tables older than 24 months warn, never fail', () => {
  const r = freshness(memoryDb({ holidays: [2026], wilayahDate: '2025-01-01', taxDate: '2016-01-01' }), '2026-09-23');
  assert.deepEqual(r.failures, []);
  assert.match(r.warnings.join(), /wilayah/);
  assert.match(r.warnings.join(), /tax_ptkp/);
});

test('the built database passes the freshness check today', () => {
  const db = new DatabaseSync(`${ROOT}build/refnusa.db`, { readOnly: true });
  const r = freshness(db, new Date().toISOString().slice(0, 10));
  db.close();
  assert.deepEqual(r.failures, []);
});
```

- [ ] **Step 2: run them and watch them fail**

Run: `npm test`. Expected: FAIL (`scripts/check-freshness.mjs` missing, holidays routes answer `dataset_not_loaded`).

- [ ] **Step 3: loader, handlers, freshness script**

`scripts/load/holidays.mjs`:

```js
// Loads data/holidays-<year>.json, one file per SKB 3 Menteri decree, into the holidays table.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const TYPES = ['libur_nasional', 'cuti_bersama'];
const realDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export function load(db) {
  const files = readdirSync(DATA).filter((f) => /^holidays-\d{4}\.json$/.test(f)).sort();
  const ins = db.prepare('INSERT INTO holidays (date, name, type, year, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?)');
  let rows = 0;
  let latest = null;
  for (const f of files) {
    const doc = JSON.parse(readFileSync(DATA + f, 'utf8'));
    for (const k of ['year', 'source_instrument', 'effective_date', 'source_url']) {
      if (!doc[k]) throw new Error(`data/${f}: missing ${k}`);
    }
    if (!Array.isArray(doc.rows) || !doc.rows.length) throw new Error(`data/${f}: no rows`);
    for (const r of doc.rows) {
      if (!realDate(r.date) || !r.date.startsWith(`${doc.year}-`) || !r.name || !TYPES.includes(r.type)) {
        throw new Error(`data/${f}: bad row ${JSON.stringify(r)}`);
      }
      ins.run(r.date, r.name, r.type, doc.year, doc.source_instrument, doc.effective_date, doc.source_url);
      rows++;
    }
    latest = doc;
  }
  if (!latest) return { status: 'not_loaded', row_count: 0, note: 'not loaded yet' };
  const years = files.map((f) => f.slice(9, 13)).join(', ');
  return { status: 'loaded', row_count: rows, source_instrument: latest.source_instrument, effective_date: latest.effective_date, note: `Years loaded: ${years}.` };
}
```

`server/handlers/holidays.mjs`:

```js
import { ApiError, requireLoaded } from '../core.mjs';

const loadedYears = (db) => db.prepare('SELECT DISTINCT year FROM holidays ORDER BY year').all().map((r) => r.year).join(', ');
const noDecree = (db) => new ApiError(404, 'not_found', `no holiday decree is loaded for that year; loaded years: ${loadedYears(db)}`);

export function list(db, { year }) {
  requireLoaded(db, 'holidays');
  const rows = db.prepare('SELECT date, name, type, source_instrument, effective_date, source_url FROM holidays WHERE year = ? ORDER BY date, id').all(year);
  if (!rows.length) throw noDecree(db);
  return { year, source_url: rows[0].source_url, holidays: rows.map(({ source_url, ...h }) => h) };
}

// Decree days only: weekends are not listed unless the decree names them.
export function check(db, { date }) {
  requireLoaded(db, 'holidays');
  const decree = db.prepare('SELECT source_instrument, effective_date, source_url FROM holidays WHERE year = ? LIMIT 1').get(Number(date.slice(0, 4)));
  if (!decree) throw noDecree(db);
  const hits = db.prepare('SELECT name, type FROM holidays WHERE date = ? ORDER BY id').all(date);
  return {
    date,
    is_holiday: hits.length > 0,
    ...(hits.length ? { name: hits.map((h) => h.name).join('; '), type: hits[0].type } : {}),
    ...decree
  };
}
```

In `server/routes.mjs`: `import * as holidays from './handlers/holidays.mjs';`, then the `/v1/holidays` handler becomes `holidays.list` and the `/v1/holidays/:date` handler becomes `holidays.check`. Append to the `check_holiday` description: " Weekends count only when the decree names them."

`scripts/check-freshness.mjs`:

```js
// node scripts/check-freshness.mjs [YYYY-MM-DD]
// PRODUCT-SPEC.md section 10. Exits 1 when a hard rule fails: no next-year holiday decree after
// 31 October, or no current-year UMP after 31 January (only once that dataset is loaded).
// Wilayah older than 12 months and tax tables older than 24 months only warn.
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const loaded = (db, name) => ['loaded', 'partial'].includes(db.prepare('SELECT status FROM datasets WHERE dataset = ?').get(name)?.status);
const months = (from, to) => (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());

export function freshness(db, today) {
  const failures = [];
  const warnings = [];
  const y = Number(today.slice(0, 4));
  const has = (table, year) => Boolean(db.prepare(`SELECT 1 FROM ${table} WHERE year = ? LIMIT 1`).get(year));

  if (!loaded(db, 'holidays')) warnings.push('holidays: not loaded');
  else if (today > `${y}-10-31` && !has('holidays', y + 1)) failures.push(`holidays: no ${y + 1} decree loaded after 31 October ${y}; load that year's SKB 3 Menteri list`);

  if (!loaded(db, 'wages_ump')) warnings.push('wages_ump: not loaded');
  else if (today > `${y}-01-31` && !has('wages_ump', y)) failures.push(`wages_ump: no ${y} figures loaded after 31 January ${y}`);

  const now = new Date(`${today}T00:00:00Z`);
  for (const [table, limit] of [['wilayah', 12], ['tax_pph21_ter', 24], ['tax_ptkp', 24]]) {
    const d = db.prepare(`SELECT MAX(effective_date) AS d FROM ${table}`).get()?.d;
    if (d && months(new Date(`${d}T00:00:00Z`), now) > limit) warnings.push(`${table}: newest effective_date ${d} is more than ${limit} months old; check for a newer instrument`);
  }
  return { failures, warnings };
}

if (import.meta.main) {
  const today = process.argv[2] ?? new Date().toISOString().slice(0, 10);
  const db = new DatabaseSync(fileURLToPath(new URL('../build/refnusa.db', import.meta.url)), { readOnly: true });
  const { failures, warnings } = freshness(db, today);
  db.close();
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const f of failures) console.error(`FAIL: ${f}`);
  process.exit(failures.length ? 1 : 0);
}
```

Add `"freshness": "node --disable-warning=ExperimentalWarning scripts/check-freshness.mjs"` to the `scripts` of `package.json`. Append one changelog entry per holiday file (summary: "Loaded the <year> national holidays and cuti bersama from the decree.").

- [ ] **Step 4: run the suite and watch it pass**

Run: `npm test` then `npm run freshness`. Expected: every test passes with clean output; the freshness command exits 0 and may print warnings.

- [ ] **Step 5: commit**

```bash
git add scripts/load/holidays.mjs server/handlers/holidays.mjs server/routes.mjs scripts/check-freshness.mjs test/holidays.test.mjs test/freshness.test.mjs package.json data/changelog.json data/holidays-2026.json
git add data/holidays-2027.json 2>/dev/null || true
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "Holidays from the SKB 3 Menteri decree, freshness check"
```

### Task 3: Docs site, fonts and render harness

**Agent:** implementer (sonnet)

**Files:**
- Create: `site/index.html`, `site/404.html`, `site/site.css`, `site/fonts/` (five woff2 files and three licence texts), `scripts/build-site.mjs`, `test/site.test.mjs`
- Modify: `package.json` (devDependency `puppeteer-core`, script `site`), `data/changelog.json` untouched

**Interfaces:**
- Consumes: `build/refnusa.db` (built by `npm run build`), `ROUTES` from `server/routes.mjs`, `design-system/refnusa/MASTER.md` (the decision block at the top; the generated sections below it are rejected).
- Produces: `buildSite(origin, outDir = 'build/site', dbPath = 'build/refnusa.db')` exported by `scripts/build-site.mjs`; CLI `node --disable-warning=ExperimentalWarning scripts/build-site.mjs https://HOST` writes `build/site/`. Task 4 uploads `build/site/`.

- [ ] **Step 1: fonts (the operator approved the download)**

```bash
npm i -D @fontsource-variable/newsreader@5.3.0 @fontsource/ibm-plex-sans@5.3.0 @fontsource/ibm-plex-mono@5.3.0 puppeteer-core@25.12.0
mkdir -p site/fonts
cp node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2 site/fonts/
cp node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-{400,500,600}-normal.woff2 site/fonts/
cp node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2 site/fonts/
cp node_modules/@fontsource-variable/newsreader/LICENSE site/fonts/LICENSE-newsreader.txt
cp node_modules/@fontsource/ibm-plex-sans/LICENSE site/fonts/LICENSE-ibm-plex-sans.txt
cp node_modules/@fontsource/ibm-plex-mono/LICENSE site/fonts/LICENSE-ibm-plex-mono.txt
npm uninstall @fontsource-variable/newsreader @fontsource/ibm-plex-sans @fontsource/ibm-plex-mono
```

If a file name differs in the installed package, list its `files/` folder and take the latin subset of the same weight; say so in the report.

- [ ] **Step 2: write the failing test**

`test/site.test.mjs`:

```js
// Builds the site against build/refnusa.db, serves it over HTTP like nginx does, and renders it
// in the installed Chrome at 375 and 1440 wide. Screenshots land in build/renders/ for review.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import { buildSite } from '../scripts/build-site.mjs';
import { DATASETS } from '../server/datasets.mjs';
import { ROOT } from './helpers.mjs';

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const out = mkdtempSync(join(tmpdir(), 'refnusa-site-'));
let html, server, base, browser;

before(async () => {
  buildSite('https://example.test', out);
  html = readFileSync(join(out, 'index.html'), 'utf8');
  server = http.createServer((req, res) => {
    const path = normalize(join(out, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    const file = path.endsWith('\\') || path.endsWith('/') ? join(path, 'index.html') : path;
    if (!file.startsWith(out) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
  assert.ok(existsSync(CHROME), `Chrome not found at ${CHROME}; set CHROME_PATH`);
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
after(async () => { await browser?.close(); server?.close(); });

test('every marker and placeholder is filled; the page is noindex', () => {
  for (const s of ['__ORIGIN__', '<!--DATASETS-->', '<!--ROUTES-->', '<!--TOOLS-->']) assert.ok(!html.includes(s), s);
  assert.match(html, /https:\/\/example\.test\/mcp/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
});

test('copy rules: no em dash, no emoji, sentence-case headings', () => {
  const text = html.replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(text, /\u2014/);
  assert.doesNotMatch(text, /\p{Extended_Pictographic}/u);
  for (const [, h] of html.matchAll(/<h2[^>]*>(?:<span[^>]*>[^<]*<\/span>\s*)?([^<]+)<\/h2>/g)) assert.doesNotMatch(h.trim(), /^[A-Z][a-z]+ [A-Z][a-z]/, h);
});

test('every in-page link has a target; the datasets table has one row per dataset', () => {
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.match(html, new RegExp(`id="${id}"`), id);
  const tbody = /id="datasets"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/.exec(html)[1];
  assert.equal((tbody.match(/<tr>/g) || []).length, DATASETS.length);
});

for (const [width, height] of [[375, 812], [1440, 900]]) {
  test(`renders at ${width} px: no sideways scroll, the three families load, one h1`, async () => {
    const page = await browser.newPage();
    await page.setViewport({ width, height });
    await page.goto(`${base}/index.html`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      families: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')),
      h1: document.querySelectorAll('h1').length
    }));
    mkdirSync(`${ROOT}build/renders`, { recursive: true });
    await page.screenshot({ path: `${ROOT}build/renders/index-${width}.png`, fullPage: true });
    await page.close();
    assert.ok(m.overflow <= 0, `horizontal overflow of ${m.overflow}px`);
    for (const f of ['Newsreader', 'IBM Plex Sans', 'IBM Plex Mono']) assert.ok(m.families.includes(f), `${f} not loaded: ${m.families}`);
    assert.equal(m.h1, 1);
  });
}
```

Run `npm test`. Expected: FAIL (`scripts/build-site.mjs` missing).

- [ ] **Step 3: the build script**

`scripts/build-site.mjs`:

```js
// node scripts/build-site.mjs <origin> [outDir]
// Copies site/ to outDir (default build/site), replaces __ORIGIN__ with <origin>, and fills the
// <!--DATASETS-->, <!--ROUTES--> and <!--TOOLS--> markers from build/refnusa.db and the route
// table, so the page states the coverage of the database it ships with and never drifts from the code.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { ROUTES } from '../server/routes.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const STATUS = { loaded: 'Loaded', partial: 'Partial', not_loaded: 'Not loaded yet' };
const LABEL = {
  holidays: 'Public holidays and cuti bersama',
  wages_ump: 'Provincial minimum wage (UMP)',
  wages_umk: 'Regency and city minimum wage (UMK), starter set',
  wilayah: 'Administrative region codes, province to kelurahan',
  postal_codes: 'Postal codes per kelurahan and desa',
  tax_pph21_ter: 'PPh 21 effective average rates (TER)',
  tax_ptkp: 'Non-taxable income (PTKP)',
  prayer_times: 'Prayer times, computed',
  plate_prefixes: 'Vehicle plate prefixes'
};

export function buildSite(origin, out = join(ROOT, 'build/site'), dbPath = join(ROOT, 'build/refnusa.db')) {
  if (!/^https?:\/\/[a-z0-9.:-]+$/i.test(origin)) throw new Error('origin must look like https://host');
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const datasets = db.prepare('SELECT dataset, status, row_count, source_instrument FROM datasets').all();
  db.close();
  const cell = (s) => `<td>${s}</td>`;
  const blocks = {
    '<!--DATASETS-->': datasets.map((d) => `<tr>${cell(`<code>${esc(d.dataset)}</code>`)}${cell(esc(LABEL[d.dataset] ?? d.dataset))}${cell(d.source_instrument ? esc(d.source_instrument) : 'Not sourced yet')}${cell(d.row_count.toLocaleString('en-US'))}${cell(`<span class="status">${STATUS[d.status]}</span>`)}</tr>`).join('\n'),
    '<!--ROUTES-->': ROUTES.filter((r) => r.method).map((r) => `<tr>${cell(`<code>${r.method} ${esc(r.path)}</code>`)}${cell(Object.entries(r.params).map(([k, p]) => `<code>${esc(k)}</code>${p.required ? '' : ' (optional)'}`).join(', ') || 'None')}${cell(esc(r.description))}</tr>`).join('\n'),
    '<!--TOOLS-->': ROUTES.filter((r) => r.tool).map((r) => `<dt><code>${esc(r.tool)}</code></dt><dd>${esc(r.description)}</dd>`).join('\n')
  };
  rmSync(out, { recursive: true, force: true });
  cpSync(join(ROOT, 'site'), out, { recursive: true });
  for (const f of readdirSync(out).filter((n) => n.endsWith('.html'))) {
    let text = readFileSync(join(out, f), 'utf8').replaceAll('__ORIGIN__', origin);
    for (const [marker, value] of Object.entries(blocks)) text = text.replace(marker, value);
    writeFileSync(join(out, f), text);
  }
  return out;
}

if (import.meta.main) {
  if (!process.argv[2]) { console.error('usage: node scripts/build-site.mjs https://HOST [outDir]'); process.exit(2); }
  console.log(`wrote ${buildSite(process.argv[2], process.argv[3])}`);
}
```

Add `"site": "node --disable-warning=ExperimentalWarning scripts/build-site.mjs"` to the `package.json` scripts.

- [ ] **Step 4: the page**

`site/index.html`, exactly this content and structure (class names are yours to keep or rename in `site.css`):

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Refnusa: Indonesian reference data over REST and MCP</title>
<meta name="description" content="Public holidays, minimum wages, region and postal codes, tax tables and prayer times for Indonesia, over a REST API and an MCP server. Every record names the instrument it comes from.">
<link rel="preload" href="/fonts/newsreader-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="masthead">
  <div class="wrap">
    <a class="wordmark" href="/">Refnusa</a>
    <nav aria-label="Sections">
      <a href="#datasets">Datasets</a>
      <a href="#rest">REST</a>
      <a href="#mcp">MCP</a>
      <a href="#sources">Sources</a>
    </nav>
  </div>
</header>
<main id="main">
  <section class="hero wrap">
    <span class="rule" aria-hidden="true"></span>
    <p class="kicker">Reference data for Indonesia, over REST and MCP</p>
    <h1>Indonesian reference data, with the decree behind every figure.</h1>
    <p class="lede">Refnusa serves public holidays, minimum wages, administrative regions and postal codes, income tax tables and prayer times for Indonesia. The same data answers over a REST API and over the Model Context Protocol, so an AI agent can call it directly. Every record carries the instrument it comes from and the date that instrument took effect.</p>
    <div class="examples">
      <figure>
        <figcaption>REST</figcaption>
        <pre><code>curl __ORIGIN__/v1/holidays?year=2026</code></pre>
      </figure>
      <figure>
        <figcaption>MCP in Claude Code</figcaption>
        <pre><code>claude mcp add --transport http refnusa __ORIGIN__/mcp</code></pre>
      </figure>
    </div>
  </section>

  <section id="datasets" class="wrap">
    <h2><span class="num">01</span> Datasets</h2>
    <p>Coverage of this build. A dataset that is not loaded yet answers with a plain 404 that says so, never with a guessed figure.</p>
    <div class="table-scroll">
      <table>
        <thead><tr><th scope="col">Dataset</th><th scope="col">What it holds</th><th scope="col">Source instrument</th><th scope="col">Rows</th><th scope="col">Status</th></tr></thead>
        <tbody>
<!--DATASETS-->
        </tbody>
      </table>
    </div>
  </section>

  <section id="rest" class="wrap">
    <h2><span class="num">02</span> REST API</h2>
    <p>Base URL <code>__ORIGIN__</code>. Responses are JSON, and every record carries <code>source_instrument</code> and <code>effective_date</code>. The free tier needs no key. The machine-readable description is at <a href="__ORIGIN__/openapi.json"><code>/openapi.json</code></a>.</p>
    <div class="table-scroll">
      <table>
        <thead><tr><th scope="col">Route</th><th scope="col">Parameters</th><th scope="col">Returns</th></tr></thead>
        <tbody>
<!--ROUTES-->
        </tbody>
      </table>
    </div>
    <p>A NIK goes to <code>POST /v1/validate/nik</code> in the body, as <code>{"nik": "..."}</code>. It is never logged and never returned.</p>
    <p>Errors look like <code>{"error": "not_found", "message": "..."}</code>. The codes are <code>invalid_parameter</code>, <code>not_found</code>, <code>dataset_not_loaded</code>, <code>rate_limited</code>, <code>bad_json</code> and <code>body_too_large</code>.</p>
  </section>

  <section id="mcp" class="wrap">
    <h2><span class="num">03</span> MCP server</h2>
    <p>Refnusa is a remote MCP server at <code>__ORIGIN__/mcp</code> over Streamable HTTP. It needs no login and exposes the same data as the REST API, one tool per route.</p>
    <figure>
      <figcaption>Claude Code</figcaption>
      <pre><code>claude mcp add --transport http refnusa __ORIGIN__/mcp</code></pre>
    </figure>
    <figure>
      <figcaption>Clients that read an mcpServers file</figcaption>
      <pre><code>{
  "mcpServers": {
    "refnusa": { "type": "http", "url": "__ORIGIN__/mcp" }
  }
}</code></pre>
    </figure>
    <p>In Claude on the web or the desktop app, add it as a custom connector with the same URL.</p>
    <dl class="tools">
<!--TOOLS-->
    </dl>
  </section>

  <section id="sources" class="wrap">
    <h2><span class="num">04</span> Sources and freshness</h2>
    <p>Each dataset follows the instrument that sets it. Holidays and cuti bersama come from the yearly joint decree of three ministers (SKB 3 Menteri). Minimum wages come from each governor's decree. Region codes follow the Kepmendagri wilayah decree through the <a href="https://github.com/cahyadsn/wilayah">cahyadsn/wilayah</a> dataset, and postal codes come from <a href="https://github.com/cahyadsn/wilayah_kodepos">cahyadsn/wilayah_kodepos</a>, both under the MIT licence. The PPh 21 effective rates follow PP 58/2023 and the PTKP amounts follow PMK 101/PMK.010/2016. Prayer times are computed with a documented hisab method and are not an official Kemenag feed.</p>
    <p>These instruments change on a known calendar: the holiday decree each September or October, minimum wages each December, region codes whenever Kemendagri reissues its decree. Changes are listed in <a href="__ORIGIN__/changelog.json"><code>/changelog.json</code></a> and current coverage in <a href="__ORIGIN__/v1/datasets"><code>/v1/datasets</code></a>.</p>
  </section>

  <section id="limits" class="wrap">
    <h2><span class="num">05</span> Limits</h2>
    <p>The free tier has no monthly cap. Each client may send 60 requests a minute; past that the API answers 429 with a <code>Retry-After</code> header.</p>
  </section>
</main>
<footer class="wrap">
  <p>Refnusa is a working name. The service is built and run with AI assistance. Data comes from Indonesian government instruments and the open datasets named above.</p>
</footer>
</body>
</html>
```

`site/404.html`: the same head (title "Page not found: Refnusa"), the same masthead, then a `main` with `<h1>Page not found</h1>`, one sentence ("That page does not exist. The API lives under <code>/v1/</code> and the MCP server at <code>/mcp</code>."), a link back to `/`, and the same footer.

`site/site.css`, from the MASTER.md decision block:
- `@font-face` for `Newsreader` (the variable wght file, `font-weight: 200 800`), `IBM Plex Sans` (400, 500, 600) and `IBM Plex Mono` (400), all `font-display: swap`, `src: url('/fonts/...') format('woff2')`.
- `:root` tokens exactly as the decision block's colour table (`--paper`, `--surface`, `--ink`, `--ink-muted`, `--rule`, `--rule-strong`, `--accent`, `--accent-ink`, `--code-bg`) and the `--space-*` scale (4, 8, 16, 24, 32, 48, 64 px).
- Body: IBM Plex Sans 16px, line height 1.6, `--ink` on `--paper`; paragraphs capped at 68ch.
- `.wrap`: max-width 1120px, centred, 20px side padding below 768px and 32px from 768px.
- Masthead: wordmark in Newsreader 500 at 1.5rem, nav links in IBM Plex Sans 500; a full-width 1px `--rule` line under the masthead; nav wraps under the wordmark below 480px.
- Hero: `.rule` is a standalone 48 by 2 px block in `--accent` above the kicker (a typographic rule, not a border on any box); kicker in IBM Plex Mono 0.8125rem `--ink-muted`; h1 Newsreader 500, `clamp(2.125rem, 1.5rem + 2.6vw, 3.5rem)`, line height 1.05, letter spacing -0.01em, max 18ch; lede 1.125rem `--ink-muted` max 60ch; `.examples` stacks below 1024px and sits in two columns from 1024px.
- h2: Newsreader 500 1.75rem; `.num` in IBM Plex Mono, `--accent`, 0.875rem, before the words.
- Tables: `.table-scroll { overflow-x: auto }`; `border-collapse: collapse`; every cell has a 1px `--rule` bottom line; header cells a 1px `--rule-strong` bottom line, IBM Plex Sans 600 0.875rem; cell padding 8px 12px; `code` in cells may wrap with `overflow-wrap: anywhere`.
- Code: IBM Plex Mono 0.875rem; `pre` on `--code-bg` with a full 1px `--rule` border, radius 2px, padding 12px 16px, `overflow-x: auto`; `figcaption` IBM Plex Mono 0.75rem `--ink-muted`.
- `.status` in IBM Plex Mono; tools list `dt` in IBM Plex Mono, `dd` in `--ink-muted` with 16px bottom margin.
- Links: `--ink` with `text-decoration-color: var(--accent)`, 1px underline, offset 3px; hover `--accent-ink`; `transition: color 150ms`; `@media (prefers-reduced-motion: reduce)` removes the transition.
- `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`; `.skip` hidden until focused, then visible top left.
- Nothing else: no shadows, no gradients, no radius above 2px, no pill shapes, no uppercase labels, no hover lifts.

- [ ] **Step 5: run the suite and look at the renders**

Run: `npm test`. Expected: PASS, clean output. Open `build/renders/index-375.png` and `index-1440.png` and describe in the report what you see: hierarchy, the hero, the tables, anything clipped.

- [ ] **Step 6: commit**

```bash
git add site scripts/build-site.mjs test/site.test.mjs package.json package-lock.json
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "Docs page in the gazette design, site build and render harness"
```

### Task 4: Deploy kit and the first deploy (walking skeleton live)

**Agent:** implementer (sonnet); task review on opus (shared server with a live product)

**Files:**
- Create: `deploy/vps/deploy.sh`, `deploy/vps/README.md`, `deploy/vps/nginx/refnusa-http.conf`, `deploy/vps/nginx/refnusa-https.conf`, `deploy/vps/systemd/refnusa-api.service`, `test/deploy-kit.test.mjs`
- Read, never modify: `D:\!! Claude\MONEY MAKING\05 - TiadaKesan\tiadakesan\deploy\vps\` (the source of the copy)

**Interfaces:**
- Consumes: `npm run build` (writes `build/refnusa.db`), `buildSite(origin)` / `npm run site -- https://HOST` (writes `build/site/`), `server/`, `package.json`, `/health` answering `{ "status": "ok", "version" }`.
- Produces: `bash deploy/vps/deploy.sh check|deploy|rollback HOST` and `bash deploy/vps/deploy.sh selftest`; the live service at `https://refnusa.43-156-92-70.sslip.io`.

Shared-server facts (verified 2026-09-23, with the Cellfolk session's note): nginx includes `sites-enabled/*` alphabetically; `default` holds the only `listen 80 default_server`; nothing declares `default_server` on 443, so the first 443 server block in include order is what clients without SNI get (today TiadaKesan's). Three projects deploy tonight (KitAjar, Cellfolk, Refnusa). Every project wraps each nginx write, `nginx -t`, reload and certbot call in `flock -w 300 /var/lock/playgroundserver-deploy.lock`, and names its link `zz-<slug>`.

- [ ] **Step 1: write the failing test**

`test/deploy-kit.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { ROOT } from './helpers.mjs';

const BASH = ['C:/Program Files/Git/bin/bash.exe', '/usr/bin/bash', '/bin/bash'].find(existsSync) || 'bash';

test('deploy kit selftest passes', () => {
  const out = execFileSync(BASH, ['deploy/vps/deploy.sh', 'selftest'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(out, /selftest passed/);
});
```

Run `npm test`. Expected: FAIL (no kit).

- [ ] **Step 2: nginx templates, exactly**

`deploy/vps/nginx/refnusa-http.conf`:

```nginx
# Refnusa, HTTP phase before its certificate exists. Rendered by deploy/vps/deploy.sh (__HOST__,
# __ALIASES__). Installed as /etc/nginx/sites-available/refnusa, enabled as sites-enabled/zz-refnusa
# so it sorts after every other site. Never default_server. IPv4 only.

map $request_uri $refnusa_log_path {
    ~^(?<refnusa_path>[^?]*) $refnusa_path;
}
log_format refnusa '$remote_addr - [$time_local] "$request_method $refnusa_log_path $server_protocol" $status $body_bytes_sent "$http_user_agent"';

server {
    listen 80;
    server_name __HOST__ __ALIASES__;

    access_log /var/log/nginx/refnusa-access.log refnusa;
    error_log  /var/log/nginx/refnusa-error.log;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/refnusa/acme;
        default_type text/plain;
        try_files $uri =404;
    }

    location / {
        return 503;
    }
}
```

`deploy/vps/nginx/refnusa-https.conf`:

```nginx
# Refnusa, HTTPS phase. Rendered by deploy/vps/deploy.sh: __HOST__ becomes the public hostname, the
# REDIRECT_HOSTS names join the port 80 server_name, and one 301 block per name is appended on 443.
# Installed as /etc/nginx/sites-available/refnusa, enabled as sites-enabled/zz-refnusa so it sorts
# after every other site and never becomes the certificate shown without SNI. Never default_server.
# IPv4 only. Access log lines carry the path without the query string.

map $request_uri $refnusa_log_path {
    ~^(?<refnusa_path>[^?]*) $refnusa_path;
}
log_format refnusa '$remote_addr - [$time_local] "$request_method $refnusa_log_path $server_protocol" $status $body_bytes_sent "$http_user_agent"';

server {
    listen 80;
    server_name __HOST__ __ALIASES__;

    access_log /var/log/nginx/refnusa-access.log refnusa;
    error_log  /var/log/nginx/refnusa-error.log;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/refnusa/acme;
        default_type text/plain;
        try_files $uri =404;
    }

    location / {
        return 301 https://__HOST__$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name __HOST__;

    ssl_certificate     /etc/letsencrypt/live/__HOST__/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/__HOST__/privkey.pem;

    access_log /var/log/nginx/refnusa-access.log refnusa;
    error_log  /var/log/nginx/refnusa-error.log;

    root  /var/www/refnusa/site;
    index index.html;
    error_page 404 /404.html;
    charset utf-8;

    gzip on;
    gzip_types text/css application/json text/plain;

    # Server level only: an add_header inside a location would drop all of these there.
    add_header Content-Security-Policy "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "DENY" always;
    add_header X-Robots-Tag "noindex, nofollow" always;
    add_header Permissions-Policy "camera=(), geolocation=(), microphone=(), payment=(), usb=()" always;

    # The API: REST, MCP, health, OpenAPI and the changelog. The app sets its own CORS and
    # content-type headers and rate-limits per client from X-Real-IP.
    location ~ ^/(v1/|mcp$|sse$|health$|openapi\.json$|changelog\.json$) {
        client_max_body_size 64k;
        client_body_buffer_size 64k;
        proxy_hide_header X-Content-Type-Options;

        proxy_pass http://127.0.0.1:8788;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_connect_timeout 3s;
        proxy_send_timeout 10s;
        proxy_read_timeout 15s;
    }

    location = /404 {
        return 404;
    }

    location / {
        try_files $uri $uri.html $uri/ =404;
    }
}
```

- [ ] **Step 3: systemd unit, exactly**

`deploy/vps/systemd/refnusa-api.service`: copy TiadaKesan's `tiadakesan-api.service` and change only: the description comment and `Description=Refnusa API (127.0.0.1:8788)`; `User=refnusa`, `Group=refnusa`; `WorkingDirectory=/opt/refnusa/app`; `EnvironmentFile=/etc/refnusa/env`; `Environment=PATH=/opt/refnusa/node/bin:/usr/bin:/bin`; `ExecStart=/opt/refnusa/node/bin/node --max-old-space-size=96 --disable-warning=ExperimentalWarning server/server.mjs`; `SyslogIdentifier=refnusa-api`; delete the `ReadWritePaths=` line (the service writes nothing: the database is opened read-only); in the comment about payments, say instead that the API never needs outbound network. Everything else (limits, hardening, `IPAddressDeny=any`, `IPAddressAllow=localhost`) stays byte for byte.

- [ ] **Step 4: the deploy script**

Copy `05 - TiadaKesan/tiadakesan/deploy/vps/deploy.sh` to `deploy/vps/deploy.sh` and make exactly these changes:

1. Header comment and every message: TiadaKesan becomes Refnusa, `tiadakesan` becomes `refnusa` in paths, users, units and file names. `TIADAKESAN_SOURCE_ONLY` becomes `REFNUSA_SOURCE_ONLY`.
2. Constants: delete `THEMES`; `UNITS="refnusa-api.service"`; `STAGE=/var/tmp/refnusa-stage`; `STATE=/var/backups/refnusa`; `ACME=/var/www/refnusa/acme`; `SITE_AVAIL=/etc/nginx/sites-available/refnusa`; `SITE_LINK=/etc/nginx/sites-enabled/zz-refnusa`; add `API_PORT=8788` and `LOCK=/var/lock/playgroundserver-deploy.lock`.
3. Delete `set_data_api` and every call to it.
4. `manifest_unexpected`: the allowed lines are `./sites-available/refnusa` and `./sites-enabled/zz-refnusa`: `grep -Ev ' \./sites-(available/refnusa|enabled/zz-refnusa)( |$)'`.
5. Lock: add `take_lock() { exec 9>"$LOCK"; flock -w 300 9 || die "another deploy has held $LOCK for 5 minutes; try again"; say "holding $LOCK"; }` and call it as the first line of `r_install`, `r_certify`, `r_finish` and `r_rollback`. The lock is released when the remote bash exits.
6. `r_check`: the port check uses `$API_PORT` and `refnusa-api`; the Node check uses `/opt/refnusa/node`; the "now" line reports Refnusa's site file, link, certificate and service. Add one read-only line: `say "TiadaKesan health through nginx: $(curl -s -o /dev/null -w '%{http_code}' --max-time 10 --resolve tiadakesantanpakehadiranmu.com:443:127.0.0.1 https://tiadakesantanpakehadiranmu.com/api/health || true)"`; a result other than 200 is a check failure ("TiadaKesan is not healthy before this deploy; nothing was changed").
7. `install_node`: `/opt/refnusa/node` and `/opt/refnusa/.node-download`; same version, checksum and `node:sqlite` check.
8. `ensure_user_dirs`: system group and user `refnusa` with home `/opt/refnusa` and shell `/usr/sbin/nologin`; directories `/opt/refnusa`, `/var/www/refnusa`, `$ACME` (755 root) and `/etc/refnusa` (700 root). No `/var/lib` directory.
9. `write_env`: `/etc/refnusa/env` with `PORT=8788`, `BIND=127.0.0.1`, `DB_PATH=/opt/refnusa/app/build/refnusa.db`, `PUBLIC_ORIGIN=https://$HOST`; the mismatch warning checks `PUBLIC_ORIGIN`.
10. `install_units`: only `refnusa-api.service`; `systemd-analyze verify` on it.
11. `wait_health`: `curl -fs --max-time 2 http://127.0.0.1:8788/health` must match `"status"[[:space:]]*:[[:space:]]*"ok"`; the journal command uses `refnusa-api`.
12. `r_install`: the upload holds `server/`, `build/refnusa.db`, `build/site/`, `package.json`, `deploy/vps/nginx`, `deploy/vps/systemd`. Compose `$STAGE/app` from `server`, `package.json` and `build/refnusa.db` (keeping the `build/` folder), sync it to `/opt/refnusa/app`, and sync `$STAGE/build/site` to `/var/www/refnusa/site`. Check the upload is complete before anything else.
13. `r_acme_probe`, `r_certify`: probe file `refnusa-probe-$1`. `r_certify` keeps its flags; the server already has a Let's Encrypt account, so certbot registers nothing new.
14. `r_finish`: delete the cleanup timer step; the server-side request is `https://$HOST/health`; the redirect check path is `/v1/datasets?x=y`.
15. `r_rollback`: removes `zz-refnusa`, `nginx -t`, reload; stops and disables `refnusa-api.service`; lists what it keeps.
16. `upload`: `npm run build` and `npm run site -- "https://$HOST"` run locally first (in `cmd_deploy`), then `tar -cf - -C "$REPO" server build/refnusa.db build/site package.json deploy/vps/nginx deploy/vps/systemd`.
17. `cmd_deploy`: before anything else, `verify_200 https://tiadakesantanpakehadiranmu.com/ "TiadaKesan home, before"` and the same for `/api/health`; it requires `server/server.mjs`; it ends with `verify_200` on `https://$HOST/`, `https://$HOST/health`, `https://$HOST/v1/datasets`, one MCP check (`curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' --data '{"jsonrpc":"2.0","id":1,"method":"ping"}' https://$HOST/mcp` must be 200), then TiadaKesan's two URLs again. If a TiadaKesan URL fails after the deploy, run `remote remote-rollback "$HOST" "$REDIRECTS"` and die with "TiadaKesan answered <code> after the Refnusa deploy; Refnusa was taken out of nginx".
18. `cmd_selftest`: delete the `_headers`, `_redirects`, theme and data-api checks; keep the placeholder, access-log, log_format, http2-strip, redirect-rendering and redirect-list checks with `refnusa` names; add: no `default_server` in either template; `[[ zz-refnusa > tiadakesan ]]`; both templates proxy to `127.0.0.1:8788` or serve only ACME; the API location regex covers `/v1/`, `/mcp`, `/health`, `/openapi.json` and `/changelog.json`.

`deploy/vps/README.md`: a short version of TiadaKesan's README with Refnusa's paths, port, the `zz-refnusa` link, the shared lock, the commands, rollback, and "Switching to a real domain" (the old sslip name goes into `REDIRECT_HOSTS`, `PUBLIC_ORIGIN` in `/etc/refnusa/env` changes, `npm run site` runs with the new origin inside deploy).

- [ ] **Step 5: selftest, then the harness**

Run: `bash deploy/vps/deploy.sh selftest`, then `npm test`. Expected: PASS.

- [ ] **Step 6: check the server, then deploy**

```bash
bash deploy/vps/deploy.sh check refnusa.43-156-92-70.sslip.io
bash deploy/vps/deploy.sh deploy refnusa.43-156-92-70.sslip.io
```

Read the check before the deploy: stop on `CHECK FAILED`. If the certificate step fails with a Let's Encrypt rate limit naming sslip.io, report it; the API still runs on 127.0.0.1 and the next deploy retries. If the `/etc/nginx` comparison fails because another project's file changed during the deploy (KitAjar or Cellfolk), that is not a Refnusa fault: confirm the extra lines name only `zz-kitajar`, `zz-cellfolk` or their `sites-available` files, re-run the deploy once, and report both runs.

Paste into the report: the check summary, the final verification lines, and
`curl -s https://refnusa.43-156-92-70.sslip.io/health` and `curl -s -o /dev/null -w '%{http_code}' https://tiadakesantanpakehadiranmu.com/api/health`.

- [ ] **Step 7: commit**

```bash
git add deploy test/deploy-kit.test.mjs
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "Deploy kit for the shared VPS, first deploy"
```

### Task 5: Wilayah and postal codes

**Agent:** implementer (sonnet)

**Files:**
- Create: `scripts/import-cahyadsn.mjs`, `data/wilayah.tsv`, `data/wilayah-coords.tsv`, `data/postal-codes.tsv`, `data/wilayah.meta.json`, `scripts/load/wilayah.mjs`, `scripts/load/postal_codes.mjs`, `server/handlers/wilayah.mjs`, `server/handlers/postal.mjs`, `test/wilayah.test.mjs`
- Modify: `server/routes.mjs` (handlers of `/v1/wilayah`, `/v1/wilayah/:code`, `/v1/postal-codes/reverse`, `/v1/postal-codes/:wilayah_code`, tool `reverse_postal_code`), `data/changelog.json`

**Interfaces:**
- Consumes: the cached dumps in `D:\!! Claude\MONEY MAKING\06 - Refnusa\_local_state\sources\cahyadsn\` (`wilayah.sql`, `wilayah_level_1_2.sql`, `wilayah_kodepos.json`; provenance in `SOURCES.txt` there).
- Produces: `wilayah` rows with `level` (`provinsi` 2 characters, `kabupaten` 5, `kecamatan` 8, `kelurahan` 13), `parent_code`, and `latitude`, `longitude`, `elevation_m`, `utc_offset` on provinces and kabupaten/kota. Tasks 6 and 7 read these columns. `datasets.source_instrument` for `wilayah` and `postal_codes`.

Facts about the dumps (checked 2026-09-23): `wilayah.sql` has one tuple per line, `('code','name'),`, quotes escaped as `''` (for example `('11.01.02.2018','Pasi Kuala Ba''u')`), 91,599 tuples: 38 provinces, 514 kabupaten/kota, 7,285 kecamatan, 83,762 kelurahan/desa. `wilayah_level_1_2.sql` tuples start `('code','name','ibukota', lat, lng, elv, tz, ...` with a very long boundary string after; 552 rows; tz is 7, 8 or 9. `wilayah_kodepos.json` is one object mapping each of the 83,762 kelurahan codes to a five-digit postal code; every key exists in `wilayah.sql`.

- [ ] **Step 1: import the dumps into committed data files**

`scripts/import-cahyadsn.mjs`:

```js
// node scripts/import-cahyadsn.mjs [sourceDir]
// Converts the cached cahyadsn dumps (default ../_local_state/sources/cahyadsn) into committed files:
//   data/wilayah.tsv         code, name                                   every level, from db/wilayah.sql
//   data/wilayah-coords.tsv  code, latitude, longitude, elevation_m, utc_offset   provinces and kab/kota
//   data/postal-codes.tsv    wilayah_code, postal_code                    from json/wilayah_kodepos.json
// Re-run after every Kemendagri wilayah reissue (WORKBOOK section 5), then update data/wilayah.meta.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = process.argv[2] || fileURLToPath(new URL('../../_local_state/sources/cahyadsn/', import.meta.url));
const name = (s) => {
  const v = s.replace(/''/g, "'");
  if (/[\t\r\n]/.test(v) || !v.trim()) throw new Error(`unusable name: ${JSON.stringify(v)}`);
  return v;
};

const wilayah = [...readFileSync(`${SRC}/wilayah.sql`, 'utf8').matchAll(/^\('([0-9.]+)','((?:[^']|'')*)'\)[,;]\s*$/gm)]
  .map((m) => `${m[1]}\t${name(m[2])}`);
const coords = [...readFileSync(`${SRC}/wilayah_level_1_2.sql`, 'utf8').matchAll(/^\('([0-9.]+)','(?:[^']|'')*','(?:[^']|'')*', *(-?[0-9.]+), *(-?[0-9.]+), *(-?[0-9.]+), *([0-9]+),/gm)]
  .map((m) => [m[1], Number(m[2]).toFixed(6), Number(m[3]).toFixed(6), m[4], m[5]].join('\t'));
const postal = Object.entries(JSON.parse(readFileSync(`${SRC}/wilayah_kodepos.json`, 'utf8'))).map(([c, p]) => `${c}\t${p}`);

if (wilayah.length < 90000 || coords.length < 500 || postal.length < 80000) {
  throw new Error(`unexpected counts: wilayah ${wilayah.length}, coords ${coords.length}, postal ${postal.length}`);
}
writeFileSync(`${ROOT}data/wilayah.tsv`, `code\tname\n${wilayah.join('\n')}\n`);
writeFileSync(`${ROOT}data/wilayah-coords.tsv`, `code\tlatitude\tlongitude\televation_m\tutc_offset\n${coords.join('\n')}\n`);
writeFileSync(`${ROOT}data/postal-codes.tsv`, `wilayah_code\tpostal_code\n${postal.join('\n')}\n`);
console.log(`wilayah ${wilayah.length}, coordinates ${coords.length}, postal ${postal.length}`);
```

Run it; expected output `wilayah 91599, coordinates 552, postal 83762`. Add `data/*.tsv text eol=lf` to `.gitattributes`.

`data/wilayah.meta.json`, exactly:

```json
{
  "wilayah": {
    "source_instrument": "Kepmendagri No 300.2.2-2138 Tahun 2025 as stated in the header of cahyadsn/wilayah db/wilayah.sql (the repository README cites No 300.2.2-2430 Tahun 2025), commit 55a496d, MIT",
    "effective_date": "2026-02-13",
    "effective_date_note": "Snapshot date: the file's own last-edit date. The decree's signing date is not in the source.",
    "source_url": "https://github.com/cahyadsn/wilayah/blob/55a496d3662bf173a65d6860f75ed6be625f2430/db/wilayah.sql"
  },
  "coordinates": {
    "source_instrument": "cahyadsn/wilayah db/wilayah_level_1_2.sql, header: sesuai Kepmendagri No 300.2.2-2138 Tahun 2025, commit 55a496d, MIT",
    "effective_date": "2026-05-11",
    "source_url": "https://github.com/cahyadsn/wilayah/blob/55a496d3662bf173a65d6860f75ed6be625f2430/db/wilayah_level_1_2.sql"
  },
  "postal_codes": {
    "source_instrument": "cahyadsn/wilayah_kodepos json/wilayah_kodepos.json, commit ba84971, MIT",
    "effective_date": "2026-07-17",
    "source_url": "https://github.com/cahyadsn/wilayah_kodepos/blob/ba8497156c5cc9bcbfc527f7b8875d403eda2354/json/wilayah_kodepos.json"
  }
}
```

- [ ] **Step 2: write the failing tests**

`test/wilayah.test.mjs`:

```js
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, rpc } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the provinces: 38, Jakarta by its full name, with the source named', async () => {
  const r = await api(s.base, '/v1/wilayah');
  assert.equal(r.status, 200);
  assert.equal(r.body.items.length, 38);
  assert.ok(r.body.items.some((i) => i.code === '31' && i.name === 'Daerah Khusus Ibukota Jakarta' && i.level === 'provinsi'));
  assert.match(r.body.source_instrument, /Kepmendagri/);
  assert.equal(r.body.effective_date, '2026-02-13');
});

test('children of a province carry coordinates and a UTC offset', async () => {
  const r = await api(s.base, '/v1/wilayah?parent_code=31');
  const pusat = r.body.items.find((i) => i.code === '31.71');
  assert.equal(pusat.name, 'Kota Administrasi Jakarta Pusat');
  assert.equal(pusat.level, 'kabupaten');
  assert.equal(pusat.utc_offset, 7);
  assert.ok(Math.abs(pusat.latitude - -6.172913) < 0.00001);
  const bali = await api(s.base, '/v1/wilayah/51.71');
  assert.equal(bali.body.utc_offset, 8);
});

test('one kelurahan by code; SQL-escaped quotes come out as one apostrophe', async () => {
  const cideng = await api(s.base, '/v1/wilayah/31.71.01.1002');
  assert.equal(cideng.status, 200);
  assert.deepEqual([cideng.body.name, cideng.body.level, cideng.body.parent_code], ['Cideng', 'kelurahan', '31.71.01']);
  assert.equal((await api(s.base, '/v1/wilayah/11.01.02.2018')).body.name, "Pasi Kuala Ba'u");
});

test('the whole kelurahan list is refused; unknown codes are 404', async () => {
  const all = await api(s.base, '/v1/wilayah?level=kelurahan');
  assert.equal(all.status, 400);
  assert.match(all.body.message, /parent_code/);
  assert.equal((await api(s.base, '/v1/wilayah/99.99')).status, 404);
  assert.equal((await api(s.base, '/v1/wilayah?parent_code=99')).status, 404);
});

test('postal codes both ways', async () => {
  const one = await api(s.base, '/v1/postal-codes/31.71.01.1001');
  assert.deepEqual(one.body.postal_codes, ['10110']);
  assert.match(one.body.source_instrument, /wilayah_kodepos/);
  const back = await api(s.base, '/v1/postal-codes/reverse?code=10150');
  assert.ok(back.body.wilayah.some((w) => w.code === '31.71.01.1002' && w.name === 'Cideng'));
  assert.equal((await api(s.base, '/v1/postal-codes/31.71')).status, 400);
  assert.equal((await api(s.base, '/v1/postal-codes/reverse?code=00000')).status, 404);
});

test('MCP get_wilayah and reverse_postal_code', async () => {
  const kids = await rpc(s.base, 'tools/call', { name: 'get_wilayah', arguments: { parent_code: '31.71' } });
  assert.ok(kids.body.result.structuredContent.items.some((i) => i.code === '31.71.01' && i.name === 'Gambir'));
  const rev = await rpc(s.base, 'tools/call', { name: 'reverse_postal_code', arguments: { postal_code: '10110' } });
  assert.equal(rev.body.result.structuredContent.wilayah[0].code, '31.71.01.1001');
});

test('coverage counts match the snapshot', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets;
  assert.equal(d.find((x) => x.dataset === 'wilayah').row_count, 91599);
  assert.equal(d.find((x) => x.dataset === 'postal_codes').row_count, 83762);
});
```

Run `npm test`. Expected: FAIL.

- [ ] **Step 3: loaders**

`scripts/load/wilayah.mjs`:

```js
// Loads data/wilayah.tsv and data/wilayah-coords.tsv (written by scripts/import-cahyadsn.mjs).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const LEVEL = { 2: 'provinsi', 5: 'kabupaten', 8: 'kecamatan', 13: 'kelurahan' };
export const tsv = (file) => readFileSync(DATA + file, 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.replace(/\r$/, '').split('\t'));

export function load(db) {
  const meta = JSON.parse(readFileSync(`${DATA}wilayah.meta.json`, 'utf8'));
  const coords = new Map(tsv('wilayah-coords.tsv').map(([code, ...v]) => [code, v.map(Number)]));
  const ins = db.prepare('INSERT INTO wilayah (code, name, level, parent_code, latitude, longitude, elevation_m, utc_offset, source_instrument, effective_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  let n = 0;
  for (const [code, name] of tsv('wilayah.tsv')) {
    const level = LEVEL[code.length];
    if (!level || !name) throw new Error(`data/wilayah.tsv: bad row ${code}`);
    const parent = level === 'provinsi' ? null : code.slice(0, code.lastIndexOf('.'));
    ins.run(code, name, level, parent, ...(coords.get(code) ?? [null, null, null, null]), meta.wilayah.source_instrument, meta.wilayah.effective_date);
    n++;
  }
  const orphans = db.prepare('SELECT COUNT(*) AS n FROM wilayah w WHERE parent_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM wilayah p WHERE p.code = w.parent_code)').get().n;
  if (orphans) throw new Error(`data/wilayah.tsv: ${orphans} rows whose parent code does not exist`);
  const missing = db.prepare("SELECT COUNT(*) AS n FROM wilayah WHERE level IN ('provinsi', 'kabupaten') AND latitude IS NULL").get().n;
  return {
    status: 'loaded', row_count: n,
    source_instrument: meta.wilayah.source_instrument, effective_date: meta.wilayah.effective_date,
    note: `${n} regions. Coordinates and UTC offsets for provinces and kabupaten/kota from ${meta.coordinates.source_instrument}; ${missing} without coordinates.`
  };
}
```

`scripts/load/postal_codes.mjs`:

```js
// Loads data/postal-codes.tsv (written by scripts/import-cahyadsn.mjs).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tsv } from './wilayah.mjs';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));

export function load(db) {
  const meta = JSON.parse(readFileSync(`${DATA}wilayah.meta.json`, 'utf8')).postal_codes;
  const ins = db.prepare('INSERT INTO postal_codes (wilayah_code, postal_code, source_instrument, effective_date) VALUES (?, ?, ?, ?)');
  let n = 0;
  for (const [code, postal] of tsv('postal-codes.tsv')) {
    if (!/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(code) || !/^\d{5}$/.test(postal)) throw new Error(`data/postal-codes.tsv: bad row ${code}`);
    ins.run(code, postal, meta.source_instrument, meta.effective_date);
    n++;
  }
  const orphans = db.prepare('SELECT COUNT(*) AS n FROM postal_codes p WHERE NOT EXISTS (SELECT 1 FROM wilayah w WHERE w.code = p.wilayah_code)').get().n;
  return { status: 'loaded', row_count: n, source_instrument: meta.source_instrument, effective_date: meta.effective_date, note: `${n} kelurahan and desa; ${orphans} without a matching wilayah code.` };
}
```

- [ ] **Step 4: handlers**

`server/handlers/wilayah.mjs`:

```js
import { ApiError, requireLoaded } from '../core.mjs';

const COLS = 'code, name, level, parent_code, latitude, longitude, elevation_m, utc_offset';
const tidy = (row) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null));
const source = (db) => db.prepare("SELECT source_instrument, effective_date FROM datasets WHERE dataset = 'wilayah'").get();

export function one(db, { code }) {
  requireLoaded(db, 'wilayah');
  const row = db.prepare(`SELECT ${COLS}, source_instrument, effective_date FROM wilayah WHERE code = ?`).get(code);
  if (!row) throw new ApiError(404, 'not_found', 'no region has that code');
  return tidy(row);
}

export function list(db, { level, parent_code, code }) {
  requireLoaded(db, 'wilayah');
  if (code) return { items: [one(db, { code })], ...source(db) };
  if (!parent_code) {
    if (level && level !== 'provinsi') throw new ApiError(400, 'invalid_parameter', `level ${level} needs parent_code; list the provinces first, then walk down`);
    return { items: db.prepare(`SELECT ${COLS} FROM wilayah WHERE level = 'provinsi' ORDER BY code`).all().map(tidy), ...source(db) };
  }
  if (!db.prepare('SELECT 1 FROM wilayah WHERE code = ?').get(parent_code)) throw new ApiError(404, 'not_found', 'no region has that parent_code');
  const rows = level
    ? db.prepare(`SELECT ${COLS} FROM wilayah WHERE parent_code = ? AND level = ? ORDER BY code`).all(parent_code, level)
    : db.prepare(`SELECT ${COLS} FROM wilayah WHERE parent_code = ? ORDER BY code`).all(parent_code);
  return { items: rows.map(tidy), ...source(db) };
}
```

`server/handlers/postal.mjs`:

```js
import { ApiError, requireLoaded } from '../core.mjs';

export function forRegion(db, { wilayah_code }) {
  requireLoaded(db, 'postal_codes');
  if (wilayah_code.length !== 13) throw new ApiError(400, 'invalid_parameter', 'wilayah_code must be a kelurahan or desa code of 13 characters, like 31.71.01.1001');
  const rows = db.prepare('SELECT postal_code, source_instrument, effective_date FROM postal_codes WHERE wilayah_code = ? ORDER BY postal_code').all(wilayah_code);
  if (!rows.length) throw new ApiError(404, 'not_found', 'no postal code is recorded for that wilayah code');
  return { wilayah_code, postal_codes: rows.map((r) => r.postal_code), source_instrument: rows[0].source_instrument, effective_date: rows[0].effective_date };
}

// REST passes `code`, the MCP tool passes `postal_code`.
export function reverse(db, { code, postal_code }) {
  requireLoaded(db, 'postal_codes');
  const pc = postal_code ?? code;
  const rows = db.prepare('SELECT w.code, w.name, w.level, p.source_instrument, p.effective_date FROM postal_codes p JOIN wilayah w ON w.code = p.wilayah_code WHERE p.postal_code = ? ORDER BY w.code').all(pc);
  if (!rows.length) throw new ApiError(404, 'not_found', 'no region carries that postal code');
  return { postal_code: pc, wilayah: rows.map(({ code: c, name, level }) => ({ code: c, name, level })), source_instrument: rows[0].source_instrument, effective_date: rows[0].effective_date };
}
```

In `server/routes.mjs`: import both modules; `/v1/wilayah` gets `wilayah.list`, `/v1/wilayah/:code` gets `wilayah.one`, `/v1/postal-codes/reverse` and the `reverse_postal_code` tool get `postal.reverse`, `/v1/postal-codes/:wilayah_code` gets `postal.forRegion`. Append two changelog entries (wilayah and postal_codes, with the meta values).

- [ ] **Step 5: run the suite**

Run: `npm test`. Expected: PASS, clean output, `npm run build` prints `wilayah: loaded (91599 rows)` and `postal_codes: loaded (83762 rows)`.

- [ ] **Step 6: commit**

```bash
git add .gitattributes scripts/import-cahyadsn.mjs scripts/load/wilayah.mjs scripts/load/postal_codes.mjs server/handlers/wilayah.mjs server/handlers/postal.mjs server/routes.mjs data/wilayah.tsv data/wilayah-coords.tsv data/postal-codes.tsv data/wilayah.meta.json data/changelog.json test/wilayah.test.mjs
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "Wilayah codes and postal codes from the cahyadsn datasets"
```

### Task 6: NIK and plate validators

**Agent:** implementer (sonnet)

**Files:**
- Create: `server/nik.mjs`, `server/plate.mjs`, `server/handlers/validate.mjs`, `scripts/load/plate_prefixes.mjs`, `test/validate.test.mjs`
- Modify: `server/routes.mjs` (handlers of `validate_nik` and `validate_plate`), `data/changelog.json` only if plate prefixes load
- Commit also, if scout task D5 wrote them: `data/nik-source.json`, `data/plate-prefixes.json`

**Interfaces:**
- Consumes: `wilayah` rows (Task 5); from D5, optionally `data/nik-source.json` `{ "source_instrument", "article", "source_url" }` and `data/plate-prefixes.json` `{ source_instrument, effective_date, source_url, rows: [{ prefix, region_name }] }`.
- Produces: `parseNik(nik)` and `parsePlate(plate)`.

- [ ] **Step 1: write the failing tests**

`test/validate.test.mjs`:

```js
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { parseNik } from '../server/nik.mjs';
import { parsePlate } from '../server/plate.mjs';
import { startServer, api, rpc } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());
const nik = (value) => api(s.base, '/v1/validate/nik', { method: 'POST', body: { nik: value } });

test('parseNik reads region, sex and birth digits', () => {
  assert.deepEqual(parseNik('3171010101900001'), { format_valid: true, kecamatan_code: '31.71.01', sex: 'male', birth: { day: 1, month: 1, year_2digit: '90' } });
  assert.equal(parseNik('3171014101900001').sex, 'female');
  assert.equal(parseNik('3171014101900001').birth.day, 1);
});

test('parseNik refuses bad structure', () => {
  for (const bad of ['317101010190000', '31710101019000011', '31710101019O0001', '3171010113900001', '3171013002900001', '3171010101900000', '3171013202900001']) {
    assert.equal(parseNik(bad).format_valid, false, bad);
  }
  assert.equal(parseNik('3171012902000001').format_valid, true);
  assert.equal(parseNik('3171012902010001').format_valid, false);
});

test('POST /v1/validate/nik names the region and never returns the NIK', async () => {
  const r = await nik('3171010101900001');
  assert.equal(r.status, 200);
  assert.equal(r.body.format_valid, true);
  assert.equal(r.body.region_found, true);
  assert.equal(r.body.kecamatan, 'Gambir');
  assert.equal(r.body.kabupaten_kota, 'Kota Administrasi Jakarta Pusat');
  assert.match(r.body.source_instrument, /Kepmendagri/);
  assert.doesNotMatch(JSON.stringify(r.body), /3171010101900001/);
});

test('region digits that match no code: format valid, region not found, not "invalid"', async () => {
  const r = await nik('9999010101900001');
  assert.equal(r.body.format_valid, true);
  assert.equal(r.body.region_found, false);
  assert.match(r.body.note, /regency split/);
});

test('the NIK never reaches the log, and GET is not a route', async () => {
  await nik('3171010101901234');
  const get = await api(s.base, '/v1/validate/nik?nik=3171010101905678');
  assert.equal(get.status, 404);
  await new Promise((ok) => setTimeout(ok, 100));
  assert.doesNotMatch(s.logs(), /3171010101901234|3171010101905678/);
});

test('plates: format first, region when the prefix table is loaded', async () => {
  assert.deepEqual(parsePlate(' b 1234  xyz '), { valid: true, plate: 'B 1234 XYZ', prefix: 'B' });
  assert.equal(parsePlate('1234 B').valid, false);
  assert.equal(parsePlate('ABC 1').valid, false);
  const r = await api(s.base, '/v1/validate/plate?plate=D%201%20AB');
  assert.equal(r.status, 200);
  assert.equal(r.body.valid, true);
  assert.equal(r.body.prefix, 'D');
  const bad = await api(s.base, '/v1/validate/plate?plate=12345');
  assert.equal(bad.body.valid, false);
  assert.doesNotMatch(JSON.stringify(bad.body), /12345/);
});

test('MCP validate_nik and validate_plate', async () => {
  const n = await rpc(s.base, 'tools/call', { name: 'validate_nik', arguments: { nik: '3171010101900001' } });
  assert.equal(n.body.result.structuredContent.region_found, true);
  const p = await rpc(s.base, 'tools/call', { name: 'validate_plate', arguments: { plate: 'B 1234 XYZ' } });
  assert.equal(p.body.result.structuredContent.valid, true);
});
```

If `data/plate-prefixes.json` exists, add to the plate test: `B` resolves to the region name the file gives for `B`, with its `source_instrument`.

Run `npm test`. Expected: FAIL.

- [ ] **Step 2: the parsers**

`server/nik.mjs`:

```js
// NIK: 16 digits, PP KK CC DD MM YY SSSS. Province, kabupaten/kota and kecamatan codes, birth day
// (plus 40 for women), month, two-digit year, then a sequence number. Returns what the digits say,
// never the NIK itself.
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function parseNik(value) {
  const nik = String(value);
  if (!/^\d{16}$/.test(nik)) return { format_valid: false, reason: 'a NIK has exactly 16 digits' };
  const num = (from, len) => Number(nik.slice(from, from + len));
  const raw = num(6, 2);
  const month = num(8, 2);
  const yy = nik.slice(10, 12);
  const sex = raw > 40 ? 'female' : 'male';
  const day = raw > 40 ? raw - 40 : raw;
  if (month < 1 || month > 12) return { format_valid: false, reason: 'digits 9 and 10 are not a month' };
  const last = month === 2 ? (Number(yy) % 4 === 0 ? 29 : 28) : DAYS[month - 1];
  if (day < 1 || day > last) return { format_valid: false, reason: 'digits 7 and 8 are not a day of that month' };
  if (num(12, 4) === 0) return { format_valid: false, reason: 'digits 13 to 16 cannot be 0000' };
  return { format_valid: true, kecamatan_code: `${nik.slice(0, 2)}.${nik.slice(2, 4)}.${nik.slice(4, 6)}`, sex, birth: { day, month, year_2digit: yy } };
}
```

`server/plate.mjs`:

```js
// Indonesian plate format: one or two letters, one to four digits, up to three letters.
export function parsePlate(value) {
  const s = String(value).toUpperCase().replace(/\s+/g, ' ').trim();
  const m = /^([A-Z]{1,2}) ?(\d{1,4}) ?([A-Z]{0,3})$/.exec(s);
  if (!m) return { valid: false, reason: 'a plate is one or two letters, one to four digits, then up to three letters' };
  return { valid: true, plate: [m[1], m[2], m[3]].filter(Boolean).join(' '), prefix: m[1] };
}
```

- [ ] **Step 3: handlers and the plate loader**

`server/handlers/validate.mjs`:

```js
import { requireLoaded } from '../core.mjs';
import { parseNik } from '../nik.mjs';
import { parsePlate } from '../plate.mjs';

// Set from data/nik-source.json when scout task D5 verified the instrument that defines the NIK
// structure; null leaves the field out rather than naming an unchecked source.
const NIK_STRUCTURE_SOURCE = null;

export function nik(db, { nik: value }) {
  requireLoaded(db, 'wilayah');
  const src = db.prepare("SELECT source_instrument, effective_date FROM datasets WHERE dataset = 'wilayah'").get();
  const p = parseNik(value);
  const base = { ...(NIK_STRUCTURE_SOURCE ? { structure_source: NIK_STRUCTURE_SOURCE } : {}), ...src };
  if (!p.format_valid) return { format_valid: false, reason: p.reason, region_found: false, ...base };
  const name = (code) => db.prepare('SELECT name FROM wilayah WHERE code = ?').get(code)?.name;
  const kec = name(p.kecamatan_code);
  const kab = name(p.kecamatan_code.slice(0, 5));
  const prov = name(p.kecamatan_code.slice(0, 2));
  return {
    format_valid: true,
    region_found: Boolean(kec),
    ...(prov ? { province: prov } : {}),
    ...(kab ? { kabupaten_kota: kab } : {}),
    ...(kec ? { kecamatan: kec } : { note: 'The region digits match no current wilayah code. A NIK issued before a regency split can still be genuine.' }),
    sex: p.sex,
    birth: p.birth,
    ...base
  };
}

export function plate(db, { plate: value }) {
  const p = parsePlate(value);
  if (!p.valid) return p;
  const table = db.prepare("SELECT status FROM datasets WHERE dataset = 'plate_prefixes'").get();
  if (!table || table.status === 'not_loaded') return { ...p, note: 'plate_prefixes: not loaded yet, so only the format was checked' };
  const row = db.prepare('SELECT region_name, source_instrument, effective_date FROM plate_prefixes WHERE prefix = ?').get(p.prefix);
  return row ? { ...p, ...row } : { ...p, note: 'the prefix is not in the loaded table' };
}
```

If `data/nik-source.json` exists, set `NIK_STRUCTURE_SOURCE` to `` `${source_instrument}, ${article} (${source_url})` `` from it; say so in the report.

`scripts/load/plate_prefixes.mjs`:

```js
// Loads data/plate-prefixes.json when scout task D5 found a primary source; otherwise not loaded.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/plate-prefixes.json', import.meta.url));

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: 'No primary source found yet; the validator checks the format only.' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!doc[k]) throw new Error(`data/plate-prefixes.json: missing ${k}`);
  const ins = db.prepare('INSERT INTO plate_prefixes (prefix, region_name, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?)');
  for (const r of doc.rows) {
    if (!/^[A-Z]{1,2}$/.test(r.prefix) || !r.region_name) throw new Error(`data/plate-prefixes.json: bad row ${JSON.stringify(r)}`);
    ins.run(r.prefix, r.region_name, doc.source_instrument, doc.effective_date, doc.source_url);
  }
  return { status: 'loaded', row_count: doc.rows.length, source_instrument: doc.source_instrument, effective_date: doc.effective_date, note: `${doc.rows.length} prefixes.` };
}
```

In `server/routes.mjs`: `validate_nik` gets `validate.nik`; `validate_plate` gets `validate.plate` (replacing the Task 1 placeholder).

- [ ] **Step 4: run the suite, then commit**

Run: `npm test`. Expected: PASS, clean output.

```bash
git add server/nik.mjs server/plate.mjs server/handlers/validate.mjs scripts/load/plate_prefixes.mjs server/routes.mjs test/validate.test.mjs
git add data/nik-source.json data/plate-prefixes.json data/changelog.json 2>/dev/null || true
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "NIK and plate validators"
```

### Task 7: Prayer times

**Agent:** implementer (sonnet)

**Files:**
- Create: `server/prayer.mjs`, `server/handlers/prayer.mjs`, `scripts/load/prayer_times.mjs`, `data/prayer-method.json`, `test/prayer.test.mjs`
- Modify: `server/schema.sql` (two columns on `prayer_method`), `server/routes.mjs` (handler of `get_prayer_times`), `data/changelog.json`
- Commit also: `data/prayer-reference.json` and `data/prayer-method-source.json` from scout task D4

**Interfaces:**
- Consumes: `wilayah` coordinates and `utc_offset` (Task 5); from D4, `data/prayer-reference.json` `{ source_instrument, source_url, retrieved, city_code, rows: [{ date, subuh, terbit, dzuhur, ashar, maghrib, isya }] }` and optionally `data/prayer-method-source.json` `{ source_instrument, source_url, fajr_angle, isha_angle, ihtiyat_minutes, quote }`.
- Produces: `prayerTimes(date, lat, lng, utcOffset, elevation, method) -> { fajr, sunrise, dzuhur, ashr, maghrib, isha }` as `HH:MM` strings in the zone's local time.

- [ ] **Step 1: method file and schema**

In `server/schema.sql`, `prayer_method` gains `ihtiyat_minutes INTEGER NOT NULL` and `dhuhr_offset_minutes INTEGER NOT NULL` after `asr_factor`.

`data/prayer-method.json`, starting values (PRODUCT-SPEC.md section 8; replace `source_instrument` with the D4 statement if D4 found a primary one, and keep its angles if they differ):

```json
{
  "method_name": "Refnusa hisab v1",
  "fajr_angle": 20,
  "isha_angle": 18,
  "asr_factor": 1,
  "ihtiyat_minutes": 2,
  "dhuhr_offset_minutes": 0,
  "source_instrument": "Parameters commonly published for Indonesia: Subuh at 20 degrees, Isya at 18 degrees, Ashar at shadow ratio 1, ihtiyat 2 minutes. A labelled estimate, not a sourced Kemenag figure.",
  "effective_date": "2026-09-23",
  "notes": "Solar-position hisab as in open-source libraries such as PrayTimes. Ihtiyat is added to Subuh, Dzuhur, Ashar, Maghrib and Isya and taken from Terbit; times round up to the minute, Terbit rounds down."
}
```

- [ ] **Step 2: write the failing tests**

`test/prayer.test.mjs`:

```js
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
```

The skip on the reference test exists only for the case where D4 found nothing; the controller rules on it (see Execution notes). Run `npm test`. Expected: FAIL.

- [ ] **Step 3: the calculation**

`server/prayer.mjs`:

```js
// Solar-position hisab, the approach of open-source libraries such as PrayTimes: the sun's declination
// and the equation of time for the date, Dzuhur at solar transit, Subuh and Isya at fixed twilight
// angles below the horizon, Ashar at a shadow ratio, Terbit and Maghrib at the horizon (0.833 degrees
// for refraction and the sun's radius, plus a dip for elevation). One refinement pass per time.
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const fix = (a, m) => ((a % m) + m) % m;

function julian(year, month, day) {
  if (month <= 2) { year -= 1; month += 12; }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5;
}

// Declination in degrees and equation of time in hours, at Julian date jd.
function sun(jd) {
  const d = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * d, 360);
  const q = fix(280.459 + 0.98564736 * d, 360);
  const l = fix(q + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g)), 360);
  const e = 23.439 - 0.00000036 * d;
  const ra = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(l)), Math.cos(rad(l)))) / 15, 24);
  return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(l)))), eqt: q / 15 - ra };
}

const hhmm = (hours, roundUp) => {
  const m = fix(roundUp ? Math.ceil(hours * 60 - 1e-9) : Math.floor(hours * 60 + 1e-9), 1440);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export function prayerTimes(date, lat, lng, utcOffset, elevation, method) {
  const [y, mo, d] = date.split('-').map(Number);
  const jd = julian(y, mo, d) - lng / (15 * 24);
  const noon = (t) => fix(12 - sun(jd + t).eqt, 24);
  const atAngle = (angle, t, before) => {
    const { decl } = sun(jd + t);
    const cos = (-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat)));
    const h = deg(Math.acos(Math.min(1, Math.max(-1, cos)))) / 15;
    return noon(t) + (before ? -h : h);
  };
  const asr = (factor, t) => {
    const { decl } = sun(jd + t);
    return atAngle(-deg(Math.atan(1 / (factor + Math.tan(rad(Math.abs(lat - decl)))))), t, false);
  };
  const horizon = 0.833 + 0.0347 * Math.sqrt(Math.max(elevation ?? 0, 0));
  const p = (h) => h / 24;
  const raw = {
    fajr: atAngle(method.fajr_angle, p(5), true),
    sunrise: atAngle(horizon, p(6), true),
    dzuhur: noon(p(12)) + (method.dhuhr_offset_minutes ?? 0) / 60,
    ashr: asr(method.asr_factor, p(13)),
    maghrib: atAngle(horizon, p(18), false),
    isha: atAngle(method.isha_angle, p(18), false)
  };
  const zone = utcOffset - lng / 15;
  const ih = (method.ihtiyat_minutes ?? 0) / 60;
  return Object.fromEntries(Object.entries(raw).map(([k, h]) => [k, k === 'sunrise' ? hhmm(h + zone - ih, false) : hhmm(h + zone + ih, true)]));
}
```

- [ ] **Step 4: loader and handler**

`scripts/load/prayer_times.mjs`:

```js
// Records the calculation method; prayer times themselves are computed per request.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/prayer-method.json', import.meta.url));

export function load(db) {
  const m = JSON.parse(readFileSync(FILE, 'utf8'));
  db.prepare('INSERT INTO prayer_method (id, method_name, fajr_angle, isha_angle, asr_factor, ihtiyat_minutes, dhuhr_offset_minutes, source_instrument, effective_date, notes) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(m.method_name, m.fajr_angle, m.isha_angle, m.asr_factor, m.ihtiyat_minutes, m.dhuhr_offset_minutes, m.source_instrument, m.effective_date, m.notes);
  const cities = db.prepare("SELECT COUNT(*) AS n FROM wilayah WHERE level = 'kabupaten' AND latitude IS NOT NULL").get().n;
  if (!cities) return { status: 'not_loaded', row_count: 0, note: 'needs wilayah coordinates first' };
  return { status: 'loaded', row_count: cities, source_instrument: m.source_instrument, effective_date: m.effective_date, note: `Computed for ${cities} kabupaten/kota by ${m.method_name}; not an official Kemenag feed.` };
}
```

`server/handlers/prayer.mjs`:

```js
import { ApiError, requireLoaded } from '../core.mjs';
import { prayerTimes } from '../prayer.mjs';

const ZONE = { 7: 'WIB', 8: 'WITA', 9: 'WIT' };

export function times(db, { city_code, date }) {
  requireLoaded(db, 'prayer_times');
  if (city_code.length < 5) throw new ApiError(400, 'invalid_parameter', 'city_code must be a kabupaten/kota code of 5 characters, like 31.71, or a code below one');
  const city = db.prepare('SELECT code, name, latitude, longitude, elevation_m, utc_offset FROM wilayah WHERE code = ?').get(city_code.slice(0, 5));
  if (!city) throw new ApiError(404, 'not_found', 'no kabupaten/kota has that code');
  if (city.latitude === null) throw new ApiError(404, 'not_found', 'no coordinates are recorded for that kabupaten/kota');
  const m = db.prepare('SELECT * FROM prayer_method WHERE id = 1').get();
  return {
    city_code: city.code,
    city_name: city.name,
    date,
    timezone: ZONE[city.utc_offset],
    utc_offset: city.utc_offset,
    ...prayerTimes(date, city.latitude, city.longitude, city.utc_offset, city.elevation_m, m),
    method: 'computed, not an official Kemenag feed',
    parameters: { fajr_angle: m.fajr_angle, isha_angle: m.isha_angle, asr_factor: m.asr_factor, ihtiyat_minutes: m.ihtiyat_minutes, dhuhr_offset_minutes: m.dhuhr_offset_minutes },
    source_instrument: m.source_instrument,
    effective_date: m.effective_date
  };
}
```

In `server/routes.mjs`: `get_prayer_times` gets `prayer.times`.

- [ ] **Step 5: calibrate against the reference, only within the documented set**

Run `npm test`. If the reference test fails, try in this order and stop at the first that passes every row: `dhuhr_offset_minutes` 2, then 4 (Kemenag adds time after transit for the sun's disc to clear the meridian); `ihtiyat_minutes` 1, then 3. Record the chosen values and every delta table you tried in the report. If none passes, restore the starting values and return `DONE_WITH_CONCERNS` with the deltas; do not change angles or the formula.

- [ ] **Step 6: commit**

```bash
git add server/prayer.mjs server/handlers/prayer.mjs scripts/load/prayer_times.mjs server/schema.sql server/routes.mjs data/prayer-method.json data/changelog.json test/prayer.test.mjs
git add data/prayer-reference.json data/prayer-method-source.json 2>/dev/null || true
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "Prayer times by a documented hisab method"
```

### Task 8: PTKP and PPh 21 TER tables

**Agent:** implementer (sonnet)

**Files:**
- Create: `scripts/load/tax_ptkp.mjs`, `scripts/load/tax_pph21_ter.mjs`, `server/handlers/tax.mjs`, `test/tax.test.mjs`
- Modify: `server/routes.mjs` (handlers of `get_ptkp`, `get_pph21_ter`), `data/changelog.json`
- Commit also: `data/tax-ptkp.json`, `data/tax-ter.json` from scout task D2

**Interfaces:**
- Consumes: `data/tax-ptkp.json` `{ source_instrument, effective_date, source_url, rows: [{ status_code, amount_idr }] }` and `data/tax-ter.json` `{ source_instrument, effective_date, source_url, rows: [{ ter_category, income_lower_idr, income_upper_idr, rate_percent }] }` (`income_upper_idr` null on each category's top bracket).

- [ ] **Step 1: write the failing tests**

`test/tax.test.mjs` (values the document wins; confirm each against the saved PDF text before running):

```js
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, rpc } from './helpers.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());
const ptkp = async (status) => (await api(s.base, `/v1/tax/ptkp?status=${encodeURIComponent(status)}`)).body;
const ter = async (category, income) => (await api(s.base, `/v1/tax/pph21-ter?category=${category}&income_idr=${income}`)).body;

test('PTKP amounts per PMK 101/PMK.010/2016', async () => {
  assert.equal((await ptkp('TK/0')).amount_idr, 54000000);
  assert.equal((await ptkp('K/0')).amount_idr, 58500000);
  assert.equal((await ptkp('k/3')).amount_idr, 72000000);
  assert.equal((await ptkp('K/I/0')).amount_idr, 112500000);
  assert.match((await ptkp('TK/0')).source_instrument, /101/);
});

test('TER brackets per PP 58/2023: the first two brackets of each category', async () => {
  assert.equal((await ter('A', 5400000)).rate_percent, 0);
  assert.equal((await ter('A', 5400001)).rate_percent, 0.25);
  assert.equal((await ter('B', 6200000)).rate_percent, 0);
  assert.equal((await ter('B', 6200001)).rate_percent, 0.25);
  assert.equal((await ter('C', 6600000)).rate_percent, 0);
  assert.equal((await ter('C', 6600001)).rate_percent, 0.25);
  const top = await ter('A', 5000000000);
  assert.equal(top.bracket.upper_idr, null);
  assert.match(top.source_instrument, /58/);
});

test('bad status and category are 400; MCP mirrors REST', async () => {
  assert.equal((await api(s.base, '/v1/tax/ptkp?status=X/9')).status, 400);
  assert.equal((await api(s.base, '/v1/tax/pph21-ter?category=D&income_idr=1')).status, 400);
  const r = await rpc(s.base, 'tools/call', { name: 'get_pph21_ter', arguments: { category: 'b', income_idr: 6200001 } });
  assert.equal(r.body.result.structuredContent.rate_percent, 0.25);
});
```

Run `npm test`. Expected: FAIL.

- [ ] **Step 2: loaders, which check the tables hold together**

`scripts/load/tax_ptkp.mjs`:

```js
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/tax-ptkp.json', import.meta.url));

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: 'not loaded yet' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!doc[k]) throw new Error(`data/tax-ptkp.json: missing ${k}`);
  const ins = db.prepare('INSERT INTO tax_ptkp (status_code, amount_idr, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?)');
  for (const r of doc.rows) {
    if (!/^(TK|K|K\/I)\/[0-3]$/.test(r.status_code) || !Number.isInteger(r.amount_idr) || r.amount_idr <= 0) throw new Error(`data/tax-ptkp.json: bad row ${JSON.stringify(r)}`);
    ins.run(r.status_code, r.amount_idr, doc.source_instrument, doc.effective_date, doc.source_url);
  }
  return { status: 'loaded', row_count: doc.rows.length, source_instrument: doc.source_instrument, effective_date: doc.effective_date, note: `${doc.rows.length} statuses, annual amounts.` };
}
```

`scripts/load/tax_pph21_ter.mjs`:

```js
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/tax-ter.json', import.meta.url));

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: 'not loaded yet' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!doc[k]) throw new Error(`data/tax-ter.json: missing ${k}`);
  for (const cat of ['A', 'B', 'C']) {
    const rows = doc.rows.filter((r) => r.ter_category === cat).sort((a, b) => a.income_lower_idr - b.income_lower_idr);
    if (!rows.length || rows[0].income_lower_idr !== 0) throw new Error(`TER ${cat}: must start at 0`);
    rows.forEach((r, i) => {
      const last = i === rows.length - 1;
      if (last !== (r.income_upper_idr === null)) throw new Error(`TER ${cat}: only the top bracket is open-ended`);
      if (i && r.income_lower_idr !== rows[i - 1].income_upper_idr + 1) throw new Error(`TER ${cat}: gap or overlap at ${r.income_lower_idr}`);
      if (i && r.rate_percent < rows[i - 1].rate_percent) throw new Error(`TER ${cat}: rate falls at ${r.income_lower_idr}`);
    });
  }
  const ins = db.prepare('INSERT INTO tax_pph21_ter (ter_category, income_lower_idr, income_upper_idr, rate_percent, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const r of doc.rows) ins.run(r.ter_category, r.income_lower_idr, r.income_upper_idr, r.rate_percent, doc.source_instrument, doc.effective_date, doc.source_url);
  return { status: 'loaded', row_count: doc.rows.length, source_instrument: doc.source_instrument, effective_date: doc.effective_date, note: `${doc.rows.length} monthly brackets in categories A, B and C.` };
}
```

- [ ] **Step 3: handlers**

`server/handlers/tax.mjs`:

```js
import { ApiError, requireLoaded } from '../core.mjs';

export function ptkp(db, { status }) {
  requireLoaded(db, 'tax_ptkp');
  const r = db.prepare('SELECT status_code, amount_idr, source_instrument, effective_date, source_url FROM tax_ptkp WHERE status_code = ? ORDER BY effective_date DESC LIMIT 1').get(status);
  if (!r) throw new ApiError(404, 'not_found', 'no PTKP amount is recorded for that status');
  return { status: r.status_code, amount_idr: r.amount_idr, period: 'annual', source_instrument: r.source_instrument, effective_date: r.effective_date, source_url: r.source_url };
}

export function ter(db, { category, income_idr }) {
  requireLoaded(db, 'tax_pph21_ter');
  const r = db.prepare('SELECT income_lower_idr, income_upper_idr, rate_percent, source_instrument, effective_date, source_url FROM tax_pph21_ter WHERE ter_category = ? AND income_lower_idr <= ? AND (income_upper_idr IS NULL OR income_upper_idr >= ?)').get(category, income_idr, income_idr);
  if (!r) throw new ApiError(404, 'not_found', 'no bracket covers that income');
  return {
    category, income_idr, rate_percent: r.rate_percent,
    bracket: { lower_idr: r.income_lower_idr, upper_idr: r.income_upper_idr },
    source_instrument: r.source_instrument, effective_date: r.effective_date, source_url: r.source_url
  };
}
```

In `server/routes.mjs`: `get_ptkp` gets `tax.ptkp`, `get_pph21_ter` gets `tax.ter`. Append two changelog entries. If D2's instruments differ from the ones named in `site/index.html` section 04, correct that sentence in the same commit.

- [ ] **Step 4: run the suite, then commit**

```bash
git add scripts/load/tax_ptkp.mjs scripts/load/tax_pph21_ter.mjs server/handlers/tax.mjs server/routes.mjs test/tax.test.mjs data/tax-ptkp.json data/tax-ter.json data/changelog.json
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "PTKP and PPh 21 TER tables"
```

### Task 9: UMP 2026 and the starter UMK set

**Agent:** implementer (sonnet)

**Files:**
- Create: `scripts/load/wages_ump.mjs`, `scripts/load/wages_umk.mjs`, `server/handlers/wages.mjs`, `test/wages.test.mjs`
- Modify: `server/routes.mjs` (handlers of `get_ump`, `get_umk`), `data/changelog.json`; `test/server.test.mjs` and `test/mcp.test.mjs` only as step 4 says
- Commit also: `data/ump-2026.json` (scout D3) and `data/umk-2026.json` (scout D6) if present

**Interfaces:**
- Consumes: `data/ump-2026.json` `{ year, retrieved, rows: [{ province_code, province_name, amount_idr, source_instrument, effective_date, source_url }] }`; `data/umk-2026.json` `{ year, retrieved, scope, rows: [{ regency_code, regency_name, province_code, amount_idr, source_instrument, effective_date, source_url }] }`; `data/wilayah.tsv` for code checks.

- [ ] **Step 1: write the failing tests**

`test/wages.test.mjs`:

```js
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { startServer, api, rpc, ROOT } from './helpers.mjs';

const ump = JSON.parse(readFileSync(`${ROOT}data/ump-2026.json`, 'utf8'));
const UMK = `${ROOT}data/umk-2026.json`;
let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('every UMP row the file holds comes back with its own decree', async () => {
  const r = await api(s.base, '/v1/wages/ump?year=2026');
  assert.equal(r.status, 200);
  assert.equal(r.body.ump.length, ump.rows.length);
  for (const row of ump.rows) {
    const got = r.body.ump.find((x) => x.province_code === row.province_code);
    assert.equal(got.amount_idr, row.amount_idr, row.province_code);
    assert.equal(got.source_instrument, row.source_instrument, row.province_code);
  }
});

test('one province; a year with no figures names the loaded years', async () => {
  const code = ump.rows[0].province_code;
  const one = await api(s.base, `/v1/wages/ump?year=2026&province_code=${code}`);
  assert.equal(one.body.ump.length, 1);
  const none = await api(s.base, '/v1/wages/ump?year=2019');
  assert.equal(none.status, 404);
  assert.match(none.body.message, /2026/);
});

test('coverage says loaded for 38 provinces, partial otherwise', async () => {
  const d = (await api(s.base, '/v1/datasets')).body.datasets.find((x) => x.dataset === 'wages_ump');
  assert.equal(d.status, ump.rows.length === 38 ? 'loaded' : 'partial');
});

test('UMK: a regency outside the starter set is a 404 that names the scope', { skip: !existsSync(UMK) && 'scout task D6 found no UMK decrees' }, async () => {
  const set = JSON.parse(readFileSync(UMK, 'utf8'));
  const inside = await api(s.base, `/v1/wages/umk?year=2026&regency_code=${set.rows[0].regency_code}`);
  assert.equal(inside.body.umk[0].amount_idr, set.rows[0].amount_idr);
  const outside = await api(s.base, '/v1/wages/umk?year=2026&regency_code=94.01');
  assert.equal(outside.status, 404);
  assert.match(outside.body.message, /starter set/);
});

test('MCP get_ump', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_ump', arguments: { year: 2026, province_code: ump.rows[0].province_code } });
  assert.equal(r.body.result.structuredContent.ump[0].amount_idr, ump.rows[0].amount_idr);
});
```

Run `npm test`. Expected: FAIL.

- [ ] **Step 2: loaders**

`scripts/load/wages_ump.mjs`:

```js
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const FIELDS = ['province_code', 'province_name', 'amount_idr', 'source_instrument', 'effective_date', 'source_url'];

export function load(db) {
  if (!existsSync(`${DATA}ump-2026.json`)) return { status: 'not_loaded', row_count: 0, note: 'not loaded yet' };
  const doc = JSON.parse(readFileSync(`${DATA}ump-2026.json`, 'utf8'));
  const provinces = new Map(readFileSync(`${DATA}wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).filter(([c]) => /^\d{2}$/.test(c)));
  const ins = db.prepare('INSERT INTO wages_ump (province_code, province_name, year, amount_idr, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const r of doc.rows) {
    for (const k of FIELDS) if (r[k] === undefined || r[k] === '') throw new Error(`data/ump-2026.json: ${r.province_code} lacks ${k}`);
    if (!provinces.has(r.province_code)) throw new Error(`data/ump-2026.json: unknown province ${r.province_code}`);
    // Amounts keep the sen when the decree states them (for example 2827250.9 for Rp2.827.250,90).
    if (!/^\d+(\.\d{1,2})?$/.test(String(r.amount_idr)) || r.amount_idr < 1000000 || r.amount_idr > 20000000) throw new Error(`data/ump-2026.json: implausible amount for ${r.province_code}`);
    ins.run(r.province_code, r.province_name, doc.year, r.amount_idr, r.source_instrument, r.effective_date, r.source_url);
  }
  const missing = [...provinces.keys()].filter((c) => !doc.rows.some((r) => r.province_code === c));
  return {
    status: missing.length ? 'partial' : 'loaded', row_count: doc.rows.length,
    source_instrument: 'Keputusan Gubernur per province; each row names its own', effective_date: `${doc.year}-01-01`,
    note: missing.length ? `${doc.rows.length} of 38 provinces for ${doc.year}; not yet sourced: ${missing.join(', ')}.` : `All 38 provinces for ${doc.year}.`
  };
}
```

`scripts/load/wages_umk.mjs`: the same pattern (amounts may keep two decimals of sen) for `data/umk-2026.json` into `wages_umk`, checking each `regency_code` exists in `data/wilayah.tsv` with 5 characters and `province_code` equals its first two digits; status `partial` always (a starter set by design), note `Starter set: <names>. ${doc.scope}`.

- [ ] **Step 3: handlers**

`server/handlers/wages.mjs`:

```js
import { ApiError, requireLoaded } from '../core.mjs';

const years = (db, table) => db.prepare(`SELECT DISTINCT year FROM ${table} ORDER BY year`).all().map((r) => r.year).join(', ');

export function ump(db, { year, province_code }) {
  const ds = requireLoaded(db, 'wages_ump');
  const rows = province_code
    ? db.prepare('SELECT province_code, province_name, amount_idr, source_instrument, effective_date, source_url FROM wages_ump WHERE year = ? AND province_code = ?').all(year, province_code)
    : db.prepare('SELECT province_code, province_name, amount_idr, source_instrument, effective_date, source_url FROM wages_ump WHERE year = ? ORDER BY province_code').all(year);
  if (rows.length) return { year, ump: rows };
  if (!db.prepare('SELECT 1 FROM wages_ump WHERE year = ? LIMIT 1').get(year)) throw new ApiError(404, 'not_found', `no UMP figures are loaded for that year; loaded years: ${years(db, 'wages_ump')}`);
  throw new ApiError(404, 'dataset_not_loaded', `wages_ump: that province is not sourced yet. ${ds.note}`);
}

export function umk(db, { year, regency_code }) {
  const ds = requireLoaded(db, 'wages_umk');
  const rows = db.prepare('SELECT regency_code, regency_name, province_code, amount_idr, source_instrument, effective_date, source_url FROM wages_umk WHERE year = ? AND regency_code = ?').all(year, regency_code);
  if (rows.length) return { year, umk: rows };
  throw new ApiError(404, 'not_found', `that kabupaten/kota is outside the UMK starter set. ${ds.note}`);
}
```

In `server/routes.mjs`: `get_ump` gets `wages.ump`, `get_umk` gets `wages.umk`. Append the changelog entries.

- [ ] **Step 4: keep the Task 1 "not loaded" tests honest**

If `wages_umk` is now loaded, the Task 1 tests that used `get_umk` and `/v1/wages/umk?...regency_code=32.73` as the example of an unloaded dataset no longer test that. Point them at a dataset still `not_loaded` in `/v1/datasets` (for example `plate_prefixes` has no route of its own, so use whichever route's dataset is still not loaded); if every dataset is loaded, delete those two tests and say so in the report.

- [ ] **Step 5: run the suite, then commit**

```bash
git add scripts/load/wages_ump.mjs scripts/load/wages_umk.mjs server/handlers/wages.mjs server/routes.mjs test/wages.test.mjs test/server.test.mjs test/mcp.test.mjs data/changelog.json data/ump-2026.json
git add data/umk-2026.json 2>/dev/null || true
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "UMP 2026 and the starter UMK set"
```

### Task 10: Redeploy with every dataset and check it live

**Agent:** implementer (sonnet)

**Files:** none new; `WORKBOOK.md` sections 3, 4 and 6 (hosting on the VPS, live URL, deploy and test commands).

- [ ] **Step 1:** `npm test` green; paste the summary line.
- [ ] **Step 2:** `bash deploy/vps/deploy.sh deploy refnusa.43-156-92-70.sslip.io`; paste the final verification lines.
- [ ] **Step 3:** live contract check from this machine, pasting each status and a short excerpt: `/health`, `/v1/datasets`, `/v1/holidays?year=2026`, `/v1/wilayah/31.71`, `/v1/postal-codes/31.71.01.1001`, `/v1/prayer-times?city_code=31.71&date=2026-09-24`, `/v1/tax/ptkp?status=TK/0`, `/v1/wages/ump?year=2026&province_code=31`, `POST /v1/validate/nik` with `3171010101900001`, `POST /mcp` `tools/list`, `/openapi.json`, `/changelog.json`, and TiadaKesan's `/` and `/api/health`.
- [ ] **Step 4:** update `WORKBOOK.md`: section 3 live URL `https://refnusa.43-156-92-70.sslip.io` (temporary, noindex, brand provisional), deploy command, SSH key; section 4 `npm test` and the deploy command; section 6 a dated state line. Commit:

```bash
git add WORKBOOK.md
git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "Workbook: live on the shared VPS"
```

---

## Data tasks for scouts

Scouts run beside the implementer, at most one at a time, and never commit. Each saves its source
documents under `D:\!! Claude\MONEY MAKING\06 - Refnusa\_local_state\sources\<topic>\`, writes the
named files under `data/`, and reports in at most ten lines with URLs and dates. A figure without a
primary source is left out and named as missing, never estimated.

- **D1, holidays** (for Task 2): `data/holidays-2026.json`, and `data/holidays-2027.json` if the 2027 SKB is signed. Dispatched first.
- **D2, tax** (for Task 8): PMK 101/PMK.010/2016 (PTKP amounts for TK/0 to TK/3, K/0 to K/3, K/I/0 to K/I/3) into `data/tax-ptkp.json`; the Lampiran of PP 58 Tahun 2023 (monthly TER categories A, B and C, every bracket) into `data/tax-ter.json`, integers in rupiah, `income_lower_idr` of each bracket one rupiah above the previous upper bound, as the Lampiran's "lebih dari ... sampai dengan ..." wording implies. Confirm the effective dates (PP 58/2023: 2024-01-01). If the rates are published only in PMK 168/2023's annex, say so and cite that.
- **D4, prayer reference** (for Task 7): an official Kemenag schedule for Jakarta (preferred: Kemenag's Jadwal Imsakiyah Ramadan 1447 H for DKI Jakarta, February and March 2026, or a Kemenag monthly schedule), transcribed for at least five dates spread over the document into `data/prayer-reference.json`; plus, if a Kemenag or Bimas Islam document states the angles or the ihtiyat it uses, `data/prayer-method-source.json` with a short quote and the URL.
- **D3, UMP 2026** (for Task 9): all 38 provinces into `data/ump-2026.json`. Per row: the governor's decree (Keputusan Gubernur) number and the amount as printed, the effective date, the URL. Accept the provincial JDIH or government site, or an official Kemnaker or Setkab publication that lists the figure with the decree number; never a news article as the source. Split across two runs if needed (provinces 11 to 36, then 51 to 96), the second run appending to the same file.
- **D5, validators** (for Task 6): the instrument and article that define the 16-digit NIK structure, into `data/nik-source.json`; a primary list of plate region prefixes (candidate: the annex of Perpol 7 Tahun 2021, or a Korlantas publication) into `data/plate-prefixes.json`. If no primary plate list exists, write no file and say so.
- **D6, UMK starter set** (for Task 9): 2026 UMK for Kabupaten Karawang (32.15), Kota Bekasi (32.75), Kabupaten Bekasi (32.16), Kota Depok (32.76), Kabupaten Bogor (32.01), Kota Bandung (32.73), Kota Surabaya (35.78), Kota Semarang (33.74), Kota Medan (12.71) and Kota Makassar (73.71), into `data/umk-2026.json` with `scope` "Ten large industrial regencies and cities; the full national UMK set is out of scope for version 1."

---

## Execution notes for the controller

- Controller: the main session. At most two agents at once (operator, 2026-09-23): slot A runs the implementer and then the task reviewer of each task in order; slot B runs one scout at a time in the order D1, D2, D4, D3, D5, D6, each finishing before the task that consumes its files starts.
- Task reviews use `task-reviewer` on sonnet, except Task 4 (deploy on the shared server) on opus. The page in Task 3 also gets the `reviewer` agent on the renders when slot B is free.
- After Task 4 the site is live; later tasks redeploy only in Task 10, unless a finished dataset task leaves slot A idle while scouts still run, in which case the controller may redeploy early with the same command.
- Task 7's reference test may skip only if D4 found no Kemenag schedule; the controller then records a ruling and the report says the prayer times are unverified against Kemenag.
- Final review: `final-reviewer` on opus over the whole branch from `d8e78ea`, then one fix wave and one scoped re-review. Then Task 10, then the controller writes `REPORT.md`, adds the dated `PLAN.md` status line and next actions, pushes, and deletes this plan's SDD workspace.

---

### Task 11: Rework the docs page into a reference manual (operator, 2026-09-24)

**Agent:** implementer (sonnet); review by the controller on renders in light and dark at 375, 1024 and 1440

The operator judged the gazette page as looking AI-built and named three references: UI/UX Pro Max,
21st.dev and Material Design 3 components. The binding design is the decision block at the top of
`design-system/refnusa/MASTER.md` (2026-09-24 rework); read it in full before writing any markup.

**Files:**
- Rewrite: `site/index.html` (template with markers), `site/site.css`, `site/404.html`
- Create: `site/app.js` (progressive enhancement only)
- Rewrite: `scripts/build-site.mjs` (keeps its exported `buildSite(origin, outDir, dbPath)` signature)
- Remove: `site/fonts/newsreader-latin-wght-normal.woff2` and `site/fonts/LICENSE-newsreader.txt`
- Modify: `test/site.test.mjs`, `deploy/vps/nginx/refnusa-https.conf` (CSP gains `script-src 'self'`), and the deploy selftest only if it asserts the CSP text

**Interfaces:**
- Consumes: `ROUTES`, `runTool` (`server/routes.mjs`), `ApiError` (`server/core.mjs`), `build/refnusa.db`.
- Produces: `buildSite(origin, outDir, dbPath)` writing `index.html`, `404.html`, `site.css`, `app.js` and `fonts/` into `outDir`; Task 10's deploy uploads that folder unchanged.

**Page structure** (in this order; ids are the anchors the navigation uses):
1. `#overview`: h1 "Indonesian reference data API"; one paragraph: "Public holidays, minimum wages, region and postal codes, income tax tables, prayer times, and NIK and plate checks for Indonesia, over REST and MCP. Every record names the regulation it comes from and the date that regulation took effect."; a "Base URL" code panel holding the origin; a quick-start example: `GET /v1/holidays/2026-08-17` with its real response.
2. `#datasets`: h2 "Datasets"; one row per dataset from the database: the English label, the code name in mono, the source instrument (clamped to two lines with the full text in a `title` attribute and a `<details>` "Full source"), coverage as a linear progress meter with a text label, the status in plain text. Coverage: UMP is `row_count` of 38 provinces; every other loaded dataset is complete; not loaded is empty.
3. `#rest`: h2 "REST reference"; a short paragraph (JSON, no key, 60 requests a minute, errors in `#errors`); then one `<section id="route-<slug>">` per REST route in `ROUTES` order: h3 with the method (mono, `--primary`) and the path (mono); the description; a parameter table (Name, Type, Required, Description; from the route's `params`); then the example column: request tabs (cURL, JavaScript, Python) and a response panel with the HTTP status line.
4. `#mcp`: h2 "MCP server"; the endpoint URL; connection tabs (Claude Code: `claude mcp add --transport http refnusa ORIGIN/mcp`; Claude.ai: the steps "Settings, Connectors, Add custom connector, paste ORIGIN/mcp" as a short ordered list; JSON config: the `mcpServers` object); one example exchange: a `tools/call` request for `get_ump` with `{ "year": 2026, "province_code": "31" }` and its real result; then the tools list (Material 3 two-line list: name, arguments, description) from `ROUTES`.
5. `#sources`: h2 "Sources and changelog"; the sources paragraph from the current page (keep its wording, drop "working name"); the ten newest changelog entries from the database as a list (date, dataset, summary).
6. `#errors`: h2 "Limits and errors"; the rate limit sentence; a table of error codes (`invalid_parameter` 400, `bad_json` 400, `not_found` 404, `dataset_not_loaded` 404, `body_too_large` 413, `rate_limited` 429, `server_error` 500) with one line each.
7. Footer: "Refnusa. Built and run with AI assistance. Data from Indonesian government instruments and the open datasets named in Sources." and links to `/openapi.json`, `/changelog.json`, `/v1/datasets`.

**Real examples, generated at build time.** `build-site.mjs` opens the database read-only and runs each example through `runTool`; an `ApiError` becomes its JSON error body with its status. Example arguments per route: `/v1/datasets` none; `/v1/holidays` `year=2026`; `/v1/holidays/:date` `2026-08-17`; `/v1/wages/ump` `year=2026&province_code=31`; `/v1/wages/umk` `year=2026&regency_code=32.73` (shows whatever the data says, a 404 while UMK is not loaded); `/v1/wilayah` `parent_code=31`; `/v1/wilayah/:code` `31.71.01.1002`; `/v1/postal-codes/reverse` `code=10150`; `/v1/postal-codes/:wilayah_code` `31.71.01.1001`; `/v1/tax/pph21-ter` `category=A&income_idr=10000000`; `/v1/tax/ptkp` `status=K/1`; `/v1/prayer-times` `city_code=31.71&date=2026-10-01`; `POST /v1/validate/nik` body `{"nik":"3171010101900001"}`, captioned "made-up example number"; `/v1/validate/plate` `plate=B 1234 XYZ`. Arrays longer than three items show the first three, then a muted comment line `// 22 more` inside the panel. JSON highlighting: escape HTML first, then wrap keys, strings, numbers and punctuation in spans; no library.

**`site/app.js`** (no dependencies, runs after `DOMContentLoaded`): turns each `.tabs` block into an ARIA tablist (buttons with `role="tab"`, `aria-selected`, `aria-controls`; panels with `role="tabpanel"`; Left and Right arrows, Home and End); adds a "Copy" button to each code panel header that copies the panel's text with `navigator.clipboard.writeText` and shows the snackbar "Copied" for 2 seconds in a `role="status"` element; marks the navigation row of the section in view with `aria-current="true"` using `IntersectionObserver`. Without JavaScript all tab panels show, each under a visible label, and no copy buttons render.

- [ ] **Step 1: tests first.** Rewrite `test/site.test.mjs` to keep the marker, copy-rule, anchor, no-sideways-scroll and one-h1 checks, and add: no element with class `num` and no h2 that starts with two digits; the loaded font families are "IBM Plex Sans" and "IBM Plex Mono" and not "Newsreader"; one `section[id^="route-"]` per REST route, each with a response panel containing `source_instrument` or `"error"`; with JavaScript disabled every `[role="tabpanel"], .tab-panel` is visible; with JavaScript on, clicking the second tab of the first tab set hides the first panel and shows the second; the measured contrast of body text, secondary text and links against their backgrounds is at least 4.5 in light and in dark (`page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])`); renders saved to `build/renders/` as `index-375.png`, `index-1024.png`, `index-1440.png` and `index-1440-dark.png`. Run it and watch it fail.
- [ ] **Step 2: build script, template, stylesheet, script** as above. Query UI/UX Pro Max once more before the CSS: `python .claude/skills/ui-ux-pro-max/scripts/search.py "documentation navigation drawer tabs" --domain ux -n 3`.
- [ ] **Step 3: CSP.** In `deploy/vps/nginx/refnusa-https.conf` change the policy to `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. Run the selftest.
- [ ] **Step 4: look.** `npm test` green; open every render and fix what looks cramped, misaligned or generic before reporting; describe the renders in the report.
- [ ] **Step 5: commit** with explicit paths; never deploy (the controller deploys from a clean export).

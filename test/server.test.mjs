import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { startServer, api, ip, ROOT, notLoadedDb } from './helpers.mjs';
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

test('HEAD on a GET route answers like GET, same status and headers, no body', async () => {
  const get = await api(s.base, '/v1/holidays?year=2026');
  const head = await api(s.base, '/v1/holidays?year=2026', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.status, get.status);
  assert.equal(head.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(head.headers.get('content-type'), get.headers.get('content-type'));
  assert.equal(head.body, '');
});

test('HEAD /health, /openapi.json, /changelog.json and /v1/datasets all answer 200', async () => {
  for (const path of ['/health', '/openapi.json', '/changelog.json', '/v1/datasets']) {
    const r = await api(s.base, path, { method: 'HEAD' });
    assert.equal(r.status, 200, path);
    assert.equal(r.body, '', path);
  }
});

test('HEAD on an unknown path answers 404, like GET', async () => {
  const r = await api(s.base, '/nope', { method: 'HEAD' });
  assert.equal(r.status, 404);
  assert.equal(r.body, '');
});

test('HEAD with a malformed query answers the same 400 status a GET would', async () => {
  const get = await api(s.base, '/v1/holidays?year=2026abc');
  const head = await api(s.base, '/v1/holidays?year=2026abc', { method: 'HEAD' });
  assert.equal(get.status, 400);
  assert.equal(head.status, 400);
});

test('HEAD on a POST-only route is not treated as its GET sibling: still 404', async () => {
  const r = await api(s.base, '/v1/validate/nik', { method: 'HEAD' });
  assert.equal(r.status, 404);
});

test('the rate limit counts HEAD requests the same as GET', async () => {
  const addr = ip();
  for (let i = 0; i < 30; i++) assert.equal((await api(s.base, '/v1/datasets', { ip: addr })).status, 200, `GET ${i + 1}`);
  for (let i = 0; i < 30; i++) assert.equal((await api(s.base, '/v1/datasets', { ip: addr, method: 'HEAD' })).status, 200, `HEAD ${i + 1}`);
  const r = await api(s.base, '/v1/datasets', { ip: addr });
  assert.equal(r.status, 429);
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

test('a path with malformed percent-encoding answers 400 invalid_parameter, not a 500', async () => {
  const r = await api(s.base, '/v1/wilayah/%zz');
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'invalid_parameter');
});

test('a doubled leading slash with an encoded slash (C1 repro) does not crash the server; /health still answers', async () => {
  const s2 = await startServer();
  const res = await new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port: Number(new URL(s2.base).port), path: '//v1%2F', method: 'GET' }, resolve);
    req.on('error', reject);
    req.end();
  });
  const chunks = [];
  for await (const chunk of res) chunks.push(chunk);
  assert.ok([400, 404].includes(res.statusCode), `status was ${res.statusCode}`);
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  assert.ok(body.error);
  assert.equal((await api(s2.base, '/health')).status, 200);
  await s2.stop();
});

test('a route whose dataset is not loaded answers 404 dataset_not_loaded, with a clean message and no Indonesian description leaking in', async () => {
  const s2 = await startServer({ DB_PATH: notLoadedDb() });
  const r = await api(s2.base, '/v1/wages/umk?year=2026&regency_code=32.73');
  assert.equal(r.status, 404);
  assert.equal(r.body.error, 'dataset_not_loaded');
  assert.equal(r.body.message, 'wages_umk: not loaded yet.');
  await s2.stop();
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

test('/openapi.json carries every route\'s params from ROUTES, with the same names, required flags and types', async () => {
  const r = await api(s.base, '/openapi.json');
  assert.equal(r.body.servers[0].url, s.base);
  for (const route of ROUTES.filter((x) => x.method)) {
    const opPath = route.path.replace(/:(\w+)/g, '{$1}');
    const op = r.body.paths[opPath][route.method.toLowerCase()];
    const pathNames = new Set([...route.path.matchAll(/:(\w+)/g)].map((m) => m[1]));
    const byName = new Map((op.parameters ?? []).map((p) => [p.name, p]));
    const bodySchema = op.requestBody?.content?.['application/json']?.schema;
    const bodyProps = bodySchema?.properties ?? {};
    const bodyRequired = new Set(bodySchema?.required ?? []);
    for (const [name, p] of Object.entries(route.params)) {
      const label = `${route.method} ${route.path} ${name}`;
      const wantType = p.type === 'integer' ? 'integer' : 'string';
      const schema = pathNames.has(name) || route.method !== 'POST'
        ? (() => {
            const found = byName.get(name);
            assert.ok(found, `${label}: missing from parameters`);
            assert.equal(found.in, pathNames.has(name) ? 'path' : 'query', label);
            assert.equal(found.required, pathNames.has(name) || Boolean(p.required), label);
            return found.schema;
          })()
        : (() => {
            assert.ok(name in bodyProps, `${label}: missing from requestBody`);
            assert.equal(bodyRequired.has(name), Boolean(p.required), label);
            return bodyProps[name];
          })();
      assert.equal(schema.type, wantType, label);
      if (p.enum) assert.deepEqual(schema.enum, p.enum, label);
      if (p.pattern) assert.equal(schema.pattern, p.pattern.source, label);
      if (p.type === 'integer' && p.min !== undefined) assert.equal(schema.minimum, p.min, label);
      if (p.type === 'integer' && p.max !== undefined) assert.equal(schema.maximum, p.max, label);
    }
  }
});

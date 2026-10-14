// node server/server.mjs
// REST and MCP from one route table over a read-only SQLite file. Logs carry the path only.
import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { openDb } from './db.mjs';
import { ROUTES, runTool } from './routes.mjs';
import { ApiError } from './core.mjs';
import { send, json } from './http.mjs';
import { handleMcp, propertySchema } from './mcp.mjs';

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
  const wanted = method === 'HEAD' ? 'GET' : method;
  for (const c of compiled) {
    const m = c.re.exec(pathname);
    if (m && c.route.method === wanted) {
      let pathParams;
      try { pathParams = Object.fromEntries(c.names.map((n, i) => [n, decodeURIComponent(m[i + 1])])); } catch { throw new ApiError(400, 'invalid_parameter', 'the path contains a malformed percent-encoding'); }
      return { route: c.route, pathParams };
    }
  }
  return null;
}

const openapi = JSON.parse(readFileSync(new URL('./openapi.json', import.meta.url), 'utf8'));
openapi.info.version = PKG.version;
// Parameters and request bodies are built from ROUTES once at startup, the same source (and the
// same propertySchema helper) the MCP tool schemas come from, so the two can never drift apart.
for (const route of ROUTES.filter((r) => r.method)) {
  const op = openapi.paths[route.path.replace(/:(\w+)/g, '{$1}')][route.method.toLowerCase()];
  const pathNames = new Set([...route.path.matchAll(/:(\w+)/g)].map((m) => m[1]));
  const entries = Object.entries(route.params);
  const params = entries.filter(([name]) => pathNames.has(name) || route.method !== 'POST');
  if (params.length) {
    op.parameters = params.map(([name, p]) => ({
      name, in: pathNames.has(name) ? 'path' : 'query', required: pathNames.has(name) || Boolean(p.required), schema: propertySchema(p)
    }));
  }
  const body = entries.filter(([name]) => !pathNames.has(name) && route.method === 'POST');
  if (body.length) {
    op.requestBody = { required: true, content: { 'application/json': { schema: {
      type: 'object',
      required: body.filter(([, p]) => p.required).map(([name]) => name),
      properties: Object.fromEntries(body.map(([name, p]) => [name, propertySchema(p)]))
    } } } };
  }
}
let publicOrigin = process.env.PUBLIC_ORIGIN ? process.env.PUBLIC_ORIGIN.replace(/\/+$/, '') : null;

function instructions() {
  const rows = db.prepare('SELECT dataset, status FROM datasets').all();
  const by = (s) => rows.filter((r) => r.status === s).map((r) => r.dataset).join(', ') || 'none';
  return `${BRAND}: Indonesian reference data. Loaded: ${by('loaded')}. Partial: ${by('partial')}. Not loaded yet: ${by('not_loaded')}. ` +
    'Every record carries source_instrument and effective_date. Prayer times are computed by a documented hisab method, not an official Kemenag feed. ' +
    'Pass a NIK only as the validate_nik argument; it is never logged.';
}

async function handle(req, res) {
  let url;
  try { url = new URL(`http://localhost${req.url}`); } catch { throw new ApiError(400, 'invalid_parameter', 'the request path is not a valid URL path'); }
  const { pathname } = url;
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (pathname === '/health') return json(res, 200, { status: 'ok', version: PKG.version });
  const retry = retryAfter(clientIp(req));
  if (retry) return json(res, 429, { error: 'rate_limited', message: `the free tier allows ${RATE_LIMIT} requests a minute per client; retry after ${retry} seconds` }, { 'retry-after': String(retry), ...NO_STORE });
  if (pathname === '/openapi.json') return json(res, 200, { ...openapi, servers: [{ url: publicOrigin }] }, CACHE);
  if (pathname === '/changelog.json') return json(res, 200, { entries: db.prepare('SELECT dataset, source_instrument, effective_date, summary, summary_id, recorded_at FROM changelog ORDER BY recorded_at DESC, id DESC').all() }, CACHE);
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
  const pathname = req.url.split('?', 1)[0];
  let status;
  try {
    status = await handle(req, res);
  } catch (err) {
    if (err instanceof ApiError) status = json(res, err.status, { error: err.code, message: err.message });
    else { console.error(`error ${req.method} ${pathname} ${err && err.message}`); status = res.headersSent ? res.statusCode : json(res, 500, { error: 'server_error', message: 'unexpected error' }); }
  }
  console.log(`${new Date().toISOString()} ${req.method} ${pathname} ${status} ${Date.now() - started}ms${req.logTag ?? ''}`);
});

server.listen(PORT, BIND, () => {
  const { address, port } = server.address();
  if (!publicOrigin) publicOrigin = `http://${address}:${port}`;
  console.log(`listening on ${address}:${port}`);
});

function shutdown() { server.close(() => db.close()); server.closeIdleConnections(); }
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

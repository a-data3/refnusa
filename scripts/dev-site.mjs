// Local preview on one origin, like nginx in production: node scripts/dev-site.mjs [port]
// Serves site/ as is and proxies /v1, /mcp, /openapi.json and friends to the API it starts on port+1.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = join(ROOT, 'site');
const port = Number(process.argv[2] || 8780), api = port + 1;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml' };
const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(api), BIND: '127.0.0.1', RATE_LIMIT_PER_MINUTE: '1000' }, stdio: 'ignore' });
process.on('exit', () => child.kill());
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (/^\/(v1\/|mcp$|health$|openapi\.json$|changelog\.json$)/.test(path)) {
    const up = http.request({ host: '127.0.0.1', port: api, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => { res.writeHead(502); res.end(); });
    return req.pipe(up);
  }
  // Built pages (npm run site) are served from build/site when site/ does not have the file; /prayer.js is the server module.
  let file = normalize(join(SITE, path === '/' ? 'index.html' : path));
  if (path === '/prayer.js') file = join(ROOT, 'server/prayer.mjs');
  else if (!existsSync(file) && !existsSync(`${file}.html`)) { const b = normalize(join(ROOT, 'build/site', path.endsWith('/') ? path + 'index.html' : path)); if (existsSync(b)) file = b; }
  if (!existsSync(file) && existsSync(`${file}.html`)) file += '.html';
  if (!(path === '/prayer.js' || file.startsWith(SITE) || file.startsWith(join(ROOT, 'build/site'))) || !existsSync(file) || !extname(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'content-security-policy': CSP });
  res.end(readFileSync(file));
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/peta.html (API on ${api})`));

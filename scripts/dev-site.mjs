// Local preview on one origin, like nginx in production: node scripts/dev-site.mjs [port]
// Serves build/site (npm run site) then site/, and proxies /v1, /mcp, /openapi.json and friends to the API it starts on port+1.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = join(ROOT, 'site');
const port = Number(process.argv[2] || 8780), api = port + 1;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(api), BIND: '127.0.0.1', RATE_LIMIT_PER_MINUTE: '1000' }, stdio: 'ignore' });
process.on('exit', () => child.kill());
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const WIDGET_CSP = CSP.replace("frame-ancestors 'none'", "frame-src 'self'; frame-ancestors *");
http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (/^\/(v1\/|mcp$|health$|openapi\.json$|changelog\.json$)/.test(path)) {
    const up = http.request({ host: '127.0.0.1', port: api, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => { res.writeHead(502); res.end(); });
    return req.pipe(up);
  }
  // Built pages (npm run site, build/site) win over the raw site/ templates; /prayer.js is the server module.
  const BUILT = join(ROOT, 'build/site');
  const pick = (base) => { const f = normalize(join(base, path)); if (!f.startsWith(base)) return null; for (const c of [f, f + '.html', join(f, 'index.html')]) if (existsSync(c) && statSync(c).isFile()) return c; return null; };
  const file = path === '/prayer.js' ? join(ROOT, 'server/prayer.mjs') : pick(BUILT) ?? pick(SITE);
  if (!file) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'content-security-policy': path.startsWith('/widget/') ? WIDGET_CSP : CSP });
  res.end(readFileSync(file));
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/peta.html (API on ${api})`));

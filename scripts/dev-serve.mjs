// Local use only: serves site/ and proxies /v1 to the API on one origin, so the map and chart pages
// can be viewed and rendered without nginx. Start the API first (npm start), then:
//   node scripts/dev-serve.mjs            (site on :8080, API on :8788; override with PORT and API_PORT)
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../site/', import.meta.url));
const PORT = Number(process.env.PORT ?? 8080), API_PORT = Number(process.env.API_PORT ?? 8788);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/v1/')) {
    const up = http.request({ host: '127.0.0.1', port: API_PORT, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => { res.writeHead(502); res.end(); });
    return req.pipe(up);
  }
  let file = normalize(join(SITE, decodeURIComponent(url.pathname)));
  if (file.endsWith('\\') || file.endsWith('/') || (existsSync(file) && statSync(file).isDirectory())) file = join(file, 'index.html');
  if (!file.startsWith(SITE) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(PORT, '127.0.0.1', () => console.log(`site http://127.0.0.1:${PORT}  api proxy -> :${API_PORT}`));

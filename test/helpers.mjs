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

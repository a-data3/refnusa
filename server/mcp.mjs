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

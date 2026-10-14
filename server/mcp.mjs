// Streamable HTTP, stateless: one JSON-RPC 2.0 object per POST, JSON back, notifications 202.
import { ROUTES, runTool } from './routes.mjs';
import { ApiError } from './core.mjs';
import { json, send } from './http.mjs';

// Per the MCP lifecycle spec: echo the client's version when we support it, otherwise answer with
// our latest rather than a version we may not actually speak.
const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];
const [PROTOCOL_DEFAULT] = SUPPORTED;
const LOGGED_METHODS = new Set(['initialize', 'ping', 'tools/list', 'tools/call']);
const jsonType = (p) => (p.type === 'integer' ? 'integer' : 'string');

// Carries the route table's own validation constraints (routes.mjs `validate()`) into the tool's
// JSON Schema, so a client can check its arguments before calling instead of guessing the format.
// Exported so server.mjs can build the same shape for OpenAPI parameters and request bodies.
export function propertySchema(p) {
  const schema = { type: jsonType(p), description: p.description };
  if (p.enum) schema.enum = p.enum;
  if (p.pattern) schema.pattern = p.pattern.source;
  if (p.type === 'date') schema.format = 'date';
  if (p.type === 'integer' && p.min !== undefined) schema.minimum = p.min;
  if (p.type === 'integer' && p.max !== undefined) schema.maximum = p.max;
  if (p.maxLength !== undefined) schema.maxLength = p.maxLength;
  return schema;
}

export function toolList() {
  return ROUTES.filter((r) => r.tool).map((r) => ({
    name: r.tool,
    description: r.description,
    inputSchema: {
      type: 'object',
      properties: Object.fromEntries(Object.entries(r.params).map(([k, p]) => [k, propertySchema(p)])),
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
  const { id, method } = msg;
  req.logTag = ` mcp=${LOGGED_METHODS.has(method) ? method : 'other'}`;
  const params = msg.params && typeof msg.params === 'object' && !Array.isArray(msg.params) ? msg.params : {};
  const result = (r) => json(res, 200, { jsonrpc: '2.0', id, result: r }, { 'cache-control': 'no-store' });
  switch (method) {
    case 'initialize':
      return result({
        protocolVersion: SUPPORTED.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOL_DEFAULT,
        capabilities: { tools: {} },
        serverInfo: { name: brand, version },
        instructions: instructions()
      });
    case 'ping': return result({});
    case 'tools/list': return result({ tools: toolList() });
    // No resources or prompts are offered; empty lists keep clients that probe them from seeing an error.
    case 'resources/list': return result({ resources: [] });
    case 'prompts/list': return result({ prompts: [] });
    case 'resources/templates/list': return result({ resourceTemplates: [] });
    case 'tools/call': {
      const route = ROUTES.find((r) => r.tool === params.name);
      req.logTag += ` tool=${route ? route.tool : 'unknown'}`;
      if (!route) return json(res, 200, rpcError(id, -32602, 'unknown tool'), { 'cache-control': 'no-store' });
      try {
        const out = await runTool(db, route, params.arguments && typeof params.arguments === 'object' ? params.arguments : {});
        return result({ content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out });
      } catch (err) {
        if (err instanceof ApiError) return result({ content: [{ type: 'text', text: `${err.code}: ${err.message}` }], isError: true });
        throw err;
      }
    }
    default:
      return json(res, 200, rpcError(id, -32601, 'method not found'), { 'cache-control': 'no-store' });
  }
}

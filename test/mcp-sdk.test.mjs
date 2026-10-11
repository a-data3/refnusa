// The official MCP client against our hand-rolled Streamable HTTP endpoint.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startServer } from './helpers.mjs';
import { ROUTES } from '../server/routes.mjs';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('the SDK client connects, lists every tool and calls one', async () => {
  const client = new Client({ name: 'refnusa-test', version: '0.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${s.base}/mcp`)));
  const { tools } = await client.listTools();
  assert.equal(tools.length, ROUTES.filter((r) => r.tool).length);
  const out = await client.callTool({ name: 'validate_plate', arguments: { plate: 'B 1234 XYZ' } });
  assert.ok(Array.isArray(out.content));
  await client.close();
});

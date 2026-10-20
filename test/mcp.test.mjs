import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, api, rpc, notLoadedDb } from './helpers.mjs';
import { ROUTES } from '../server/routes.mjs';

const TOOLS = ['list_datasets', 'get_holidays', 'check_holiday', 'get_ump', 'get_ump_history', 'get_umk', 'get_umk_history', 'get_wilayah', 'get_postal_code', 'reverse_postal_code',
  'get_pph21_ter', 'get_ptkp', 'get_prayer_times', 'get_bpjs_rates', 'get_bank_codes', 'get_fuel_prices', 'list_food_commodities', 'get_food_prices_latest', 'get_food_price_series', 'get_passport_fees', 'search_kbli', 'get_kbli', 'get_tax_rates', 'get_ojol_tariffs', 'get_zakat', 'get_het_prices', 'list_stat_indicators', 'get_stat_values', 'get_stat_series', 'get_fao_indonesia', 'validate_nik', 'validate_plate', 'calculate_net_salary'];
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

test('initialize negotiates protocolVersion: a supported older version is echoed back', async () => {
  const r = await rpc(s.base, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '0' } });
  assert.equal(r.body.result.protocolVersion, '2025-03-26');
});

test('initialize negotiates protocolVersion: an unsupported version gets the server\'s latest, not an echo', async () => {
  const r = await rpc(s.base, 'initialize', { protocolVersion: '1999-01-01', capabilities: {}, clientInfo: { name: 't', version: '0' } });
  assert.equal(r.body.result.protocolVersion, '2025-06-18');
});

test('initialize negotiates protocolVersion: a missing version gets the server\'s latest', async () => {
  const r = await rpc(s.base, 'initialize', { capabilities: {}, clientInfo: { name: 't', version: '0' } });
  assert.equal(r.body.result.protocolVersion, '2025-06-18');
});

test('initialize and tools/call with params: null answer a JSON-RPC result or error, never 500', async () => {
  const init = await rpc(s.base, 'initialize', null);
  assert.equal(init.status, 200);
  assert.equal(init.body.result.protocolVersion, '2025-06-18');
  const call = await rpc(s.base, 'tools/call', null);
  assert.equal(call.status, 200);
  assert.equal(call.body.error.code, -32602);
});

test('a notification is accepted with 202 and no body', async () => {
  const r = await api(s.base, '/mcp', { method: 'POST', body: { jsonrpc: '2.0', method: 'notifications/initialized' } });
  assert.equal(r.status, 202);
  assert.equal(r.body, '');
});

test('tools/list names every tool with object schemas', async () => {
  const r = await rpc(s.base, 'tools/list', {});
  assert.deepEqual(r.body.result.tools.map((t) => t.name), TOOLS);
  for (const t of r.body.result.tools) {
    assert.equal(t.inputSchema.type, 'object', t.name);
    assert.ok(t.description.length > 20, t.name);
  }
});

test('tools/list passes the route\'s parameter constraints into the JSON Schema', async () => {
  const r = await rpc(s.base, 'tools/list', {});
  const props = (name) => r.body.result.tools.find((t) => t.name === name).inputSchema.properties;
  assert.deepEqual(props('get_wilayah').level.enum, ['provinsi', 'kabupaten', 'kecamatan', 'kelurahan']);
  const statusPattern = ROUTES.find((x) => x.tool === 'get_ptkp').params.status.pattern.source;
  assert.equal(props('get_ptkp').status.pattern, statusPattern);
  assert.equal(props('check_holiday').date.format, 'date');
});

test('tools/call on an unloaded dataset is a tool error, not a JSON-RPC error', async () => {
  const s2 = await startServer({ DB_PATH: notLoadedDb() });
  const r = await rpc(s2.base, 'tools/call', { name: 'get_umk', arguments: { year: 2026, regency_code: '32.73' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.result.isError, true);
  assert.match(r.body.result.content[0].text, /dataset_not_loaded/);
  await s2.stop();
});

test('tools/call with a missing argument is a tool error that names the argument only', async () => {
  const r = await rpc(s.base, 'tools/call', { name: 'get_holidays', arguments: {} });
  assert.equal(r.body.result.isError, true);
  assert.match(r.body.result.content[0].text, /year is required/);
});

test('protocol errors: unknown tool, unknown method, batch, bad JSON, GET', async () => {
  assert.equal((await rpc(s.base, 'tools/call', { name: 'nope', arguments: {} })).body.error.code, -32602);
  assert.equal((await rpc(s.base, 'zq9/list', {})).body.error.code, -32601);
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

test('unknown tool and unknown method errors never echo the caller value', async () => {
  const toolErr = await rpc(s.base, 'tools/call', { name: 'zq7-not-a-tool', arguments: {} });
  assert.equal(toolErr.body.error.code, -32602);
  assert.doesNotMatch(JSON.stringify(toolErr.body), /zq7/);
  const methodErr = await rpc(s.base, 'zq8/nope', {});
  assert.equal(methodErr.body.error.code, -32601);
  assert.doesNotMatch(JSON.stringify(methodErr.body), /zq8/);
});

test('ping answers an empty result', async () => {
  assert.deepEqual((await rpc(s.base, 'ping', {})).body.result, {});
});

test('the log names the MCP method and the tool, never the arguments or a hostile name', async () => {
  await rpc(s.base, 'tools/call', { name: 'validate_nik', arguments: { nik: '3171010101901234' } });
  await rpc(s.base, 'tools/call', { name: `no_such_tool_${'z'.repeat(300)}\nGET /evil`, arguments: {} });
  await rpc(s.base, 'tools/list', {});
  await rpc(s.base, 'resources/list', {});
  await new Promise((ok) => setTimeout(ok, 100));
  const logs = s.logs();
  assert.match(logs, /POST \/mcp 200 \d+ms mcp=tools\/call tool=validate_nik$/m);
  assert.match(logs, /POST \/mcp 200 \d+ms mcp=tools\/call tool=unknown$/m);
  assert.match(logs, /POST \/mcp 200 \d+ms mcp=tools\/list$/m);
  assert.match(logs, /POST \/mcp 200 \d+ms mcp=other$/m);
  assert.doesNotMatch(logs, /3171010101901234/);
  assert.doesNotMatch(logs, /zzzz|evil/);
});

test('resources, prompts and resource templates answer empty lists', async () => {
  assert.deepEqual((await rpc(s.base, 'resources/list', {})).body.result, { resources: [] });
  assert.deepEqual((await rpc(s.base, 'prompts/list', {})).body.result, { prompts: [] });
  assert.deepEqual((await rpc(s.base, 'resources/templates/list', {})).body.result, { resourceTemplates: [] });
});

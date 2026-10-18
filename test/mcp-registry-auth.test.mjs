// The MCP registry verifies the dev.refnusa namespace by fetching /.well-known/mcp-registry-auth; the built site must carry it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite } from '../scripts/build-site.mjs';

test('built site ships .well-known/mcp-registry-auth and glama.json', async () => {
  const out = mkdtempSync(join(tmpdir(), 'refnusa-mcpauth-'));
  await buildSite('https://example.test', out);
  assert.match(readFileSync(join(out, '.well-known/mcp-registry-auth'), 'utf8'), /^v=MCPv1; k=ed25519; p=[A-Za-z0-9+/]{43}=$/);
  assert.ok(readFileSync(join(out, '.well-known/glama.json'), 'utf8').includes('glama_claim_'));
});

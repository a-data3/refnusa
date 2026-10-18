// Glama verifies the listing owner by fetching /.well-known/glama.json; the built site must carry it unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite } from '../scripts/build-site.mjs';

test('built site ships .well-known/glama.json with the Glama claim', async () => {
  const out = mkdtempSync(join(tmpdir(), 'refnusa-glama-'));
  await buildSite('https://example.test', out);
  assert.deepEqual(JSON.parse(readFileSync(join(out, '.well-known/glama.json'), 'utf8')), {
    $schema: 'https://glama.ai/mcp/schemas/connector.json',
    claim: 'glama_claim_RFtf46HRNjxtvMDpVcW-xSoYqVmzmo-I'
  });
});

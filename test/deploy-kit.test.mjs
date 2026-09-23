import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { ROOT } from './helpers.mjs';

const BASH = ['C:/Program Files/Git/bin/bash.exe', '/usr/bin/bash', '/bin/bash'].find(existsSync) || 'bash';

test('deploy kit selftest passes', () => {
  const out = execFileSync(BASH, ['deploy/vps/deploy.sh', 'selftest'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(out, /selftest passed/);
});

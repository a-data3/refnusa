import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { ROOT } from './helpers.mjs';

const BASH = ['C:/Program Files/Git/bin/bash.exe', '/usr/bin/bash', '/bin/bash'].find(existsSync) || 'bash';
const read = (p) => readFileSync(`${ROOT}${p}`, 'utf8');
const code = (text) => text.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

test('deploy kit selftest passes', () => {
  const out = execFileSync(BASH, ['deploy/vps/deploy.sh', 'selftest'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(out, /selftest passed/);
});

test('refnusa-pihps.service: own user, one writable path, resource limits, the root swap line, journald', () => {
  const svc = read('deploy/vps/systemd/refnusa-pihps.service').split('\n');
  for (const line of ['Type=oneshot', 'User=refnusa-sync', 'ReadWritePaths=/var/lib/refnusa-sync', 'ProtectSystem=strict', 'ProtectHome=yes', 'PrivateTmp=yes', 'PrivateDevices=yes',
    'MemoryMax=900M', 'MemorySwapMax=0', 'CPUQuota=50%', 'Nice=15', 'IOSchedulingClass=idle', 'OOMScoreAdjust=800', 'TimeoutStartSec=45min', 'SyslogIdentifier=refnusa-pihps',
    'EnvironmentFile=/etc/refnusa/env', 'ExecStartPost=+/bin/bash /opt/refnusa/app/deploy/vps/pihps-swap.sh']) assert.ok(svc.includes(line), line);
  assert.equal(svc.filter((l) => l.startsWith('ExecStartPost=+')).length, 1, 'the swap is the only root line');
  assert.equal(svc.filter((l) => /^(ExecStart|ExecStartPre)=\+/.test(l)).length, 0);
  assert.ok(svc.some((l) => /^ExecStart=.*weekly-pihps\.mjs run$/.test(l)));
  assert.ok(svc.some((l) => /^ExecStartPost=[^+].*weekly-pihps\.mjs ping$/.test(l)));
  assert.ok(!svc.some((l) => l.startsWith('SystemCallFilter')));
  assert.ok(!svc.some((l) => l.startsWith('IPAddressDeny')), 'outbound network stays open');
});

test('refnusa-pihps.timer: Saturday 03:15 WIB, catches up after downtime', () => {
  const tmr = read('deploy/vps/systemd/refnusa-pihps.timer').split('\n');
  for (const line of ['OnCalendar=Sat *-*-* 03:15:00 Asia/Jakarta', 'RandomizedDelaySec=20min', 'Persistent=true', 'Unit=refnusa-pihps.service', 'WantedBy=timers.target']) assert.ok(tmr.includes(line), line);
});

test('pihps-swap.sh: no nginx, other project or apt call; shared lock; syntax ok', () => {
  const swap = read('deploy/vps/pihps-swap.sh');
  assert.doesNotMatch(code(swap), /nginx|tiadakesan|kitajar|cellfolk|apt-get|\bapt\b|certbot|useradd|sudo/i);
  assert.match(swap, /LOCK="\$\{SWAP_LOCK:-\/var\/lock\/playgroundserver-deploy\.lock\}"/);
  assert.match(swap, /flock -w 300 9/);
  assert.equal(spawnSync(BASH, ['-n', 'deploy/vps/pihps-swap.sh'], { cwd: ROOT }).status, 0);
  const systemctl = code(swap).match(/systemctl [a-z-]+ [a-z.-]+/g);
  assert.deepEqual([...new Set(systemctl)], ['systemctl restart refnusa-api']);
});

test('deploy.sh uploads the source tree, builds BUILD_ID, installs the units and exposes the pihps commands', () => {
  const d = read('deploy/vps/deploy.sh');
  assert.match(d, /UNITS="refnusa-api\.service refnusa-pihps\.service refnusa-pihps\.timer"/);
  assert.match(d, /scripts data site deploy\/vps\/nginx deploy\/vps\/systemd deploy\/vps\/pihps-swap\.sh/);
  assert.match(d, /BUILD_ID/);
  assert.doesNotMatch(d, /app\/site\/calc\.js/, 'the special calc.js copy is gone');
  assert.match(d, /systemctl enable --now refnusa-pihps\.timer/);
  assert.match(d, /systemctl start --no-block refnusa-pihps\.service/);
  assert.match(d, /systemctl disable --now refnusa-pihps\.timer/);
  assert.match(d, /check \| deploy \| rollback \| selftest \| pihps-now \| pihps-log \| pihps-off \| pihps-pull/);
  // r_install takes the lock first, then stops a running job
  const ri = d.slice(d.indexOf('r_install() {'));
  assert.ok(ri.indexOf('take_lock') < ri.indexOf('systemctl stop refnusa-pihps.service'));
});

// ---- pihps-swap.sh against temp folders and stubbed system commands ----
const u = (p) => p.replaceAll('\\', '/');
function swapEnv() {
  const dir = u(mkdtempSync(`${tmpdir()}/swap-`));
  // Shell functions stand in for the system commands (they win over PATH): no flock, chown to root, sleep or real systemd here.
  const preamble = [
    'flock() { :; }', 'sleep() { :; }', 'chown() { :; }',
    'systemctl() { echo "$@" >>"$SWAP_WORK/../systemctl.log"; }',
    `curl() { if [ "$(cat "$SWAP_APP/build/refnusa.db")" = broken ]; then return 22; fi; echo '{"status":"ok"}'; }`,
    'source deploy/vps/pihps-swap.sh'].join('\n');
  const f = (p, text) => { mkdirSync(p.slice(0, p.lastIndexOf('/')), { recursive: true }); writeFileSync(p, text); };
  const names = ['food-prices-latest.tsv', 'food-prices.meta.json', 'food-prices.tsv'];
  const env = { ...process.env, SWAP_APP: `${dir}/app`, SWAP_SITE: `${dir}/www/site`, SWAP_WORK: `${dir}/state/work`, SWAP_LOCK: `${dir}/lock` };
  f(`${dir}/app/build/refnusa.db`, 'old'); f(`${dir}/app/BUILD_ID`, 'b1'); f(`${dir}/www/site/index.html`, 'old');
  for (const n of names) { f(`${dir}/app/data/${n}`, 'old'); f(`${dir}/state/work/app/data/${n}`, 'new'); }
  f(`${dir}/state/work/app/build/refnusa.db`, 'new'); f(`${dir}/state/work/site/index.html`, 'new'); f(`${dir}/state/work/READY`, 'b1\n2026-10-14\n');
  const run = () => spawnSync(BASH, ['-c', preamble], { cwd: ROOT, env, encoding: 'utf8' });
  const seen = () => ({ db: readFileSync(`${dir}/app/build/refnusa.db`, 'utf8'), site: readFileSync(`${dir}/www/site/index.html`, 'utf8'), tsv: readFileSync(`${dir}/app/data/${names[0]}`, 'utf8') });
  return { dir, f, run, seen, ready: () => existsSync(`${dir}/state/work/READY`), swapped: () => existsSync(`${dir}/state/work/SWAPPED`) };
}

test('pihps-swap.sh installs the new DB, data and site, keeps .prev, restarts the API', () => {
  const s = swapEnv();
  try {
    const r = s.run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(s.seen(), { db: 'new', site: 'new', tsv: 'new' });
    assert.equal(readFileSync(`${s.dir}/app/build/refnusa.db.prev`, 'utf8'), 'old');
    assert.equal(readFileSync(`${s.dir}/www/site.prev/index.html`, 'utf8'), 'old');
    assert.ok(s.swapped() && !s.ready());
    assert.match(readFileSync(`${s.dir}/state/systemctl.log`, 'utf8'), /^restart refnusa-api$/m);
  } finally { rmSync(s.dir, { recursive: true, force: true }); }
});

test('pihps-swap.sh keeps exactly the last live copy as .prev across two swaps', () => {
  const s = swapEnv();
  try {
    assert.equal(s.run().status, 0);
    s.f(`${s.dir}/state/work/app/build/refnusa.db`, 'newer'); s.f(`${s.dir}/state/work/READY`, 'b1\nx\n');
    assert.equal(s.run().status, 0);
    assert.equal(readFileSync(`${s.dir}/app/build/refnusa.db`, 'utf8'), 'newer');
    assert.equal(readFileSync(`${s.dir}/app/build/refnusa.db.prev`, 'utf8'), 'new');
  } finally { rmSync(s.dir, { recursive: true, force: true }); }
});

test('deploy.sh: PIHPS_FIRST_RUN=0 skips the first background run and the default keeps it', () => {
  const sh = readFileSync(`${ROOT}deploy/vps/deploy.sh`, 'utf8');
  assert.ok(sh.includes('PIHPS_FIRST_RUN="${PIHPS_FIRST_RUN:-1}"'));
  assert.ok(sh.indexOf('if [[ $PIHPS_FIRST_RUN == 0 ]]') > 0 && sh.indexOf('if [[ $PIHPS_FIRST_RUN == 0 ]]') < sh.indexOf('remote remote-pihps-start'));
});

test('pihps-swap.sh restores everything when /health fails after the swap', () => {
  const s = swapEnv();
  try {
    s.f(`${s.dir}/state/work/app/build/refnusa.db`, 'broken');
    const r = s.run();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual(s.seen(), { db: 'old', site: 'old', tsv: 'old' });
    assert.ok(!s.swapped() && !s.ready());
    assert.equal(readFileSync(`${s.dir}/state/systemctl.log`, 'utf8').match(/restart refnusa-api/g).length, 2, 'restarted again after the restore');
  } finally { rmSync(s.dir, { recursive: true, force: true }); }
});

test('pihps-swap.sh skips without READY, after a deploy changed BUILD_ID, and on a symlink in the work folder', () => {
  const s = swapEnv();
  try {
    s.f(`${s.dir}/app/BUILD_ID`, 'b2');
    assert.equal(s.run().status, 0);
    assert.deepEqual(s.seen(), { db: 'old', site: 'old', tsv: 'old' });
    assert.ok(!s.ready(), 'a stale READY is dropped');
    assert.equal(s.run().status, 0, 'no READY is not an error');
    s.f(`${s.dir}/app/BUILD_ID`, 'b1'); s.f(`${s.dir}/state/work/READY`, 'b1\nx\n');
    s.f(`${s.dir}/app/build/refnusa.db.prev`, 'prev0');
    try { symlinkSync('/etc/passwd', `${s.dir}/state/work/site/link`); } catch { return; } // symlinks need a privilege on Windows
    const r = s.run();
    assert.equal(r.status, 1);
    assert.deepEqual(s.seen(), { db: 'old', site: 'old', tsv: 'old' });
    assert.equal(readFileSync(`${s.dir}/app/build/refnusa.db.prev`, 'utf8'), 'prev0', 'a refused swap keeps the last restore point');
    assert.ok(!existsSync(`${s.dir}/www/site.new`) && !existsSync(`${s.dir}/app/build/refnusa.db.new`), 'no staged copy is left behind');
  } finally { rmSync(s.dir, { recursive: true, force: true }); }
});

test('deploy refuses to roll live food prices back to an older repo snapshot', () => {
  const sh = read('deploy/vps/deploy.sh');
  assert.match(sh, /food_guard\(\) \{/);
  assert.ok(code(sh).indexOf('  food_guard\n') < code(sh).indexOf('npm run build)'), 'guard runs before the build and upload');
  assert.match(sh, /FORCE_OLDER_FOOD/);
  const meta = JSON.parse(read('data/food-prices.meta.json'));
  assert.match(meta.observed_on_max, /^\d{4}-\d{2}-\d{2}$/, 'the guard reads this field');
});

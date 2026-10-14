# Refnusa on the shared VPS, without Docker

This kit puts Refnusa on `playgroundserver`, the Tencent Lighthouse VPS at 43.156.92.70 that hosts
the money-making projects. TiadaKesan is already live there, and KitAjar and Cellfolk deploy the
same night this kit was written. The kit treats nginx as shared: it adds only its own site, tests
before every reload, never restarts nginx, and never touches another project's files, units,
certificates or user.

Every nginx write, `nginx -t`, reload and certbot call runs while holding
`/var/lock/playgroundserver-deploy.lock` (`flock -w 300`), the same lock every project's kit uses,
so two deploys never touch nginx at the same moment. Refnusa's site is enabled as
`sites-enabled/zz-refnusa`, a name that sorts after every other project's, so it can never become
the site nginx shows to a client that connects without SNI.

Everything is driven from Git Bash on the operator's Windows machine with one script:

```bash
bash deploy/vps/deploy.sh check    refnusa.43-156-92-70.sslip.io   # read-only
bash deploy/vps/deploy.sh deploy   refnusa.43-156-92-70.sslip.io   # install or update
bash deploy/vps/deploy.sh rollback refnusa.43-156-92-70.sslip.io   # take it offline, keep the files
bash deploy/vps/deploy.sh selftest                                   # local only, no SSH
```

The hostname is always an argument. Today it is the free sslip.io name; see "Switching to a real
domain" below for moving to a real one later.

## What the kit installs

| What | Where |
| --- | --- |
| nginx from Ubuntu's apt, only if missing, enabled under systemd | system package |
| certbot from Ubuntu's apt, only if missing | system package |
| Standalone Node 24 (v24.14.0, checksum verified against nodejs.org SHASUMS256.txt) | `/opt/refnusa/node` |
| API code (`server/`), `package.json`, the built database, and `scripts/`, `data/`, `site/` so the server can rebuild | `/opt/refnusa/app` |
| Weekly PIHPS job: system user (no login), state, units | `refnusa-sync`, `/var/lib/refnusa-sync` (750), `refnusa-pihps.service` and `.timer` |
| Static site built by `npm run site -- https://HOST` | `/var/www/refnusa/site` |
| Environment file, mode 600, written only if absent | `/etc/refnusa/env` |
| System user and group (no login shell, no outbound network) | `refnusa` |
| API service, 127.0.0.1:8788, capped at 160 MB and half a CPU | `refnusa-api.service` |
| nginx site for HOST only, never the default server | `/etc/nginx/sites-available/refnusa` and `sites-enabled/zz-refnusa` |
| Let's Encrypt certificate for HOST only (webroot, renews through certbot's timer) | `/etc/letsencrypt/live/HOST` |
| Certificate challenge files | `/var/www/refnusa/acme` |
| Snapshot of `/etc/nginx` taken at the start of every deploy | `/var/backups/refnusa` |
| Logs | `/var/log/nginx/refnusa-access.log`, `refnusa-error.log`, `journalctl -u refnusa-api` |

The database (`build/refnusa.db`) is reference data rebuilt from decrees and open datasets, not
user data: `npm run build` and `npm run site -- https://HOST` run locally before every deploy, and
the results are what gets uploaded. The API opens the database read-only and writes nothing, so
the service unit has no writable path at all.

apt installs may upgrade related packages. That is allowed by default on this server. Set
`ALLOW_APT_UPGRADES=0` to make `check` and `deploy` refuse such an install instead.

## What the kit never touches

- TiadaKesan: `/opt/tiadakesan`, `/var/www/tiadakesan`, `/var/lib/tiadakesan`, `/etc/tiadakesan`,
  its nginx site, its certificate, its units, its user. `deploy` checks
  `https://tiadakesantanpakehadiranmu.com/` and `/api/health` before it changes anything and again
  after the site is live; if either stops answering 200, it rolls Refnusa back out of nginx and
  stops.
- KitAjar's and Cellfolk's files, units and nginx sites, or anyone else's.
- The system Node. Refnusa runs only its own Node in `/opt/refnusa/node`.
- Docker. The kit neither uses nor installs it.
- nginx itself: after the first install it is only ever reloaded, never restarted, and only after
  `nginx -t` passes.

## How it keeps a shared server safe

- `check` changes nothing. It stops with a list of reasons when something is off: sudo needs a
  password, TiadaKesan is not answering 200 through nginx, an existing nginx is not healthy, less
  than 300 MB of memory or 1 GB of disk is free, port 8788 is taken, or the hostname is already
  used by another site.
- Every nginx change runs `nginx -t` first. If the test fails, the previous Refnusa file is put
  back and nginx is not reloaded, so the next reload by anyone still works.
- After every reload the kit checks which site answers unknown hostnames and which certificate
  port 443 shows without a name. If either changed, Refnusa is taken out of nginx again.
- The kit records a checksum of every file under `/etc/nginx` before it changes the site and
  compares at the end. Anything changed other than the Refnusa file and symlink fails the deploy
  loudly (unless the extra lines belong to another project's own site, in which case the deploy
  still fails and asks the operator to confirm and re-run).
- The API runs as an unprivileged user with a read-only system, a 160 MB memory cap with no swap,
  half a CPU, low priority, and a raised OOM score so the kernel kills it before other services. It
  cannot open outbound network connections.
- apt installs run with needrestart suspended, so no running service restarts.
- The last step checks from the operator's machine that `https://HOST/`, `https://HOST/health`,
  `https://HOST/v1/datasets` and an MCP ping to `https://HOST/mcp` all answer, then checks
  TiadaKesan again.

## The order to follow

### 1. SSH access

Uses the same key as every other project's kit on this server: `~/.ssh/playgroundserver_ed25519`,
against the `ubuntu` user, which has passwordless sudo. Nothing to set up if that key already
works for TiadaKesan's kit.

### 2. Run the check and read it

```bash
bash deploy/vps/deploy.sh check refnusa.43-156-92-70.sslip.io
```

Read `CHECK FAILED` and its reasons before going on; nothing was changed. A `TiadaKesan is not
healthy before this deploy` failure means stop and find out why before touching anything here.

### 3. Deploy

```bash
bash deploy/vps/deploy.sh deploy refnusa.43-156-92-70.sslip.io
```

In order, stopping at the first failure: TiadaKesan health check, selftest, check, local build
(`npm run build`, `npm run site -- https://HOST`), upload, nginx install if missing, snapshot of
`/etc/nginx`, Node download if missing, user and directories, copy of app and site, environment
file, API start and health check on 127.0.0.1:8788, nginx site that serves only the certificate
challenge (everything else answers 503), a check from the operator's machine that the challenge
path is reachable, the certificate, the HTTPS site, the `/etc/nginx` comparison, the final checks
of `https://HOST/`, `/health`, `/v1/datasets` and `/mcp`, and TiadaKesan once more.

If certbot has no Let's Encrypt account on the server yet, deploy registers one without an email
address (`--register-unsafely-without-email`); today an account from TiadaKesan's own deploy
already exists, so certbot registers nothing new.

sslip.io is not on the Public Suffix List, so every `*.sslip.io` certificate shares one Let's
Encrypt quota. If the certificate step fails with a rate limit error naming sslip.io, nothing is
broken: HOST answers 503 on port 80 and the API runs on 127.0.0.1 only. Run the same deploy again
later (certbot is skipped once the certificate exists), or switch to a real domain.

Run the same command again to ship changes to the site or the API. A second run with nothing
changed restarts nothing and reloads nothing.

## Weekly food prices (PIHPS)

One automatic job, the only scheduled job on Refnusa: `refnusa-pihps.timer` starts `refnusa-pihps.service`
every Saturday at 03:15 WIB (randomised by up to 20 minutes, `Persistent=true`). It refreshes the food-price
data from Bank Indonesia's PIHPS and rebuilds the DB and the site. Design: plan section 3.6.

1. `scripts/weekly-pihps.mjs run`, as the unprivileged user `refnusa-sync`: checks 800 MB of free disk, copies
   the app tree to `/var/lib/refnusa-sync/work`, fetches the newest snapshot (a failure is logged and the newest
   stored snapshot is used), builds the data files, `build-db` and `build-site`, runs smoke checks against the live
   DB and site, lists the changed pages and writes `work/READY`. "no new data" ends the run quietly.
2. `deploy/vps/pihps-swap.sh`, the only root step (`ExecStartPost=+`): under the shared deploy lock, installs the
   DB, the three food data files and the site, keeping `.prev` copies, restarts `refnusa-api`, waits for `/health`,
   and restores the `.prev` copies if it fails. It skips if a deploy changed `BUILD_ID` meanwhile. It touches only
   `/opt/refnusa/app`, `/var/www/refnusa/site`, the work folder and `refnusa-api`; never nginx or another site.
3. `scripts/weekly-pihps.mjs ping`: sends IndexNow for the changed pages only. A failure is a warning.

Any failure before step 2 leaves the live data untouched. Everything logs to journald (`refnusa-pihps`). The raw
PIHPS responses stay in `/var/lib/refnusa-sync/pihps-latest` (newest 8 snapshots) and `pihps-history`.

| Command | What it does |
| --- | --- |
| `deploy.sh pihps-now HOST` | start a run now, wait, print the log |
| `deploy.sh pihps-log HOST` | read-only: timer, last-run.json, journal |
| `deploy.sh pihps-pull HOST DIR` | copy the raw store into DIR, so a commit can carry the exact figures the live site used |
| `deploy.sh pihps-off HOST` | disable the timer and stop a run (before deploying an older version; the next deploy enables it again) |

`deploy` installs and enables the units and, after the final checks, starts one run in the background. The repo
snapshot can be older than the server's, so that run restores the newest data from the server's raw store even if
PIHPS is down. `rollback` also disables the timer. `check` prints whether PIHPS answers from the server and whether
systemd accepts the `Asia/Jakarta` calendar (information only; if it does not, use `Fri *-*-* 20:15:00 UTC`).
The weekly rebuild also rolls the prayer-time pages to the current month. Live food figures can be newer than git
between deploys; `pihps-pull` brings them back.

## Rolling back

```bash
bash deploy/vps/deploy.sh rollback refnusa.43-156-92-70.sslip.io
```

This removes the `zz-refnusa` symlink from `sites-enabled`, runs `nginx -t`, reloads nginx, and
stops and disables `refnusa-api.service`. It keeps the certificate, the code, the site and the
environment file, so `deploy` brings it back.

If nginx itself is ever broken, the copy of `/etc/nginx` from before the last deploy is
`/var/backups/refnusa/etc-nginx-before-deploy.tgz`.

## Switching to a real domain

1. At the registrar, point the domain's A record to 43.156.92.70 and wait until it resolves.
2. Deploy with the old sslip name as a redirect:

   ```bash
   REDIRECT_HOSTS=refnusa.43-156-92-70.sslip.io bash deploy/vps/deploy.sh deploy yourdomain.com
   ```

   This obtains one certificate for the new domain, rewrites the nginx site, and answers every
   request to the old sslip name with a 301 to the same path on the domain. `npm run site` runs
   again inside `deploy` with the new origin, so the built site's absolute links follow. `deploy`
   also rewrites `PUBLIC_ORIGIN` in `/etc/refnusa/env` and restarts the API when it does not match
   `https://HOST`.
3. Pass the same `REDIRECT_HOSTS` on every later deploy: a name left out stops being served.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `SSH_TARGET` | `ubuntu@43.156.92.70` | Login used for everything |
| `SSH_KEY` | `~/.ssh/playgroundserver_ed25519` | Private key, used with BatchMode so there is never a prompt |
| `ALLOW_APT_UPGRADES` | `1` | Set to 0 to refuse an apt install that would upgrade installed packages |

## Limits worth knowing

- nginx accepts API request bodies up to 64 KB, matching the API's own limit.
- The site and API answer on IPv4 only, as sslip.io names resolve to IPv4.
- The database ships with the deploy and is rebuilt from source data each time; there is no live
  user data on the server to lose.

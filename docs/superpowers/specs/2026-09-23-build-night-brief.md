# Build night brief, 2026-09-23

Written by the main session (Opus) for the `planner`. The operator's words below override the plan
documents; everything else in the plan documents still holds.

## The operator's instructions, verbatim

> Read 06 Refnusa, I will ask you to develop and deploy it tonight.

> read superpower repo on github. assign agents based on that repo. Make planner agent using Fable
> 5.1. Assign the other agents for it. Deploy it to the same server as tiada kesan. Use any domain
> for it. I will review the site tomorrow and discuss the brand name before purchasing the domain.
> Setting domain is the last part of it.

> also, check ui ux pro max repo, is it installed on this money making project? apply it to to our
> build. if its not installed, go find it on github.

## What that changes

1. **Hosting.** The shared VPS `playgroundserver`, where TiadaKesan runs, replaces Cloudflare
   Workers, D1 and Pages. Follow the TiadaKesan kit in
   `D:\!! Claude\MONEY MAKING\05 - TiadaKesan\tiadakesan\deploy\vps\` (README, `deploy.sh`,
   `systemd/`, `nginx/`) and its server (`server/server.mjs`, `server/d1-sqlite.mjs`): standalone
   Node 24.14.0 in the project's own `/opt/<project>/node`, `node:sqlite`, systemd with the same
   hardening and no outbound network, nginx site of its own, certbot webroot. Copy and rename into
   this repo; never edit TiadaKesan's files. The product surface in `PRODUCT-SPEC.md` (routes,
   tools, data rules, edge cases) stays; the Cloudflare mechanics (D1, `wrangler`, Agents SDK
   `McpAgent`, Pages, Workers analytics, `vitest-pool-workers`) get their plain Node equivalents.
2. **Domain.** Temporary hostname `refnusa.43-156-92-70.sslip.io`, with a Let's Encrypt
   certificate as TiadaKesan had before its domain. The brand name may change after the operator's
   review tomorrow, so keep the brand string in as few places as practical. Buying and pointing a
   domain is the last step and not tonight.
3. **Nothing is published tonight.** No MCP registry, Smithery, Glama, PulseMCP, mcp.so, RapidAPI,
   Zyla, Dev.to or Hacker News. A draft `server.json` in the repo is fine. The repo stays private.
   Day 0 of the 90-day clock starts only when the operator approves the listing.
4. **Agents.** Superpowers method, roster in `.claude/NOTES.md`. UI/UX Pro Max is installed in this
   repo and synced with upstream main today; the docs site is designed with it.

## Server facts, read-only check at 17:38 server time (UTC+8) on 2026-09-23

- Ubuntu 24.04.4 LTS, nginx 1.24.0, certbot 2.9.0. No system Node; TiadaKesan runs its own Node
  24.14.0 from `/opt/tiadakesan/node`. Local machine: Node v24.14.0, npm 11.9.0, Python 3.12.9,
  Git Bash, Chrome for headless renders.
- nginx sites enabled: `default`, `tiadakesan`. Certificates: `tiadakesan.43-156-92-70.sslip.io`
  and `tiadakesantanpakehadiranmu.com` (with `www`). A Let's Encrypt account already exists on the
  server, so certbot needs no new registration and no new terms.
- `tiadakesan-api` listens on 127.0.0.1:8787 and is a live product. 8788 was free.
- Disk 32 GB free of 40; memory 1,967 MB, about 1,433 MB available.
- SSH: `ssh -i ~/.ssh/playgroundserver_ed25519 -o BatchMode=yes ubuntu@43.156.92.70`, passwordless sudo.

## Rules for the shared server

- Never modify, restart or delete anything of TiadaKesan: `/opt/tiadakesan`, `/var/www/tiadakesan`,
  `/var/lib/tiadakesan`, `/etc/tiadakesan`, `/etc/nginx/sites-*/tiadakesan`, its certificates, its
  systemd units, its user.
- Refnusa gets its own of everything: user `refnusa`, `/opt/refnusa/{node,app}`,
  `/var/www/refnusa/{site,acme}`, `/var/lib/refnusa`, `/etc/refnusa/env`, `refnusa-api.service`,
  `/etc/nginx/sites-available/refnusa` with its symlink, `/var/log/nginx/refnusa-*.log`, and nginx
  zone, map and log_format names starting `refnusa_` (duplicates fail `nginx -t` for everyone).
- nginx: snapshot `/etc/nginx` first, `nginx -t` before every reload, reload and never restart,
  never `default_server`, IPv4 listen lines as TiadaKesan does.
- Before and after every deploy, `https://tiadakesantanpakehadiranmu.com/` and
  `https://tiadakesantanpakehadiranmu.com/api/health` answer 200. If either breaks after a Refnusa
  change, take Refnusa's site out of nginx at once and report.
- No Docker. Nothing personal in logs: an access log format without query strings (TiadaKesan's
  does this), no request bodies logged by the app.

## Findings from the main session's read of the plan documents

1. Moot on the VPS: D1's 100,000 row-writes a day, the D1 rate-limit counter, and the Durable
   Object that `McpAgent` and legacy `/sse` would need. On Node and SQLite there is no write quota;
   rate limiting can be nginx `limit_req` near 60 a minute per IP (native, but tested only against
   the live server) or a small in-app counter (testable with `node --test`). Your ruling.
2. Source labels to verify against the primary documents before loading: the TER rate tables are
   in the Lampiran of PP 58/2023 (PMK 168/2023 is the implementing rule), and the PTKP amounts come
   from PMK 101/PMK.010/2016. `PRODUCT-SPEC.md` cites PMK 168/2023 for both. These two labels are
   the main session's knowledge, not yet checked.
3. Prayer times need coordinates and a WIB, WITA or WIT offset per kabupaten or kota; the spec's
   schema has none. `cahyadsn/wilayah` (MIT, 1,304 stars, pushed 2026-09-23) ships
   `db/wilayah_level_1_2.sql` with coordinates, elevation and timezone for provinces and
   kabupaten/kota per Kepmendagri No 300.2.2-2430 Tahun 2025 (23.8 MB, mostly boundaries). Kemenag's
   published schedules may add an ihtiyat margin of about 2 minutes (unverified), which matters for
   the 2-minute tolerance test in `PRODUCT-SPEC.md` section 8.
4. NIK: take it in a POST body and as the MCP tool argument, not in a query string, and never log
   it. A NIK whose region digits match no current wilayah code can be real (issued before a regency
   split): answer "format valid, region not found", not "invalid".
5. Wilayah and postal data: `cahyadsn/wilayah` `db/wilayah.sql` (MIT, Kepmendagri 300.2.2-2430/2025)
   and `cahyadsn/wilayah_kodepos` (MIT, `json/wilayah_kodepos.json`, pushed 2026-07-17).
   `emsifa/api-wilayah-indonesia` has no licence: do not use its data.
6. Data not gathered yet: UMP 2026 for 38 provinces with each Kepgub number (research has only a
   press range); a starter UMK set; a primary source for plate prefixes (candidate: the annex of
   Perpol 7/2021, unverified); the 2027 SKB 3 Menteri (the holiday freshness check fails after
   2026-10-31 without 2027 rows). What cannot be sourced tonight ships as an honest "not loaded yet"
   answer naming the scope, never as a guess.
7. The product copy audience is developers building for Indonesia, much of the MCP ecosystem is in
   English; keep dataset names in Indonesian. Language of the docs site is your ruling.

## Done tonight means

- `https://refnusa.43-156-92-70.sslip.io/` serves the docs site: designed with UI/UX Pro Max, the
  portfolio design rules, restrained but not plain; readable at 375 and 1440.
- The REST routes of `PRODUCT-SPEC.md` section 4 answer with `source_instrument` and
  `effective_date` on every record, except the paid export route and anything x402 (later gates).
- `/mcp` (Streamable HTTP) lists and serves the twelve tools of section 5 from the same handlers.
  `/sse` only if it is cheap on Node (your ruling).
- `/health`, `/changelog.json`, `/openapi.json`.
- `npm test` green: contract tests, the rate-limit test, the freshness check.
- TiadaKesan's two URLs still 200 after the deploy.
- Commits pushed to the private repo; `PLAN.md`, `WORKBOOK.md` and a `REPORT.md` updated as your
  agent file says.

## If time runs short, in this order

1. Walking skeleton live: health, docs page, one dataset over REST and MCP.
2. Holidays 2026 (SKB 1497, 2, 5 Tahun 2025), wilayah and postal codes, the NIK validator, computed
   prayer times.
3. PTKP and the TER tables, then UMP 2026 for as many provinces as can be sourced.
4. The starter UMK set and plate prefixes, only with real sources.

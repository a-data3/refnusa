# Refnusa on the shared VPS: design delta, 2026-09-23

The approved spec is the CEO memo (`00 - Portfolio/portfolio/memos/06-refnusa.md`) plus
`PRODUCT-SPEC.md`. The operator's brief (`2026-09-23-build-night-brief.md`) overrides both where it
speaks. This file records only what changes and why. Every choice the operator did not make is a
ruling, repeated in the SDD ledger and in the planner's final message.

## 1. Hosting and stack

- Cloudflare Workers, D1, Pages, the Agents SDK, `wrangler` and `vitest-pool-workers` are replaced
  by one plain Node 24.14.0 service on `playgroundserver` (43.156.92.70), copied from the TiadaKesan
  kit: standalone Node in `/opt/refnusa/node`, code in `/opt/refnusa/app`, static docs in
  `/var/www/refnusa/site`, env in `/etc/refnusa/env`, unit `refnusa-api.service` on 127.0.0.1:8788,
  nginx site `refnusa`, certbot webroot in `/var/www/refnusa/acme`. TiadaKesan's files are read,
  never edited.
- Zero runtime dependencies. `node:http`, `node:sqlite`, `node:crypto`, `node:test`. Dev-only:
  `puppeteer-core` (renders), `@modelcontextprotocol/sdk` (one interop test against a real MCP
  client), three fontsource packages (fonts copied into `site/fonts/`, then unused).
- Ruling: the store is one SQLite file `build/refnusa.db`, built locally by `npm run build` from
  `data/*.json` and the cached cahyadsn dumps, shipped inside the deploy upload and opened read-only
  by the service. No `/var/lib/refnusa` tonight because the service writes nothing. Cost if wrong:
  when the paid tier (day 46) needs `api_keys`, add a writable state directory then.
- Ruling: rate limiting lives in the app, a fixed one-minute window of 60 requests per hashed client
  address (X-Real-IP trusted only when the socket peer is loopback, which is nginx). Testable by
  `npm test`; nginx carries no `limit_req` for Refnusa. Cost if wrong: a flood reaches Node instead
  of stopping at nginx; Node answers 429 in microseconds, and an nginx zone can be added later.
- Ruling: MCP Streamable HTTP is hand-rolled JSON-RPC over `POST /mcp` (initialize, ping,
  tools/list, tools/call, notifications accepted with 202, GET and DELETE answer 405). Stateless, no
  session id, no SSE streams, `protocolVersion` echoes the client's request. Cost if wrong: an edge
  of the spec a client relies on; the interop test with the official SDK client is the guard.
- Ruling: `/sse` (legacy HTTP+SSE transport) is not offered tonight; it answers 404 with a pointer to
  `/mcp`. It needs per-session state the memo excludes. Cost if wrong: an old client cannot connect;
  about 40 lines to add.
- Ruling: `node --test` is the harness; contract tests boot the real server as a child process on an
  ephemeral port (the TiadaKesan pattern). Freshness check and headless renders at 375 and 1440 run
  inside `npm test`.

## 2. Schema changes against PRODUCT-SPEC.md section 3

- Dropped tonight: `api_keys` and `rate_limits` (paid tier, day 46 gate, and the limiter is in
  memory), `prayer_cache` (the computation is cheaper than a cache lookup).
- Added: `datasets` (one row per dataset: status `loaded | partial | not_loaded`, row count, source,
  effective date, note) so the API, the MCP `instructions` string and the docs page all say the same
  thing about coverage; `source_url` on every transcribed row; on `wilayah`: `latitude`,
  `longitude`, `elevation_m`, `utc_offset` for provinces and kabupaten/kota (brief finding 3, from
  `db/wilayah_level_1_2.sql`).
- `changelog` is filled from a committed `data/changelog.json`, not generated.

## 3. Corrected source labels (brief finding 2, to verify against the documents)

- TER rate tables: `PP 58/2023` Lampiran (PMK 168/2023 implements it). `PRODUCT-SPEC.md` cited PMK
  168/2023 for the rates.
- PTKP amounts: `PMK 101/PMK.010/2016`, effective tax year 2016.
- Wilayah: the cached `db/wilayah.sql` (cahyadsn/wilayah@55a496d, MIT, pushed 2026-09-23) states
  "Kepmendagri No 300.2.2-2138 Tahun 2025" in its header while the repository README cites
  "No 300.2.2-2430 Tahun 2025". Ruling: `source_instrument` records both statements verbatim and the
  repository commit; `effective_date` is the file's own "last edit" date 2026-02-13, labelled as the
  snapshot date because the decree's signing date is not in the source. Cost if wrong: a later scout
  replaces one string and one date.
- Postal codes: cahyadsn/wilayah_kodepos@ba84971 (MIT, 2026-07-17), 83,762 kelurahan rows.
- Ruling: for UMP 2026 a row may cite the Kepgub where the scout finds it, otherwise the official
  Kemnaker or Setkab publication that lists the figure, with its URL and date; the docs page says
  which rows are decree-cited. Cost if wrong: rows re-sourced later; never a guess.

## 4. API surface changes

- NIK: `POST /v1/validate/nik` with a JSON body `{ "nik": "..." }` and the MCP argument; no GET
  route. The NIK is never logged, never echoed, never in a URL. A well-formed NIK whose region
  digits match no current wilayah row answers `format_valid: true, region_found: false` (a NIK can
  predate a regency split), not "invalid".
- Every route of section 4 exists from the first deploy. A route whose dataset is not loaded answers
  `404 { "error": "dataset_not_loaded", "message": "<dataset>: not loaded yet. <scope>" }`, never a
  guessed figure. `GET /v1/datasets` (new, REST only) lists coverage.
- `GET /v1/wilayah` without `parent_code` lists provinces only; `level` other than `provinsi`
  requires `parent_code` (an 83,762-row answer is refused with a 400 that says so).
- `GET /v1/holidays/:date` for a date that is not a holiday still returns the year's decree as
  `source_instrument` and `effective_date`, so a negative answer is traceable too.
- Errors are `{ error, message }` with codes `invalid_parameter`, `not_found`, `dataset_not_loaded`,
  `rate_limited`, `bad_json`, `body_too_large`, `server_error`. Messages never repeat the input.
- CORS `Access-Control-Allow-Origin: *` on every response; `Cache-Control: public, max-age=3600` on
  GET data, `no-store` on `/mcp` and POST.

## 5. Docs site

- One static page `site/index.html` plus `site/site.css`, `site/404.html`, `site/fonts/`, served by
  nginx. Design per `design-system/refnusa/MASTER.md` (decision block). No JavaScript.
- Ruling: English copy, Indonesian dataset names and terms (UMP, cuti bersama, wilayah, PTKP, TER,
  NIK). Cost if wrong: a translation pass.
- The public origin is a `__ORIGIN__` placeholder substituted by the deploy kit (and by the render
  harness), so the domain change is one deploy argument.
- Ruling: no contact address and no repository link on the page tonight (no persona mailbox exists
  and the repo is private); the footer discloses the AI build and the provisional name.

## 6. Brand string

Ruling: internal names (`refnusa` user, paths, unit, repo, package) stay whatever the brand becomes.
The visible brand is `Refnusa` in exactly: `site/index.html`, `site/404.html`, the `BRAND` constant in
`server/server.mjs`, `server.json`, the `info.title` of `server/openapi.json`, and the copyright line
of `LICENSE`. A rename is a grep of those six.

## 7. Deferred, with dates

- Paid tier, Polar.sh, `api_keys`, higher limits: day 46 gate (PLAN.md section 1).
- x402 route: day 76 gate.
- `/sse`, OAuth: only if an instrument justifies them.
- Registry `server.json` publish, Smithery, Glama, PulseMCP, mcp.so, RapidAPI, Zyla, Dev.to, HN:
  after the operator approves the listing (day 0 of the clock).
- Analytics: nginx access log without query strings is the only instrument tonight; Cloudflare Web
  Analytics needs an account the operator creates.
- Domain, mailbox, persona accounts: operator, after tomorrow's review.
- 2027 SKB holidays: the scout checks tonight; the freshness check fails from 2026-11-01 without them.

## 8. Scope of this run, in the brief's order

1. Walking skeleton live: health, docs page, holidays over REST and MCP.
2. Wilayah and postal codes, the NIK validator, computed prayer times.
3. PTKP and TER, UMP 2026 for as many provinces as can be sourced.
4. Starter UMK and plate prefixes, only with real sources.

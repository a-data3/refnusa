# Refnusa

Indonesia: holidays, wages, regions, postal codes, tax, prayer, NIK/plate checks.

## What is Refnusa?

Refnusa is a free REST API and MCP server for Indonesian reference data, for developers building
AI agents and for HR, payroll and e-commerce apps: public holidays and cuti bersama, minimum
wages, region and postal codes, income tax tables, prayer times, and NIK and plate checks. Every
record names its source instrument and effective date, so freshness is verifiable, not a
marketing claim.

- Live at `https://refnusa.dev`
- REST under `/v1/`; MCP at `/mcp` (Streamable HTTP, stateless JSON-RPC)
- Also: `/health`, `/v1/datasets`, `/openapi.json`, `/changelog.json`
- No key, no account. 60 requests a minute per client.

## How do I connect it to Claude or another MCP client?

Refnusa is a remote MCP server at `/mcp` over Streamable HTTP: stateless JSON-RPC 2.0, no session
to manage, no install and no key.

Claude Code:

```
claude mcp add --transport http refnusa https://refnusa.dev/mcp
```

Any other MCP client that reads a JSON config:

```json
{
  "mcpServers": {
    "refnusa": {
      "type": "http",
      "url": "https://refnusa.dev/mcp"
    }
  }
}
```

## How do I call it over REST?

Plain HTTPS, JSON responses, no key. Each client gets 60 requests a minute (see Limits and
errors below).

Public holidays for 2026:

```
curl "https://refnusa.dev/v1/holidays?year=2026"
```

The 2026 provincial minimum wage (UMP) for DKI Jakarta:

```
curl "https://refnusa.dev/v1/wages/ump?year=2026&province_code=31"
```

Checking a NIK (made-up example number; send it in the POST body, never as a query string):

```
curl -X POST "https://refnusa.dev/v1/validate/nik" \
  -H "content-type: application/json" \
  -d '{"nik":"3171010101900001"}'
```

## What data does it cover, and from which decree?

| Dataset | Source (short form) | Count | Status |
|---|---|---|---|
| Public holidays and cuti bersama | SKB 3 Menteri, one decree per year | 51 (years 2026 and 2027) | Loaded |
| Provincial minimum wage (UMP) | Keputusan Gubernur, per province | 38 (of 38 provinces, 2026: 29 decrees, 9 BPS) | Loaded |
| Regency and city minimum wage (UMK), starter set | Keputusan Gubernur, per regency or city | 9 (of 10 target kabupaten/kota, 2026) | Partial |
| Administrative region codes, province to kelurahan | Kepmendagri wilayah decree, via cahyadsn/wilayah (MIT) | 91,599 | Loaded |
| Postal codes per kelurahan and desa | cahyadsn/wilayah_kodepos (MIT) | 83,762 | Loaded |
| PPh 21 effective average rates (TER) | PP 58/2023, Lampiran A, B and C | 125 brackets | Loaded |
| Non-taxable income (PTKP) | PMK 101/PMK.010/2016 | 12 statuses | Loaded |
| Prayer times, computed | Hisab: Subuh at 20 degrees per Kemenag Bimas Islam; the Isya angle and the 2-minute ihtiyat are labelled estimates. Not an official feed | 514 kabupaten/kota | Loaded |
| Vehicle plate prefixes | Perpol 7/2021, Lampiran A | 57 prefixes | Loaded |

Counts read from `/v1/datasets` on 2026-09-24; call that route for the current numbers. NIK checks
use the wilayah dataset above for region lookup; the digit-layout source is PP 40/2019 Pasal 31
ayat (1), cited on every response.

## What are the endpoints and MCP tools?

14 REST endpoints, 12 MCP tools, generated from one route table (`server/routes.mjs`).

### REST endpoints

- `GET /v1/datasets`: coverage of every dataset: status, row count, source instrument, effective date.
- `GET /v1/holidays` (MCP `get_holidays`): public holidays (libur nasional) and joint leave days (cuti bersama) for one year, from that year's SKB 3 Menteri decree.
- `GET /v1/holidays/:date` (MCP `check_holiday`): whether one date is a public holiday or cuti bersama, with the decree it was checked against. Weekends count only when the decree names them.
- `GET /v1/wages/ump` (MCP `get_ump`): provincial minimum wage (UMP) for one year (default newest), all provinces or one province; 2026 cites the governor decree, 1997 to 2025 (no 2017) the BPS table.
- `GET /v1/wages/ump/history` (MCP `get_ump_history`): every loaded year for one province, each row with its source and URL.
- `GET /v1/wages/umk` (MCP `get_umk`): regency or city minimum wage (UMK) for one year (default newest for that region).
- `GET /v1/wages/umk/history` (MCP `get_umk_history`): every loaded year for one kabupaten/kota, each row with its source instrument and URL (a governor decree, or a regional open-data portal that names the publishing agency and year but no decree).
- `GET /v1/wilayah` (MCP `get_wilayah`): administrative regions: the 38 provinces, the children of one parent code, or one region by code.
- `GET /v1/wilayah/:code`: one administrative region by code.
- `GET /v1/postal-codes/reverse`: regions that carry one postal code.
- `GET /v1/postal-codes/:wilayah_code` (MCP `get_postal_code`): postal codes of one kelurahan or desa by its wilayah code.
- `GET /v1/tax/pph21-ter` (MCP `get_pph21_ter`): PPh 21 effective average rate (TER) bracket for a monthly gross income and TER category A, B or C, per PP 58/2023.
- `GET /v1/tax/ptkp` (MCP `get_ptkp`): annual non-taxable income (PTKP) for a taxpayer status such as TK/0 or K/1.
- `GET /v1/prayer-times` (MCP `get_prayer_times`): prayer times for one kabupaten/kota and date, computed by a documented hisab method; not an official Kemenag feed.
- `POST /v1/validate/nik` (MCP `validate_nik`): checks the structure of a 16-digit NIK and looks up its region digits in the wilayah table. Send the NIK in the JSON body; it is never logged.
- `GET /v1/validate/plate` (MCP `validate_plate`): checks the format of an Indonesian vehicle plate and names the region of its prefix when the prefix table is loaded.

### MCP tools

Eleven tools are named next to their REST route above. The twelfth is `reverse_postal_code`,
which answers the same lookup as `GET /v1/postal-codes/reverse`: the regions (kelurahan or desa)
that carry one postal code.

A full machine-readable spec, generated from the same route table, is at `/openapi.json`.

## How fresh is the data?

Every dataset's load history is at `/changelog.json`, newest first, each entry naming its source
instrument, effective date and what changed:

```
curl "https://refnusa.dev/changelog.json"
```

Datasets are re-checked on a calendar, not only when the code changes:

- Holidays: re-ingested every September or October against that year's SKB 3 Menteri decree.
- UMP: re-ingested every December against Kemnaker guidance and the provincial governor decrees.
- Wilayah and postal codes: re-ingested on every Kemendagri wilayah reissue, with the effective date bumped.
- Tax tables (PPh 21 TER and PTKP): re-ingested on every new PMK covering either.

## What are the limits and errors?

Each client may send 60 requests a minute; past that every route answers 429 with a
`Retry-After` header. The free tier has no monthly cap and needs no key.

| Code | Status | Meaning |
|---|---|---|
| `invalid_parameter` | 400 | A parameter is missing or fails validation. |
| `bad_json` | 400 | The request body is not valid JSON. |
| `not_found` | 404 | No record matches the request. |
| `dataset_not_loaded` | 404 | The dataset behind this route is not loaded yet. |
| `body_too_large` | 413 | The request body is over 64 KB. |
| `rate_limited` | 429 | The client has passed 60 requests in the last minute. |
| `server_error` | 500 | An unexpected error; nothing about the request caused it. |

## How do I run it locally?

Node 24 or newer, no other runtime dependency.

```
npm install
npm run build
npm test
```

`npm run build` runs `scripts/build-db.mjs`, which builds the read-only `build/refnusa.db` SQLite
file from `data/`. `npm test` runs the full suite: 95 tests covering the REST and MCP contracts,
the rate limit, the freshness check and the page render.

Start the server:

```
node server/server.mjs
```

Environment variables, all optional:

- `PORT`: port to listen on. Default 8788.
- `BIND`: address to bind. Default 127.0.0.1.
- `DB_PATH`: path to the SQLite file. Default `build/refnusa.db`.
- `PUBLIC_ORIGIN`: the base URL reported in `/openapi.json`'s server list. Falls back to
  `http://<bind-address>:<port>` when unset.

## Licence and attribution

MIT. See `LICENSE`.

Administrative region codes and postal codes are read from
[cahyadsn/wilayah](https://github.com/cahyadsn/wilayah) and
[cahyadsn/wilayah_kodepos](https://github.com/cahyadsn/wilayah_kodepos), both MIT licensed. Every
other dataset is drawn from a named Indonesian government decree or regulation, cited on each
record and in `/v1/datasets`.

## AI disclosure

Built and run with AI assistance.

## Project documents

The internal document set (plan, product spec, go-to-market notes and session workbook) starts at
`WORKBOOK.md`.

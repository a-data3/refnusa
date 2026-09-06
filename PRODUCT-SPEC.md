# NusaData product spec

## 1. Scope by milestone

MVP, ships week 2 (`PLAN.md` section 6): Worker plus D1 live locally, holidays, wilayah and postal codes ingested and passing their contract tests, REST routes for those three datasets.

v1, ships month 1 (day 30): all six datasets loaded (holidays, UMP plus starter UMK, wilayah and postal codes, PPh 21 TER and PTKP, computed prayer times, NIK and plate validators), REST and MCP both live on `api.nusadata.dev`, listed in the official MCP registry plus Smithery and Glama, harness green, Polar.sh objects created but unpublished.

v2, ships month 3 (day 90): Polar.sh paid tier live and purchasable (day 46), RapidAPI and Zyla listings live, x402 endpoint live on one route (day 76), all gated by `PLAN.md` section 1's calendar, never earlier.

## 2. Consumers and user stories

- An agent developer connects an MCP client (Claude, ChatGPT) to `api.nusadata.dev/mcp` and calls a tool such as `get_holidays` without reading REST docs first.
- A human developer calls the REST API directly, or through a RapidAPI or Zyla listing, to get one JSON answer (a UMP figure, a postal code, a PTKP amount) into their own app.
- An HR or payroll integrator with a Polar.sh licence key pulls a bulk export or subscribes to the update webhook instead of polling.
- A builder checks `/changelog.json` before trusting a value in production.

## 3. D1 schema

Every table below carries `source_instrument` (the decree, regulation or repo it comes from) and `effective_date` (when that instrument took effect), per the memo's requirement that every record trace to a named source.

```sql
CREATE TABLE holidays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,               -- ISO 8601, e.g. 2026-01-01
  name TEXT NOT NULL,               -- e.g. "Tahun Baru Masehi"
  type TEXT NOT NULL,               -- 'libur_nasional' | 'cuti_bersama'
  year INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,  -- e.g. "SKB 3 Menteri No 1497, 2, 5 Tahun 2025"
  effective_date TEXT NOT NULL,     -- date the decree was signed
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_holidays_year ON holidays(year);

CREATE TABLE wages_ump (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  province_code TEXT NOT NULL,      -- Kemendagri 2-digit code
  province_name TEXT NOT NULL,
  year INTEGER NOT NULL,
  amount_idr INTEGER NOT NULL,      -- monthly wage
  source_instrument TEXT NOT NULL,  -- Kepgub number
  effective_date TEXT NOT NULL,     -- e.g. 2026-01-01
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(province_code, year)
);

CREATE TABLE wages_umk (               -- starter set, largest regencies only, per memo
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  regency_code TEXT NOT NULL,       -- Kemendagri 4-digit code
  regency_name TEXT NOT NULL,
  province_code TEXT NOT NULL,
  year INTEGER NOT NULL,
  amount_idr INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(regency_code, year)
);

CREATE TABLE wilayah (
  code TEXT PRIMARY KEY,            -- hierarchical code, e.g. "31.71.01.1001"
  name TEXT NOT NULL,
  level TEXT NOT NULL,              -- 'provinsi' | 'kabupaten' | 'kecamatan' | 'kelurahan'
  parent_code TEXT,                 -- null for provinsi
  source_instrument TEXT NOT NULL,  -- Kepmendagri number
  effective_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_wilayah_parent ON wilayah(parent_code);
CREATE INDEX idx_wilayah_level ON wilayah(level);

CREATE TABLE postal_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wilayah_code TEXT NOT NULL,       -- FK to wilayah.code (kelurahan level)
  postal_code TEXT NOT NULL,
  source_instrument TEXT NOT NULL,  -- e.g. "cahyadsn/wilayah_kodepos, commit <sha>"
  effective_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_postal_wilayah ON postal_codes(wilayah_code);

CREATE TABLE tax_pph21_ter (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ter_category TEXT NOT NULL,       -- 'A' | 'B' | 'C'
  income_lower_idr INTEGER NOT NULL,
  income_upper_idr INTEGER,         -- null = no upper bound
  rate_percent REAL NOT NULL,
  source_instrument TEXT NOT NULL,  -- "PMK 168/2023"
  effective_date TEXT NOT NULL,     -- 2024-01-01
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE tax_ptkp (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  status_code TEXT NOT NULL,        -- e.g. 'TK/0', 'K/1', 'K/3'
  amount_idr INTEGER NOT NULL,      -- annual
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(status_code, effective_date)
);

CREATE TABLE prayer_method (            -- one row per method version, see section 8
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  method_name TEXT NOT NULL,
  fajr_angle REAL NOT NULL,
  isha_angle REAL NOT NULL,
  asr_factor INTEGER NOT NULL,      -- 1 = standard, 2 = Hanafi
  source_instrument TEXT NOT NULL,  -- labelled estimate, see section 8
  effective_date TEXT NOT NULL,
  notes TEXT
);

CREATE TABLE prayer_cache (             -- computed results, keyed by city and date
  city_code TEXT NOT NULL,          -- FK to wilayah.code (kabupaten/kota level)
  date TEXT NOT NULL,
  fajr TEXT NOT NULL, sunrise TEXT NOT NULL, dzuhur TEXT NOT NULL,
  ashr TEXT NOT NULL, maghrib TEXT NOT NULL, isha TEXT NOT NULL,
  method_id INTEGER NOT NULL,
  computed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (city_code, date)
);

CREATE TABLE plate_prefixes (
  prefix TEXT PRIMARY KEY,          -- e.g. "B", "D", "L"
  region_name TEXT NOT NULL,
  source_instrument TEXT NOT NULL,  -- flagged: no official .go.id list found, see RESEARCH.md
  effective_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE api_keys (                 -- paid tier, from day 46 only
  key_hash TEXT PRIMARY KEY,        -- sha-256 of the licence key, never the raw key
  polar_customer_id TEXT NOT NULL,
  tier TEXT NOT NULL,               -- 'free' | 'paid'
  rate_limit_per_minute INTEGER NOT NULL,
  status TEXT NOT NULL,             -- 'active' | 'revoked'
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_validated_at TEXT
);

CREATE TABLE rate_limits (              -- see section 6
  key_id TEXT NOT NULL,              -- key_hash, or a hashed IP for anonymous free calls
  window_start INTEGER NOT NULL,     -- unix time, floor'd to the minute
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key_id, window_start)
);

CREATE TABLE changelog (                -- exposed at /changelog.json
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset TEXT NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  summary TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

The NIK validator needs no table of its own: it is a regex over the 16-digit structure (`PP 40/2019` Pasal 31(1): province, kabupaten/kota, kecamatan, DDMMYY with +40 to the day for female, then a 4-digit sequence) cross-checked against `wilayah` for the first six digits, per `indonesia-data-mcp.md` section 1.

## 4. REST routes

Base `https://api.nusadata.dev`. All responses JSON, all include the record's `source_instrument` and `effective_date`.

| Method and path | Params | Response shape |
|---|---|---|
| `GET /v1/holidays` | `year` | `{ year, holidays: [{date, name, type, source_instrument, effective_date}] }` |
| `GET /v1/holidays/:date` | - | `{ date, is_holiday, name?, type? }` |
| `GET /v1/wages/ump` | `year`, `province_code?` | `{ year, ump: [{province_code, province_name, amount_idr, source_instrument, effective_date}] }` |
| `GET /v1/wages/umk` | `year`, `regency_code` | Same shape as UMP, or `404` if the regency is outside the starter set |
| `GET /v1/wilayah` | `level?`, `parent_code?` | `{ items: [{code, name, level, parent_code}] }` |
| `GET /v1/wilayah/:code` | - | `{ code, name, level, parent_code, source_instrument, effective_date }` |
| `GET /v1/postal-codes/:wilayah_code` | - | `{ wilayah_code, postal_codes: [string] }` |
| `GET /v1/postal-codes/reverse` | `code` | `{ postal_code, wilayah: [{code, name, level}] }` |
| `GET /v1/tax/pph21-ter` | `category`, `income_idr` | `{ category, income_idr, rate_percent, source_instrument, effective_date }` |
| `GET /v1/tax/ptkp` | `status` | `{ status, amount_idr, source_instrument, effective_date }` |
| `GET /v1/prayer-times` | `city_code`, `date` | `{ city_code, date, fajr, sunrise, dzuhur, ashr, maghrib, isha, method: "computed, not an official Kemenag feed" }` |
| `GET /v1/validate/nik` | `nik` | `{ nik, valid, province?, kabupaten?, birth_date?, sex? }` |
| `GET /v1/validate/plate` | `plate` | `{ plate, valid, region_name? }` |
| `GET /changelog.json` | - | `{ entries: [{dataset, source_instrument, effective_date, summary, recorded_at}] }` |
| `GET /health` | - | `{ status: "ok", version }` |
| `GET /v1/export/:dataset.csv` | paid tier only | full-table CSV, gated per section 7 |

## 5. MCP tools

One Worker, one handler per route; MCP tools are a 1:1 mirror registered on the `McpAgent` so REST and MCP never drift apart.

| Tool | Args | Returns |
|---|---|---|
| `get_holidays` | `year` | same as `GET /v1/holidays` |
| `check_holiday` | `date` | same as `GET /v1/holidays/:date` |
| `get_ump` | `year`, `province_code?` | same as `GET /v1/wages/ump` |
| `get_umk` | `year`, `regency_code` | same as `GET /v1/wages/umk` |
| `get_wilayah` | `level?`, `parent_code?`, `code?` | same as `GET /v1/wilayah` |
| `get_postal_code` | `wilayah_code` | same as `GET /v1/postal-codes/:wilayah_code` |
| `reverse_postal_code` | `postal_code` | same as `GET /v1/postal-codes/reverse` |
| `get_pph21_ter` | `category`, `income_idr` | same as `GET /v1/tax/pph21-ter` |
| `get_ptkp` | `status` | same as `GET /v1/tax/ptkp` |
| `get_prayer_times` | `city_code`, `date` | same as `GET /v1/prayer-times` |
| `validate_nik` | `nik` | same as `GET /v1/validate/nik` |
| `validate_plate` | `plate` | same as `GET /v1/validate/plate` |

## 6. Rate limit

Free tier: about 60 requests a minute (memo), keyed by a hashed client IP when no key is sent, or by `key_hash` when one is. The memo rules out Durable Objects in v1, so the counter lives in D1, not KV: a `rate_limits` row per `(key_id, window_start)` minute bucket, one read plus one upsert per request, old buckets deleted lazily on the next write for the same key. This fits inside D1's free daily budget (5 million row-reads, 100,000 row-writes a day, `developer-ai-products.md` section 2.3), which scales with traffic the same way the Workers 100,000-requests-a-day ceiling does. Paid-tier keys get a higher `rate_limit_per_minute` value read from `api_keys`. Exceeding the limit returns HTTP 429 with a `Retry-After` header.

## 7. API key check

No key required for the free tier; a key is optional there only to raise the limit slightly above the anonymous default if the operator wants that later. Paid-tier requests send `Authorization: Bearer <licence_key>`. The Worker hashes the key, checks `api_keys` for a cached `active` status less than 5 minutes old, and if stale or missing calls Polar's licence-key validation endpoint under `api.polar.sh/v1` with `increment_usage: true`, so the same call both authenticates and meters usage (`indonesia-data-mcp.md` section 5). The exact validation path needs confirming against Polar's own API reference when the paid tier is wired in week 5, since this research pass names the base URL and the mechanism, not the literal endpoint string. A failed or revoked key falls back to the free-tier limit rather than a hard error, so a lapsed subscription degrades instead of breaking a caller's integration.

## 8. Prayer time calculation method and tolerance test

Method: standard solar-position hisab, the same approach used by open-source libraries such as Adhan.js or PrayTimes: compute solar declination and the equation of time for the request date, derive solar noon and Dzuhur from longitude, then offset Subuh (fajr) and Isya (isha) by fixed twilight angles and Ashr by a shadow-length factor (`asr_factor` 1 standard, 2 Hanafi). `indonesia-data-mcp.md` section 1 confirms Kemenag's method traces to a 1994 hisab and rukyat guideline reached only through secondary sources, and that the live Kemenag API is email-gated, not self-serve; it does not give Kemenag's own twilight angle values. Until a primary source surfaces, `prayer_method` stores fajr angle 20 degrees and isha angle 18 degrees as a labelled estimate (the commonly published parameters for Indonesia in open-source libraries, not a sourced Kemenag figure), and every response is labelled `"computed, not an official Kemenag feed"` per the memo.

Tolerance test: pick one city (Jakarta) and one date, compare the computed time against the schedule published at bimasislam.kemenag.go.id/jadwalshalat, and assert each of the six times is within 2 minutes. The 2-minute figure is this planner's estimate, reasoned from the fact that hisab implementations using close but not identical parameters typically agree within one to a few minutes of each other; tighten or loosen it after the first real comparison is run.

## 9. Data pipeline scripts

All under `scripts/`, run with `tsx`, each writing its `source_instrument` and `effective_date` alongside the data it loads:

- `scripts/ingest-wilayah.ts`: pulls from cahyadsn/wilayah or emsifa/api-wilayah-indonesia (attributed), populates `wilayah` and `postal_codes`.
- `scripts/ingest-holidays.ts`: loads `data/holidays-<year>.json`, transcribed by hand from that year's SKB 3 Menteri PDF, into `holidays`.
- `scripts/ingest-ump.ts` and `scripts/ingest-umk.ts`: load `data/ump-<year>.json` and `data/umk-<year>-starter.json`, transcribed from Kemnaker guidance and provincial Kepgub figures, into `wages_ump` and `wages_umk`.
- `scripts/ingest-tax.ts`: loads `data/pmk-168-2023.json` into `tax_pph21_ter` and `tax_ptkp`.
- `scripts/ingest-plate-prefixes.ts`: loads `data/plate-prefixes.json` (flagged: commercial and blog compilations only, no official list, per `indonesia-data-mcp.md` section 1) into `plate_prefixes`.
- `scripts/check-freshness.ts`: the freshness check, section 10.
- `scripts/build-changelog.ts`: regenerates the `changelog` table and the static `/changelog.json` snapshot after any ingestion run.

## 10. Freshness check

Applies the memo's rule (fail when a dataset's effective year is older than the current year after its usual decree month) to the two datasets with a known month, and a softer watch to the two without one:

- Holidays: fail if today is after 31 October of year Y and no `holidays` row exists for year Y+1 (SKB decrees have arrived in September or October in the years checked).
- UMP: fail if today is after 31 January of year Y and no `wages_ump` row exists for year Y (2026's took effect 2026-01-01).
- Wilayah: no fixed month, since Kemendagri reissued its decree three times in 2025 alone; warn, do not fail, if the newest `effective_date` is more than 12 months old, and log the warning to `changelog` for manual review.
- Tax tables: no fixed month either; warn if `effective_date` is more than 24 months old, prompting a manual check of DJP's site.

`npm test` runs this script and fails the build only on the two hard-fail cases above.

## 11. Distribution and monetisation wiring

**Registry manifest.** A draft `server.json`, field names to confirm against the live schema at registry.modelcontextprotocol.io before running `mcp-publisher publish`, since this research pass did not fetch the schema file itself (`indonesia-data-mcp.md` section 4, schema dated 2025-12-11):

```json
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  "name": "io.github.a-data3/nusadata",
  "description": "Indonesian holidays, wages, wilayah and postal codes, tax tables, prayer times, and NIK and plate validators, as a remote MCP server and REST API.",
  "version": "1.0.0",
  "repository": { "url": "https://github.com/a-data3/nusadata", "source": "github" },
  "remotes": [
    { "type": "streamable-http", "url": "https://api.nusadata.dev/mcp" },
    { "type": "sse", "url": "https://api.nusadata.dev/sse" }
  ]
}
```

**Polar.sh wiring**, objects created in week 5 but not published before day 46: one product, "NusaData Pro," monthly, priced at the memo's Rp 49,000 example, with a licence-key benefit attached. On checkout, Polar issues the key through its own customer portal. The `increment_usage` call described in section 7 is enough metering for v1; Polar's fuller usage-meter and event system (Count, Sum, Min, max, average, Unique, per `indonesia-data-mcp.md` section 5) stays unused until a bulk-export or per-row billing model is wanted.

**x402 endpoint**, live only from day 76: one route, `GET /v1/x402/export/wilayah.csv`, separate from the Polar-gated `/v1/export/` path so the two rails never collide. No `X-PAYMENT` header returns HTTP 402 with the price (an illustrative $0.01 in USDC, chosen as a plausible single-call price, not a sourced figure), the asset, and the network. A valid header is verified and settled through a facilitator, Coinbase's own reference implementation first, tested against Base Sepolia (supported by Satoshi Facilitator per `indonesia-data-mcp.md` section 5) before any mainnet call. Settled USDC is later sold manually on a Bappebti-licensed exchange, Indodax or Tokocrypto, with the automatic 0.21% final tax withheld since 2025-08-01.

## 12. Harness

`npm test` from the repo root runs, in order: contract tests (one known-value assertion per REST route and MCP tool pair, for example a named holiday date, a named province's current-year UMP, a named postal code, a named PTKP amount, and the prayer-time tolerance test in section 8), the rate-limit test (61 requests in 60 seconds from one key, asserting the 61st returns 429), and `scripts/check-freshness.ts` (section 10). Contract and rate-limit tests run on `@cloudflare/vitest-pool-workers` so they execute against the real Workers runtime, not a Node shim. For the docs site only, a headless Chrome render at 375 and 1440 pixels checks the page has not broken, using the puppeteer-core tooling already on this machine. A change does not ship until all four checks pass.

## 13. Edge cases

- A postal code or wilayah code that does not exist returns `404`, not an empty `200`.
- A UMK request for a regency outside the starter set returns `404` with a message naming the starter set's scope, not a silent zero.
- A NIK that is well-formed but whose region digits do not match any `wilayah` row returns `valid: false` with a reason, not a crash.
- A prayer-time request for a `city_code` without cached coordinates falls back to the parent kabupaten's coordinates rather than failing outright.
- A revoked Polar key falls back to the free-tier limit (section 7), not a hard error.

## 14. Accessibility and mobile requirements

The API itself has no UI. The `nusadata.dev` docs site (Cloudflare Pages) follows the same baseline as every other project here: keyboard-navigable, sufficient colour contrast, readable at 375px width without horizontal scroll, and no information conveyed by colour alone (for example the changelog's dataset tags need a label, not just a colour swatch).

## 15. Design system reference

Query the UI/UX Pro Max skill before styling the docs site: `python .claude/skills/ui-ux-pro-max/scripts/search.py "developer docs api reference" --domain landing`, and again with `--domain typography` and `--domain color` before locking the palette and type choice. One accent colour, hairline borders, no one-side accent bars, no emoji icons, sentence-case labels, consistent with every other project's design rule.

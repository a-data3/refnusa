# NusaData research

Condensed from the portfolio's own research so a build session need not re-research. Full detail: `00 - Portfolio/portfolio/research/wave1/developer-ai-products.md`, `research/wave2/indonesia-data-mcp.md`, `research/wave1/payout-feasibility.md`. All dates as given in those files; most fetches are dated 2026-09-06.

## 1. Dataset sources

| Dataset | Source and latest instrument | Note |
|---|---|---|
| Holidays plus cuti bersama | SKB 3 Menteri No 1497, 2, 5/2025, signed 2025-09-19: 17 holidays plus 8 cuti bersama | - |
| UMP | Kepgub per Kemnaker guidance; 2026 effective 2026-01-01, range about Rp 2.3m to 5.7m a month (Kompas, 2026-01-09) | Range is press-only, not fetched from kemnaker.go.id |
| UMK | Kepgub per kabupaten/kota | No bulk national file found |
| Wilayah codes | Kemendagri; three different 2025 Kepmendagri numbers found (300.2.2-2430, -3128, -2138) | Decree reissued repeatedly, track number and date per snapshot |
| Postal codes | Community datasets join codes onto the Kemendagri wilayah table | No Pos Indonesia bulk file found, provenance unconfirmed |
| Tax tables (PPh 21 TER, PTKP) | PP 58/2023 introduced TER, PMK 168/2023 implements it, effective 2024-01-01 | Strongest primary access of any dataset here |
| Prayer times | Kemenag Ditjen Bimas Islam; method traces to a 1994 hisab and rukyat guideline (secondary sources) | Real API is email-gated, not self-serve |
| NIK structure | PP 40/2019 Pasal 31(1): AABBCCDDMMYY (+40 to date for female) plus a 4-digit sequence | Validator is coupled to the wilayah table |
| Plate prefixes | Korlantas Polri issues | No official machine-readable list found, only commercial or blog compilations |

All ten trace to a public government instrument under UU 14/2008; the real risk found is staleness, not reuse rights (`indonesia-data-mcp.md` section 1).

## 2. Open GitHub repos (GitHub API check, 2026-09-06)

| Repo | Stars | Last push | Covers |
|---|---|---|---|
| cahyadsn/wilayah | 1,290 | 2026-09-04 | Full wilayah plus island codes, most active |
| emsifa/api-wilayah-indonesia | 739 | 2026-09-05 | Wilayah REST API, 10 open issues |
| kresnasatya/api-harilibur | 236 | 2026-01-01 | Holiday JSON API |
| cahyadsn/wilayah_kodepos | 40 | 2026-07-17 | Postal codes joined to 83,762 rows |
| guangrei/APIHariLibur_V2 | 49 | 2026-08-15 | Holiday API from Google Calendar |
| ilramdhan/holidayApi | 8 | 2026-03-11 | Holiday API with OpenAPI docs |
| thesuhu/jadwal-shalat-kemenag | 1 | 2023-03-23 | Stale prayer-time scraper |

Wilayah data is crowded and actively maintained; prayer-time and postal-code data are thinnest and stalest, where a maintained server adds the most (`indonesia-data-mcp.md` section 1).

## 3. Incumbents

| Incumbent | Pricing | Coverage |
|---|---|---|
| apiindonesia.id (fetched 2026-09-06) | Free 1,000 req/month at 10 req/sec; Pro IDR 49,000/month = 50,000 credits; Business IDR 149,000/month = 250,000 credits; Custom from IDR 500,000 | 23+ products incl. wilayah, prayer times, holidays; no UMP/UMK, tax tables, or NIK/plate validators |
| api.co.id (search snippet only, not independently fetched) | Starter Rp 19,000 = 5,000 hits; Pro Rp 49,000 = 25,000 hits; Business Rp 99,000 = 100,000 hits; All-Access Rp 300,000/month | 2 endpoints free forever: Holidays, Prayer Schedule |

Free floor: cahyadsn/wilayah (1,290 stars) and emsifa/api-wilayah-indonesia (739 stars) are the real competition for region data, both updated within 48 hours of the 2026-09-06 check (`indonesia-data-mcp.md` section 2).

## 4. MCP servers found

| Server | Scope | Stars | Last push | Overlap with NusaData |
|---|---|---|---|---|
| ilhamfp/pasal | Legal and regulation search | 273 | 2026-03-01 | None directly, proves the ceiling |
| suryast/indonesia-gov-apis | 50+ gov APIs and MCP servers | 165 | 2026-09-05 | Adjacent |
| Monstarx Indonesia MCP (Glama) | Weather, quakes, addresses, postal codes, prayer schedules, gold prices | Not shown | About 9 days before check | Direct: postal codes and prayer times |
| suryast/indonesia-civic-stack | 14 gov sources, 46 tools | 6 | 2026-08-11 | Adjacent |
| Rasyidarfan/bps-webapi-mcp | BPS statistics | 1 | 2026-03-26 | None |

No incumbent bundles all six NusaData datasets. Wages and tax tables have zero MCP wrappers found anywhere (`indonesia-data-mcp.md` sections 2 to 5).

## 5. Cloudflare mechanics

Agents SDK `McpAgent`; MCP went fully stateless in the 2026-07-28 spec revision, `createMcpHandler` serves Streamable HTTP at `/mcp`, `/sse` kept for older clients, no Durable Object needed for read-only lookups. Auth: OAuth 2.1 with PKCE is the standard connector flow; Claude also has a beta static bearer header, but a live issue (anthropics/claude-ai-mcp #112) shows its UI sometimes exposes only an OAuth client id/secret field. ChatGPT-side bearer-versus-OAuth support was not confirmed this pass, test directly before launch (`indonesia-data-mcp.md` section 3).

Free-tier ceilings: Workers 100,000 requests/day; D1 5,000,000 row-reads and 100,000 row-writes/day, 5GB storage; KV 100,000 reads and 1,000 writes/day (`developer-ai-products.md` section 2.3). The dataset is small (postal codes alone about 83,762 rows), so D1's headroom is wide against plausible year-one traffic.

## 6. Registries and directories

Official registry (registry.modelcontextprotocol.io): submit through `mcp-publisher` against a `server.json` manifest (schema dated 2025-12-11), proving namespace ownership via GitHub login or a DNS TXT record. Directory sizes, self-reported, accessed 2026-09, not cross-verified: PulseMCP 11,840+; Smithery 7,000+; Glama 21,000 to 81,811; mcp.so 19,700 to 20,222+. Individual submission steps for each were not independently fetched this pass, a real gap; check each site's own form rather than assume automatic propagation timing (`indonesia-data-mcp.md` section 4).

## 7. Monetisation mechanics

Polar.sh acts as merchant of record; its API (`api.polar.sh/v1`) exposes products, checkouts, licence keys and usage meters behind bearer organisation tokens. Licence-key validation supports `increment_usage`, so one call both validates and meters. Fee is about 5% plus 50 cents a transaction per a competitor's review, unverified against Polar's own pricing page (`developer-ai-products.md` section 2.5). RapidAPI: flat 25% cut effective 2025-11-15, PayPal only, about 2% PayPal fee capped near $20, paid 4 to 6 weeks after the monthly charge; roughly 72 to 73 cents of each billed dollar reaches the provider (`developer-ai-products.md` section 2.1). Zyla: 80% to the provider, PayPal, paid only after 60 days with 95% or higher uptime and no disputes (section 2.2).

x402 facilitators active in 2026: Coinbase's own (Base, Polygon, Arbitrum, World, Solana); PayAI (largest by share, 13.78% of total x402 transactions); Daydreams.Systems; Satoshi Facilitator (includes Base Sepolia testnet). No facilitator has a direct Indonesia settlement path; the realistic route is USDC on Base sold on a Bappebti-licensed exchange (Indodax or Tokocrypto), with a 0.21% final income tax automatically withheld since 2025-08-01 (`indonesia-data-mcp.md` section 5).

MCP adoption is a power law: a 163-server ranking shows combined weekly downloads of about 2,256,524 but a median of only 1,663 a week; the top server (Chrome DevTools MCP) alone gets about 1,563,379 a week (`developer-ai-products.md` section 2.6).

## 8. Payout feasibility

| Platform | Usable | Payout route | Fee |
|---|---|---|---|
| Polar.sh | Yes | Stripe Connect Express; Indonesia named explicitly | Merchant of record handles tax |
| RapidAPI | Yes | PayPal only | 25% marketplace cut before payout |
| Cloudflare (Pages/Workers) | Yes | No card required | Allowed for commercial use, no restriction found |

Source: `payout-feasibility.md` sections 3.2, 3.3 and 3.10, accessed 2026-09-06.

## 9. Demand signals

emsifa/api-wilayah-indonesia (739 stars) carries 10 open issues, itself a live-demand signal independent of any agent framing. The IndonesiAPIs R package (CRAN) wraps Indonesia holiday and minimum-wage data for the R and data-science crowd, evidence the need is recognised outside the JS and PHP ecosystem, though it leans on Nager.Date and is unlikely to carry cuti bersama. HR/payroll and e-commerce use cases are not evidenced by a named forum thread; they are inferred from the incumbents' own positioning around UMP/UMK, tax tables and wilayah/postal data as payroll and checkout inputs. Demand specifically from AI agents, as opposed to human developers, is not yet evidenced beyond adjacent Indonesia-data MCP servers at single-digit-to-low-hundreds stars (`indonesia-data-mcp.md` section 6).

## 10. Sources

- apiindonesia.id, fetched 2026-09-06
- RapidAPI Payouts and Finance docs, updated 2025-11-06
- Cloudflare Workers Pricing, 2026-08-28
- Polar.sh Supported Countries docs, 2026-09
- `indonesia-data-mcp.md` (wave 2 deep dive) and its own `sources-indonesia-data-mcp.csv`, 2026-09-06
- `developer-ai-products.md` (wave 1), sources listed in its section 7, 2025-08 to 2026-09
- `payout-feasibility.md` (wave 1), sources [1] to [51], accessed 2026-09-06

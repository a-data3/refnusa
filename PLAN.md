# Refnusa plan

## 1. Mandate and targets

This project does not carry the portfolio's usual mandate of about USD 100 net by month 3 and USD 1,000 a month by month 12. The CEO memo sets no such target here, and both research passes back that call: no Indonesia-specific MCP server is known to charge (memo; `research/wave2/indonesia-data-mcp.md` section 2), and MCP downloads concentrate in a handful of vendor-official servers, a 163-server ranking showing a median of only 1,663 calls a week against the top server's roughly 1,563,379 a week (`research/wave1/developer-ai-products.md` section 2.6).

Instead, the mandate for the first 90 days is a pass or fail instrumentation programme, unchanged from the memo:

| Window | Action | Pass | Fail signal |
|---|---|---|---|
| Day 0 to 14 | Build and ship the free MCP server and REST twin; publish to the official MCP registry, then submit to Smithery and Glama by hand | Live and listed | - |
| Day 15 to 45 | Instrument Workers analytics (real, non-test calls) and directory star and install counts | 500 or more real MCP calls a week, or 50 or more repo stars, by day 45 | Single-digit weekly calls, no stars beyond testers |
| Day 46 to 75 | Turn on the Polar.sh paid tier; list the REST twin on RapidAPI and Zyla | One or more paying keys by day 75 | Zero paying keys despite a live, indexed listing; re-examine pricing and positioning, do not abandon |
| Day 76 to 90 | Turn on the x402 endpoint on one route | Any single successful stablecoin payment | Zero payments reads as too early, not as failure, given no Indonesian x402-agent ecosystem was found |

Day 90 decision: the project graduates from experimental to a funded, targeted effort (at which point the standard USD 100 and USD 1,000 mandate can be considered) if at least one of the three thresholds passes. If all three read zero, the project moves to maintenance (the yearly data calendar in section 6 continues, no new build hours) and further effort shifts to the portfolio's reserve list: the Cloudflare Workers, D1 and Hono starter kit or the Polar-funded micro dev tool, both of which scored higher on speed and ceiling in the wave 1 scoring (46 and 43 against this candidate's 42, `developer-ai-products.md` section 4).

Honest trajectory: on the evidence gathered, the most likely first paying key is a human developer buying the REST tier through Polar.sh, RapidAPI or Zyla, not an agent calling the MCP tools (memo; `indonesia-data-mcp.md` section 5). What would change this: a directory or registry feature sending a burst of real developers to the listing, or an HR or payroll tool adopting it as a dependency, either of which would show up as a step change in Workers analytics, not a slow climb.

## 2. Hard rules

- The free tier stays uncapped and rate-limited only, about 60 requests a minute, for as long as the project runs (memo).
- No data value ships without its source decree or regulation and effective date in the same D1 row (memo; `PRODUCT-SPEC.md` section 3).
- No Durable Objects and no OAuth in v1; bearer header only until an instrument justifies more (memo).
- No scraping any site and no bank codes until a source is found, in v1 (memo). The operator lifted the old limit "no full national UMK" on 2026-10-12: a full national UMK dataset is now allowed. The other rules in this section stay.
- The Polar.sh paid tier does not turn on before day 46; the x402 endpoint does not turn on before day 76 (memo).
- No ad spend (memo).

## 3. The niche

The problem: agents and apps touching Indonesian payroll, HR, e-commerce and scheduling need reference data that changes by decree, and today that means combining several paid or unmaintained free sources with no shared freshness guarantee (memo). Who has it: developers building AI agents for the Indonesian market, and HR, payroll and e-commerce teams (memo).

Evidence, condensed from `RESEARCH.md`:

- Two incumbents already charge for pieces of this data: apiindonesia.id at Rp 49,000 to 149,000 a month, api.co.id at Rp 19,000 to 300,000 a month (`indonesia-data-mcp.md` section 2, fetched 2026-09-06).
- Free GitHub repos rebuild pieces of it repeatedly and stay active: cahyadsn/wilayah at 1,290 stars pushed 2026-09-04, emsifa/api-wilayah-indonesia at 739 stars pushed 2026-09-05 with 10 open issues (`indonesia-data-mcp.md` sections 1 and 6, GitHub API check 2026-09-06).
- No MCP server bundles the full set; the ceiling found for an Indonesia-specific MCP server is 273 stars (ilhamfp/pasal, pushed 2026-03-01), and none was found charging successfully. Wages and tax tables specifically have zero MCP wrappers found anywhere (`indonesia-data-mcp.md` sections 2 and 5).
- The underlying data changes on a predictable but scattered calendar: the SKB 3 Menteri holiday decree is reissued yearly (2025's was signed 2025-09-19), Kemendagri reissued its wilayah decree three separate times in 2025, UMP resets every January, and PMK 168/2023 reset the PPh 21 method in 2024 (`indonesia-data-mcp.md` section 1).

## 4. The solution

One Cloudflare Worker (TypeScript, Hono for REST, the Cloudflare Agents SDK for MCP) backed by one D1 database, serving six v1 datasets as both a remote MCP server (`/mcp` Streamable HTTP, `/sse` for older clients) and a REST twin, with every record carrying its source decree or regulation and effective date (memo).

Why it beats incumbents: freshness is machine-readable and visible in a changelog and per-record source and date fields, not a marketing claim; the free tier is uncapped and only rate-limited, wider than both incumbents' 1,000 to 5,000 a month caps, and affordable because the dataset is small against Cloudflare's free ceiling (Workers 100,000 requests a day, D1 5 million row-reads a day, the largest table, postal codes, about 83,762 rows; `developer-ai-products.md` section 2.3; `indonesia-data-mcp.md` section 3); it covers wages and tax tables nobody else has wrapped into an API or MCP server; and it ships as both MCP and REST from one codebase, so it can use the new registry and directory channels and the established RapidAPI and Zyla marketplaces at once (memo; `indonesia-data-mcp.md` section 2).

Deliberately left out, unchanged from the memo: scraping any site; bank codes until a source is found; full national UMK, only a starter set for the largest regencies; anything needing Durable Objects or OAuth in v1.

## 5. Business model and pricing, unit math

Free tier: every endpoint, no monthly cap, about 60 requests a minute, funded by Cloudflare's free headroom (memo).

Paid tier, live from day 46: a Polar.sh licence key priced inside the Rp 19,000 to 149,000 a month band both incumbents already clear, for example Rp 49,000 a month, about USD 4 by the memo's own conversion (memo). Benefits: a higher rate limit, bulk export, an update webhook (memo).

Unit math to the portfolio's standard USD 100 and USD 1,000 marks, shown for reference only since section 1 explains this project is not held to them:

| Channel | Fee structure (sourced) | Net per key at Rp 49,000 (~USD 4) | Keys needed for USD 100 net a month | Keys needed for USD 1,000 net a month |
|---|---|---|---|---|
| Polar.sh direct | About 5% plus 50 cents a transaction, from a competitor's review, unverified against Polar's own pricing page (`developer-ai-products.md` section 2.5) | About USD 3.30 | About 31 | About 303 |
| RapidAPI | Flat 25% cut plus about 2% PayPal fee; about 72 to 73 cents of each billed dollar reaches the provider (`developer-ai-products.md` section 2.1) | About USD 2.90 | About 35 | About 345 |
| Zyla | 80% to the provider, paid only after 60 days with 95% or higher uptime and no disputes (`developer-ai-products.md` section 2.2) | About USD 3.20 | About 32 | About 313 |

No case study in either research pass shows an Indonesia-specific data API or MCP server reaching this volume; this table is arithmetic on the memo's own price example, not a forecast, and is why FINANCIALS.md models a much smaller expected case.

x402 experiment, from day 76: one narrow endpoint, a per-call USDC micropayment through an existing facilitator (Coinbase's own, PayAI, Daydreams.Systems or Satoshi Facilitator, all live on Base or Solana in 2026), off-ramped through a Bappebti-licensed exchange, Indodax or Tokocrypto, with the automatic 0.21% final income tax withheld since 2025-08-01 (memo; `indonesia-data-mcp.md` section 5).

## 6. Build phases

Weeks 1 to 4 follow the deep dive's two-week build table, spread across four weeks with buffer:

- Week 1: Worker scaffold (Hono plus the Agents SDK), D1 schema for all six datasets with source and effective-date columns (`PRODUCT-SPEC.md` section 3); ingest wilayah and postal codes, adapted from cahyadsn/wilayah or emsifa/api-wilayah-indonesia with attribution, and the current year's SKB holiday list with its decree number as a field. Done: a known holiday date and a known postal code both pass their contract tests.
- Week 2: UMP for all 38 provinces plus a starter UMK set for the largest regencies; PPh 21 TER and PTKP tables from PMK 168/2023; the NIK validator cross-checked against the wilayah table; a dated plate-prefix table. Done: a known province's current-year UMP and a known PTKP amount both pass.
- Week 3: the independent prayer-time hisab calculation, documented as such (`PRODUCT-SPEC.md` section 8); the `McpAgent`, stateless Streamable HTTP at `/mcp` and `/sse`, the same handlers as REST; the free-tier rate limit; the API-key header check stubbed but unbilled. Done: a computed prayer time matches a published table within tolerance and every REST route has an MCP tool twin.
- Week 4: the `server.json` manifest published through `mcp-publisher` to the official registry, then submitted by hand to Smithery and Glama; `api.refnusa.dev` and the `refnusa.dev` docs site live on Cloudflare Pages with the OpenAPI file and MCP connection instructions for Claude and ChatGPT. Done: the server is live and listed and the harness (`PRODUCT-SPEC.md` section 12) is green.
- Week 5, start of the day 15 to 45 window: Polar.sh product, licence-key and usage-meter objects wired but unpublished; submissions to PulseMCP and mcp.so; the weekly KPI pull (section 8) starts.
- Week 6: first full week of instrumentation reading; the first status-log entry with real numbers; no new features unless a bug blocks an instrument from being read.

Month by month to month 12:

- Month 2 (day 29 to 45): finish the window; at day 45, write the pass or fail read into the status log with the actual numbers, whatever they are.
- Month 3 early (day 46 to 75): turn on the Polar.sh paid tier, list the REST twin on RapidAPI and Zyla. Done: the key is purchasable and both listings are live.
- Month 3 late (day 76 to 90): turn on the x402 endpoint on one route, tested on Base Sepolia before going live. At day 90, read all three thresholds together and write the graduate-or-maintain decision into the status log.
- Months 4 to 12: if graduated, add the standard portfolio cadence (weekly KPI review, monthly build phase) on top of the calendar below; if maintaining, only the calendar below continues and no new features ship.

Yearly data calendar, the ongoing maintenance backbone from month 4 onward regardless of the day-90 result:

| When | Action | Why |
|---|---|---|
| Every September or October | Re-run the holiday ingestion script against that year's SKB 3 Menteri decree | The 2025 decree (SKB 1497, 2, 5) was signed 2025-09-19; this is the recurring window |
| Every December | Re-run the UMP ingestion script against Kemnaker's guidance and the provincial Kepgub figures for next year | 2026's UMP took effect 2026-01-01; governors publish in December |
| On each Kemendagri wilayah reissue | Re-run the wilayah and postal ingestion script, bump the effective-date column, record the new Kepmendagri number | Kemendagri reissued this decree three times in 2025 alone; no fixed month, so this is watched, not scheduled |
| On each new PMK covering PPh 21 or PTKP | Re-run the tax-table ingestion script | PMK 168/2023 was the last reset, effective 2024-01-01; DJP issues these on its own schedule |

## 7. Distribution plan by channel

Registries and directories first, then marketplaces, then content, no ads (memo):

- The official MCP registry (registry.modelcontextprotocol.io) through `mcp-publisher` and `server.json`, namespace proven through GitHub login or a DNS TXT record on refnusa.dev, then manual submissions to Smithery, Glama, PulseMCP and mcp.so, since individual submission steps for each were not confirmed in research and propagation from the official registry is not guaranteed on any fixed timeline (`indonesia-data-mcp.md` section 4).
- RapidAPI and Zyla listings for the REST twin, from day 46, riding existing marketplace traffic (memo).
- One Dev.to article and one Show HN post once the server is stable, plus drafted replies in Indonesian developer communities after the operator approves the persona's accounts. Full copy in `GTM.md`.
- Search and AI answers (SEO and AEO), adopted 2026-09-24 at the operator's word: `docs/superpowers/plans/2026-09-24-refnusa-seo-aeo.md`. Conversions (real MCP `tools/call` and REST calls) decide, not impressions. Phase A (Tasks 1 to 4): the brief and log, the MCP method and tool named in the app log, the connect line at the top of the page, target-query research. Phase B (Tasks 5 to 12), whole after the domain purchase: the domain switch, opening the domain to search, Search Console and Bing (operator), the baseline, mentions on other sites, one page and the four-pass checkup, one change at a time, and the weekly loop folded into section 8. Free tools only.

First-week launch checklist (week 4): domain live, docs site live with the OpenAPI file, `server.json` published, GitHub repo public with an attributed data-sources file, Smithery and Glama submissions in, Cloudflare Web Analytics and Workers analytics both recording.

## 8. KPIs and the weekly review ritual

Weekly, pull these five into the status log:

- Real, non-test MCP calls a week, from Workers analytics (day-45 threshold: 500 or more).
- Repo and directory stars, GitHub plus Smithery, Glama, PulseMCP and mcp.so (day-45 alternate threshold: 50 or more).
- Paying Polar.sh keys (day-75 threshold: one or more).
- x402 successful payments (day-90 threshold: one or more).
- Freshness check status from the harness, checked every session.

From Phase B week 1 of the search plan (section 7), add Search Console clicks and impressions for the target queries and Bing AI citations beside the five, as context: they never count as a win without more calls.

Ritual: on the first session of each week, pull the five numbers, add one line to the status log below, and check the date against section 1's table to confirm which gate applies.

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Staleness, data goes out of date after a decree changes | Decree number stored per record, the freshness check in the harness, the yearly data calendar in section 6 |
| Incumbents (apiindonesia.id, api.co.id, the high-star free GitHub repos) already serve pieces of this data | Cover wages and tax tables nobody else wraps; keep the free tier uncapped; lead with the MCP form incumbents lack |
| Client auth churn, Claude and ChatGPT may diverge on bearer versus OAuth | Bearer header first, OAuth only if an instrument justifies the work; ChatGPT support is untested and flagged in `indonesia-data-mcp.md` section 3 |
| Marketplace fees erode the paid tier, RapidAPI 25%, Zyla paid only after 60 days at 95% uptime | Polar.sh direct is the primary paid rail; RapidAPI and Zyla are traffic add-ons, not the main channel |

Contradiction to record: the memo prices the paid tier at "Rp 49,000 a month or USD 4," but section 5's unit math shows about 31 to 35 paying keys are needed to clear even the portfolio's usual USD 100 a month mark at that price after fees, and roughly 300 to 345 keys for USD 1,000. No case study in either research pass shows an Indonesia-specific data API or MCP server at that volume; the best comparable ceiling found is ilhamfp/pasal at 273 GitHub stars, which counts stars, not paying customers (`indonesia-data-mcp.md` sections 2 and 5). This is not a reason to change the memo's price or product decisions, which stand as written; it is why the memo itself declines to set the standard mandate here and gates everything on the section 1 instrumentation read instead.

Second point: the "500 or more real MCP calls a week" threshold is demanding against the evidence. The median MCP server in a 163-server ranking gets 1,663 calls a week, but that ranking is dominated by vendor-official servers, and no Indonesia-specific server's call volume was found at all (`developer-ai-products.md` section 2.6). Read the 50-or-more-stars alternate threshold as the more likely of the two day-45 passes, and do not read one slow week as failure.

## 10. Status log

Newest first.

- 2026-10-12: deployed abe2951 to https://refnusa.dev: four new datasets (bpjs_rates 20 rows, bank_codes 105, fuel_prices 3, passport_fees 20, each with REST route and MCP tool), national UMK 123 of 514 kabupaten/kota, UMP Maluku Utara (82) for 29 of 38. Deploy review clean, 126 tests pass, six figures spot-checked against saved sources; IndexNow 200, TiadaKesan 200 after.
- 2026-10-11: UMP 2026 for Gorontalo (75) added from SK Gubernur No.434/34/XII/2025 (commit 1b8c748); UMP coverage is 28 of 38, deployed to https://refnusa.dev with the changelog and sitemap (92028b5), IndexNow answered 200.
- 2026-09-25 morning: IndexNow on, at the operator's word through the maintenance session. The key file is `https://refnusa.dev/b47cb41bdceefa41d1212d515ea837c4.txt` (build 0362f7e). Every deploy now waits until that file is served, then POSTs the sitemap URLs to api.indexnow.org, the KettleHour pattern. The first ping answered HTTP 202 for https://refnusa.dev/. The kit selftest checks the key file holds exactly the key. TiadaKesan 200 before and after.
- 2026-09-25 morning: `https://refnusa.dev/sitemap.xml` live (build dc1d666), at the operator's request through the maintenance session after Search Console, now under the operator's own Google account, could not fetch it. One URL, the home page, with `lastmod` set to the page's real last change (2026-09-24T22:59:34+07:00, commit d304c11). `robots.txt` names the sitemap. A test keeps `lastmod` from falling behind commits to the page's own files and data. Search Console and Bing moved to the operator's account; Bing imported the property from Search Console. No IndexNow in this project. Harness 97 of 97; TiadaKesan 200 before and after.
- 2026-09-25 00:10 WIB: build 2df001d live on https://refnusa.dev. Search Console verified for refnusa.dev under the project Google account, home page indexing requested; Bing Webmaster Tools waits for the operator to accept Microsoft's updated terms on the persona account. Search plan Task 4 (`seo/queries.md`: "cek nik api" most winnable; "api hari libur nasional 2026" wants a supporting page later) and Task 9 drafts (`GTM.md` sections 3 and 4) done. The four items deferred from the final review shipped: OpenAPI parameters and request bodies built from the route table, HEAD answers, the source on invalid-plate answers, MCP protocolVersion negotiation. Harness 95 of 95; TiadaKesan 200 before and after.
- 2026-09-24 23:05 WIB: live at https://refnusa.dev (build 9e01588). The operator bought refnusa.dev at Sav.com; the main session set its DNS in the operator's Chrome and switched the deploy: one Let's Encrypt certificate for refnusa.dev, www and the sslip name, www and sslip answering 301. The kit now rewrites `PUBLIC_ORIGIN` on a hostname change (it only warned before, so `/openapi.json` named the sslip host for 15 minutes) and checks `/openapi.json` after every deploy. Search plan Phase A deployed: the brief and log in `seo/`, `mcp=<method> tool=<name>` in the app log (never arguments), the connect line at the top of the page; Task 6 made the domain indexable (`robots.txt`, noindex gone). Harness 83 of 83. TiadaKesan 200 before and after both deploys.
- 2026-09-24 22:40 WIB: search and AI answers plan adopted at the operator's word (`docs/superpowers/plans/2026-09-24-refnusa-seo-aeo.md`), from the X Article "How to automate SEO with Opus 5.5" by @EXM7777. Drafted by the main session, reviewed and rewritten into Tasks 1 to 12 by the Fable planner (it hit its session limit before committing; the main session committed its version unchanged). Conversions decide, not impressions; free tools only; nothing published without the operator's yes. The operator bought refnusa.dev at Sav.com the same evening.
- 2026-09-24 18:50 WIB: build 93e935d live. The page is reworked into a reference manual (top app bar, navigation drawer, endpoint rows with cURL, JavaScript and Python tabs and real responses from the database, copy buttons, coverage meters, light and dark themes, IBM Plex only) against the three references the operator named: UI/UX Pro Max, 21st.dev and Material 3. Three `dataset-scout` runs brought UMP 2026 to 27 of 38 provinces and the UMK starter set to 9 of 10 kabupaten/kota; the rest have no official page that shows the decree number with the figure. Harness: 81 tests, all pass. CSP now allows only the site's own script. TiadaKesan answered 200 before and after the deploy. Nothing listed or published; day 0 not started.
- 2026-09-24 11:00 WIB: live at https://refnusa.43-156-92-70.sslip.io (build feda0be), on the shared VPS instead of Cloudflare at the operator's word (2026-09-23). Built overnight with the Superpowers method: the Fable planner wrote the VPS design delta, the gazette design and Task 1; the main session wrote Tasks 2 to 10 and ran the loop; Sonnet implementers; Opus final review. Harness: 73 tests, 72 pass, 1 skips (UMK has no data yet). Loaded: holidays 2026 and 2027, 91,599 wilayah and 83,762 postal codes, TER and PTKP, prayer times for 514 kabupaten/kota (within 1 minute of Kemenag's Jakarta schedule on six dates), 57 plate prefixes, the NIK validator; UMP 2026 partial (19 of 38 provinces); UMK not loaded. The final review's one Critical finding (a request path that crashed the API process) is fixed and deployed; the crash probe now answers 404. TiadaKesan answered 200 before and after each of the three deploys. Nothing listed or published; day 0 not started. Two usage-limit stops overnight; a pause from 07:32 to 10:09 at the operator's word. Details in `REPORT.md`.
- 2026-09-06: planner wrote the full document set (`WORKBOOK.md`, `PLAN.md`, `RESEARCH.md`, `PRODUCT-SPEC.md`, `GTM.md`, `FINANCIALS.md`, `OPERATOR-ACTIONS.md`, `.claude/NOTES.md`) from the CEO memo and the wave 1 and wave 2 research. No code, no accounts, no domain yet. Day 0 of the 90-day clock has not started.

## 11. Next actions

- Brand and domain done: Refnusa, and refnusa.dev bought by the operator at Sav.com on 2026-09-24, live and indexable at https://refnusa.dev since 23:02 WIB, with www and the sslip name redirecting (`WORKBOOK.md` section 3).
- Operator, next: Search Console and Bing Webmaster Tools for refnusa.dev (`OPERATOR-ACTIONS.md` step 2a); paste the TXT value in chat and the assistant adds it at Sav. Then the Zoho mailbox for bayu@refnusa.dev (step 3).
- After the operator approves the listing: create the public code repo with fresh history under the persona, publish `server.json` to the MCP registry, submit to Smithery and Glama. That day is day 0 of `PLAN.md` section 1.
- Data, next build (`dataset-scout`, one run at a time): UMP 2026 for the 11 missing provinces (13, 15, 61, 71, 75, 76, 81, 82, 93, 95, 96; Papua Pegunungan may not have set one), the decree number for Kota Makassar's UMK, the Isya angle and ihtiyat from an official Kemenag document.
- Search and AI answers (`docs/superpowers/plans/2026-09-24-refnusa-seo-aeo.md`): Phase A is Tasks 1 to 4 (brief and log, the MCP method and tool in the app log, the connect line at the top of the page, target-query research); Phase B is Tasks 5 to 12, run whole now that refnusa.dev is bought (operator, 2026-09-24).
- Do not turn on Polar.sh pricing or the x402 endpoint ahead of their day-46 and day-76 gates, even if the code is ready sooner.

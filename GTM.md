# Refnusa go to market

Brand, domain and persona are fixed by the memo, not open candidates: Refnusa, refnusa.dev (Cloudflare Registrar), persona Bayu Santoso, developer, bayu@refnusa.dev on a Zoho free organisation, disclosed as the maker on every listing and post.

## 1. Registries and directories

| Where | Requirement | When |
|---|---|---|
| Official MCP registry (registry.modelcontextprotocol.io) | `server.json` manifest (schema dated 2025-12-11); namespace ownership via GitHub login (`io.github.a-data3`) or a DNS TXT record on refnusa.dev; submit with the `mcp-publisher` CLI | Week 4 |
| Smithery | Manual submission, hosted remote server; about 7,000+ listed (self-reported, 2026-09) | Week 4 |
| Glama | Manual submission; largest directory checked, 21,000 to 81,811 listed (self-reported, daily updates) | Week 4 |
| PulseMCP | Manual submission; about 11,840+ listed (hand-reviewed daily) | Week 5 |
| mcp.so | Manual submission; about 19,700 to 20,222+ listed (community-submitted) | Week 5 |

Individual submission steps for the last four were not confirmed by direct fetch in research (`indonesia-data-mcp.md` section 4); check each site's own form at build time rather than assume the official registry auto-propagates on a fixed schedule.

## 2. RapidAPI and Zyla listings

Both list the REST twin only, from day 46, never the MCP side:

- RapidAPI: provider account with PayPal payout, flat 25% marketplace cut effective 2025-11-15, PayPal fee about 2% capped near $20 on top, paid 4 to 6 weeks after the monthly charge (`developer-ai-products.md` section 2.1). Category: Data or Location, matching the platform's 500,000+ developer, 350B+ calls/month scale (same source).
- Zyla: provider account with PayPal payout, 80% revenue share to the provider, paid only after 60 days with 95% or higher uptime that month and no disputes or refunds (`developer-ai-products.md` section 2.2). Any working API is accepted at signup.
- Shared listing copy: title "Refnusa, Indonesian holidays, wages, regions, tax tables and prayer times"; description covers the six datasets and the per-record source and effective date; pricing mirrors the Polar tier, Rp 49,000 a month (about USD 4, the memo's own figure).

## 3. Dev.to article draft

Working title unchanged from the plan. Publish after week 4, once the server is live and listed
(section 1); the operator approves this draft before anything is posted. Facts checked against
`https://refnusa.dev/v1/datasets`, read 2026-09-24 (`seo/queries.md` Task 4 for the query research
behind the headings).

---

**Title:** A free MCP server for Indonesian holidays, wages and tax tables

*Indonesia: holidays, wages, regions, postal codes, tax, prayer, NIK/plate checks*

Disclosure: Refnusa, and this article, were built and written with AI assistance under my
direction. I am Bayu Santoso; I picked the sources, checked every figure against its decree, and
reviewed the result before it shipped.

### What is Refnusa?

Public holidays, minimum wages, region and postal codes, tax tables, prayer times, and NIK and
plate checks for Indonesia, over REST and MCP, every record sourced. It runs free at
`https://refnusa.dev`: REST under `/v1/`, MCP at `/mcp`, no account, API key or payment on either
surface.

### What gap does it fill?

No MCP server bundles Indonesian holidays, wages and tax tables in one place, and the REST
alternatives split the same ground across several paid products. apiindonesia.id charges once its
3,000 free credits run out and api.co.id resells Dukcapil lookups per check, both proof that
developers already pay for pieces of this data. Refnusa bundles nine datasets behind one free REST
and MCP surface, and names the decree behind every value instead of making an accuracy claim.

### What does Refnusa cover, and how complete is it?

Nine datasets, read from `/v1/datasets` today:

- Public holidays and cuti bersama: 2026 and 2027 loaded, from that year's SKB 3 Menteri decree.
- Minimum wages, UMP: 27 of 38 provinces for 2026, each figure from its own governor's decree.
- Minimum wages, UMK: a starter set of 9 of 10 large industrial regencies and cities for 2026; the
  full national UMK table is out of scope for version 1.
- Administrative regions: 91,599 regions, province down to kelurahan, from Kepmendagri No
  300.2.2-2138 Tahun 2025 via the open cahyadsn/wilayah dataset.
- Postal codes: 83,762 kelurahan and desa, matched against the wilayah table.
- PPh 21 TER tax brackets: 125 monthly brackets across categories A, B and C, per PP 58/2023.
- PTKP non-taxable income: 12 taxpayer statuses, per PMK 101/PMK.010/2016.
- Prayer times: 514 kabupaten/kota, computed by a documented hisab method; disclosed as computed,
  not an official Kemenag feed.
- Vehicle plate prefixes: 57 prefixes, per Perpol 7/2021.

A dataset that is not fully loaded says so in its own `status` and `note` fields on `/v1/datasets`;
nothing here is rounded up.

### How do I get Indonesia's 2026 public holidays as JSON?

```
curl "https://refnusa.dev/v1/holidays?year=2026"
```

That returns every libur nasional and cuti bersama date for 2026, each with the SKB 3 Menteri
decree it comes from. If you have searched api hari libur nasional 2026 and found a paid platform,
a scraped calendar page or a static GitHub file, this is the same kind of data, live and
queryable, for free.

### How do I connect Refnusa to Claude or another MCP client?

```
claude mcp add --transport http refnusa https://refnusa.dev/mcp
```

That is the whole setup: no API key, no OAuth step. Refnusa is a remote MCP server over Streamable
HTTP at `/mcp`, with twelve tools covering all nine datasets. Any client that speaks Streamable
HTTP can add the same URL; the command above is Claude Code's version of it.

### How do I call Refnusa without MCP, over plain REST?

```
curl "https://refnusa.dev/v1/wilayah?level=provinsi"
```

Every MCP tool has a matching REST route under `/v1/`, documented at `/openapi.json`. Responses
are JSON, no key required, and the free tier allows 60 requests a minute per client.

### How do I check if a NIK is structurally valid?

```
curl -X POST https://refnusa.dev/v1/validate/nik -H 'content-type: application/json' -d '{"nik":"3171010101900001"}'
```

This is Refnusa's answer to cek nik api: it checks the 16-digit structure and looks up the region
digits against the wilayah table, and names the province, kabupaten/kota and kecamatan the digits
point to. It never checks or stores identity against Dukcapil, and the NIK itself never reaches a
log line. Real identity verification is a different, regulated product; Refnusa does not attempt
it.

### How do I know if the data is still fresh?

Read `/changelog.json`. Every entry names the dataset, the source instrument, the effective date
and a summary, newest first. Refnusa is not a one-time snapshot; when a decree reissues, the
changelog is where that shows up first.

### What does Refnusa not do, and how do I report a problem?

It does not verify identity, does not cover the full national UMK table yet, and does not claim an
official Kemenag feed for prayer times. The first 90 days are an honest instrumentation window,
not a funded roadmap: the project only grows into one if real MCP traffic, a paying key or an x402
payment shows up by day 90. Until then, file an issue at <public repo URL, created on listing day> or
reply in the comments; every report gets read.

---

## 4. Show HN post draft

Post after the Dev.to article, once at least one full week of the day 15 to 45 instrumentation
window has real traffic to reference honestly if asked in the comments. Plain paragraphs, no
markdown headings: Show HN text does not render them.

---

**Title:** Show HN: Refnusa, free MCP server and REST API for Indonesian holidays, wages, tax
tables

**Body:**

Refnusa is a free REST API and MCP server for Indonesian reference data, for developers building
AI agents and for HR, payroll and e-commerce apps: public holidays and cuti bersama, minimum
wages, region and postal codes, income tax tables, prayer times, and NIK and plate checks. Every
record names its source instrument and effective date, so freshness is verifiable, not a marketing
claim. It is live at https://refnusa.dev, no account or API key needed on either surface.

Why I built it. I kept hitting the same wall building agents for the Indonesian market: holiday
calendars, wage tables and tax brackets each live in a different half-finished GitHub repo or
behind a paid platform (apiindonesia.id, api.co.id), and nothing serves them over MCP at all.
Refnusa bundles nine datasets behind one free REST and MCP surface, with the source decree
attached to every value instead of a claim about accuracy.

The stack. A single Node 24 process, no framework, reading a read-only SQLite file built at deploy
time. The MCP endpoint is a hand-rolled Streamable HTTP JSON-RPC handler, tested against the
official MCP SDK's own client; one route table drives both the REST paths and the MCP tools so
they cannot drift apart.

What's free. Everything, for now: 60 requests a minute per client, no key, no signup. There is no
paid tier live yet; if usage justifies one later it will be a separate, clearly marked tier, not a
change to what is documented today.

Coverage today, from /v1/datasets: holidays for 2026 and 2027; UMP minimum wages for 27 of 38
provinces; a starter UMK set for 9 of 10 large regencies and cities; 91,599 administrative regions
and 83,762 postal codes; PPh 21 TER and PTKP tax tables; prayer times for 514 kabupaten/kota,
computed and disclosed as such, not an official Kemenag feed; and vehicle plate prefixes for 57
codes.

Docs and source: https://refnusa.dev and <public repo URL, created on listing day>. Built and run with AI
assistance under my direction; happy to answer anything about the sourcing or the design in the
comments.

---

## 5. Community rules

Same as every project: ten helpful, link-free replies for every one reply carrying a link; disclose the maker whenever linking; drafts are written first and posted only after the operator approves them in chat. Target communities: Indonesian developer spaces on Telegram, Discord and Threads (memo), plus Hacker News and Dev.to comments for the English-language technical audience. No fake reviews, votes or sockpuppets.

## 6. Content calendar, first three months

- Month 1: Dev.to article, Show HN post, all registry and directory submissions above.
- Month 2: no new content; instrumentation reading only (`PLAN.md` day 15 to 45 window); one changelog update if any dataset's decree reissues in this window.
- Month 3: if the day-45 read passed, a short follow-up post announcing the paid tier and the RapidAPI and Zyla listings; if it did not pass, no promotional content, only the scheduled data-calendar updates (`PLAN.md` section 6).

## 7. Metrics that say it is working

Mirrors `PLAN.md` section 8: real MCP calls a week (target 500 or more by day 45), directory and repo stars (target 50 or more by day 45), Dev.to views and reactions and Show HN upvotes and comments (directional only, not a pass or fail gate), paying Polar keys (target one or more by day 75), x402 payments (target one or more by day 90). Nothing here is promoted with ad spend; every channel above is either free listing, free posting, or a revenue-share marketplace.

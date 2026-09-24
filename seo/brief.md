# Refnusa SEO and AEO brief

Source plan: `docs/superpowers/plans/2026-09-24-refnusa-seo-aeo.md`. This brief holds the facts every
later listing and page change reuses, so no two channels say the product differently.

## What Refnusa is and who it is for

Refnusa is a free REST API and MCP server for Indonesian reference data. It is for developers
building AI agents for the Indonesian market, and for HR, payroll and e-commerce apps that need
reference data for Indonesia. Every record names the decree or regulation it comes from and the
date that instrument took effect.

## Conversion table and global constraints

Copied from the plan, not paraphrased.

### What counts as a conversion

| Signal | Where it is read | Counts |
|---|---|---|
| A `tools/call` on `/mcp` | App log (`journalctl -u refnusa-api`), Task 2 | Primary. The day 15 to 45 instrument: 500 or more real calls a week (PLAN.md section 1) |
| A REST call to `/v1/*`, per dataset | nginx access log (path only) | Secondary |
| A paying Polar.sh key | Polar.sh | From day 46 |
| Page views, impressions, average position, AI citations | Search Console, Bing | Context only, never a win by themselves |

The app log carries no IP address by design, so the `tools/call` count cannot exclude the
operator's own calls. The nginx access log does carry the address, so the existing `POST /mcp`
count excluding the operator's address (WORKBOOK section 3) stays the cross-check. Tests run
locally; any manual call against production is noted in `seo/log.md` the same day.

### Global constraints

- Repo root `D:\!! Claude\MONEY MAKING\06 - Refnusa\refnusa`; Git Bash path
  `/d/!! Claude/MONEY MAKING/06 - Refnusa/refnusa`. Work on `master`. Commit with
  `git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit`. Implementers never
  push.
- Free tier only. No account, password, payment or verification code is ever entered by an agent;
  the operator does those.
- No NIK, request body, JSON-RPC argument, query string or IP address in any log line. A
  client-supplied string never reaches the log: only names the server already knows are logged.
- The temporary host `refnusa.43-156-92-70.sslip.io` stays noindex through Phase A. Only the
  bought domain is ever opened to search (Task 6).
- Nothing is published, listed, submitted to a search engine or posted without the operator's yes
  in chat. Drafts are fine.
- One page and one change at a time. A change is judged after at least two weeks, on search and
  conversions together: more calls with a flat ranking is a win; a higher ranking with no extra
  calls is a miss. Smaller swings are ignored. Instructions stay frozen while a test runs.
- Every claim in `seo/` carries the URL it came from and the date it was read; missing data is
  written as missing, never estimated.
- The plan is domain-agnostic: `<domain>` is whatever the operator buys. Nothing here changes if
  it is refnusa.com, refnusa.dev or another name.
- Copy rules from WORKBOOK section 2: sentence-case labels, no em dashes as clause glue, no filler
  adverbs, no emoji. Deploys only from a clean export with the kit, TiadaKesan checked before and
  after.

## Canonical name and descriptions

Every later listing (`package.json`, `server.json`, the public README, Smithery, Glama, PulseMCP,
mcp.so, the Dev.to article) reuses these three unchanged.

**Name:** Refnusa

**One-liner (80 characters or fewer):**
Indonesia: holidays, wages, regions, postal codes, tax, prayer, NIK/plate checks

**About 160 characters, for `<meta name="description">`:**
Public holidays, minimum wages, region and postal codes, tax tables, prayer times, and NIK and
plate checks for Indonesia, over REST and MCP, every record sourced.

**About 400 characters, for listings with room:**
Refnusa is a free REST API and MCP server for Indonesian reference data, for developers building
AI agents and for HR, payroll and e-commerce apps: public holidays and cuti bersama, minimum
wages, region and postal codes, income tax tables, prayer times, and NIK and plate checks. Every
record names its source instrument and effective date, so freshness is verifiable, not a
marketing claim.

All three name the six datasets in the same order: holidays, minimum wages, region and postal
codes, tax tables, prayer times, NIK and plate checks. The one-liner compresses tax tables to
"tax" and prayer times to "prayer" to fit 80 characters; the other two spell both out in full.

**Wording the current texts disagree on:** `package.json`'s `description` field says "Every
record names its source instrument and effective date"; the page's current
`<meta name="description">` says "Every record names the instrument it comes from." Picked:
"source instrument and effective date", the exact field names the API and the MCP `instructions()`
text already use (`server/routes.mjs`, `server/server.mjs`). The 400-character description spells
this out in full; the shorter two use "sourced" as its short form. Task 3 sets the page's
`<meta name="description">` to the 160-character version above, since it differs from the page's
current one (it adds NIK and plate checks, missing from the current text).

## Weekly count commands

Run from Git Bash on the operator's machine.

```bash
ssh -i ~/.ssh/playgroundserver_ed25519 ubuntu@43.156.92.70 'sudo journalctl -u refnusa-api --since "7 days ago" -o cat | grep -c "mcp=tools/call"'
ssh -i ~/.ssh/playgroundserver_ed25519 ubuntu@43.156.92.70 'sudo journalctl -u refnusa-api --since "7 days ago" -o cat | grep -o "tool=[a-z_]*" | sort | uniq -c | sort -rn'
ssh -i ~/.ssh/playgroundserver_ed25519 ubuntu@43.156.92.70 'sudo sh -c "zcat -f /var/log/nginx/refnusa-access.log* | grep -c \"POST /mcp \""'
```

The third is the cross-check over the rotated nginx files, not an exact seven days. To exclude
the operator's own calls, pipe it through `grep -v "^<address> "` with the address the operator
gives in chat; the address is never written into the repo.

## Search Console caveats

Source: the X Article "How to automate SEO with Opus 5.5 (Full Course)" by @EXM7777, read
2026-09-24, https://x.com/EXM7777/status/2102758425386172842.

- Search Console's numbers land 2 to 3 days late, so today's data is always missing: https://x.com/EXM7777/status/2102758425386172842
- The report drops rows when a view breaks data down by page and query at once: https://x.com/EXM7777/status/2102758425386172842
- AI Overview appearances can make the average position shown for a query look better than reality: https://x.com/EXM7777/status/2102758425386172842

## Judging a change and the log entry

A change is judged after at least two weeks, on search and conversions together: more calls with
a flat ranking is a win; a higher ranking with no extra calls is a miss. Smaller swings are
ignored.

Every entry in `seo/log.md` records: date, page, exact change, commit hash, deploy time, who
asked.

## Target queries

Six target queries, who ranks for each today, and what Refnusa covers better or lacks: `seo/queries.md`.

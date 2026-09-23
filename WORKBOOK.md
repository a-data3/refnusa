# Refnusa workbook

Session-start map. Read this file first, then `PLAN.md`'s status log (newest entry first).

## 1. The product

Refnusa is a Cloudflare Worker that serves Indonesian reference data (public holidays and cuti bersama, provincial and starter regency minimum wages, administrative region and postal codes, income tax tables, computed prayer times, and NIK and plate validators) to two audiences from one D1 database: AI agents over the Model Context Protocol at `/mcp` and `/sse`, and human developers over a REST API twin. Every record carries the decree or regulation it comes from and the date it took effect, so freshness, not feature count, is what separates it from the two Indonesian incumbents (apiindonesia.id, api.co.id) and the loose set of single-purpose GitHub repos developers currently combine. The product carries no fixed revenue target. The memo (`memos/06-refnusa.md` in the portfolio repo) sets a 90-day pass or fail instrumentation plan instead (`PLAN.md` section 1). It graduates to a funded, targeted effort only if real MCP traffic, a paying Polar.sh key, or an x402 payment shows up by day 90.

## 2. Shared rules

From the portfolio root (`D:\!! Claude\MONEY MAKING\README.md`), unchanged here:

- Free tier only; the one paid item is the refnusa.dev domain.
- Nothing binds to the operator's identity. Persona: Bayu Santoso, bayu@refnusa.dev. The operator's own email is a recovery address only. Any post linking the product discloses the AI build.
- The assistant never creates accounts, enters passwords or payment details, or wipes anything; the operator does those (`OPERATOR-ACTIONS.md`).
- Listings and articles go out after the operator agrees; community replies are drafted first, posted only after approval, ten link-free for every one with a link.
- Source of truth is the private repo `a-data3/refnusa`; secrets go in `_local_state`, never in the repo.
- Main session runs on Claude Opus. Agents run on Sonnet, except the `planner` (Fable 5.1, operator's request 2026-09-23) and the `final-reviewer` (Opus). Agents run only when the operator asks. Roster in section 8.
- Design and copy: one accent colour, hairline borders, no emoji icons, sentence-case labels, no em dashes as clause glue, no filler adverbs. UI/UX Pro Max and ponytail are mandatory for every visual or build decision (section 8).
- Every change ships through the harness (`PRODUCT-SPEC.md` section 12), then deploy, live check, dated status line in `PLAN.md`.
- Reporting says what shipped, what the instruments show, what needs the operator's hand, nothing a rule already answers.
- The Tencent VPS and the live n8n business are never touched.

Project-specific: never state a figure not traceable to a named decree, regulation or open dataset with its own attribution. The three instrumentation windows (day 15 to 45, 46 to 75, 76 to 90) are hard gates: the Polar.sh paid tier does not turn on before day 46 and x402 does not turn on before day 76, even if the code is ready earlier.

## 3. Where everything lives

- Repo: `D:\!! Claude\MONEY MAKING\06 - Refnusa\refnusa` (private GitHub repo `a-data3/refnusa`, created by the operator).
- Local state: `D:\!! Claude\MONEY MAKING\06 - Refnusa\_local_state` for the wrangler token, Polar token, RapidAPI and Zyla keys, and the exchange API key if x402 runs. Never committed.
- Live URL: none yet. Planned: `api.refnusa.dev` (Worker custom domain, REST plus `/mcp` and `/sse`) and `refnusa.dev` (Cloudflare Pages docs site).
- Deploy command: `wrangler deploy` from the repo root once `wrangler.toml`, the D1 binding and the domain exist (`PRODUCT-SPEC.md` section 3).
- Domain: refnusa.dev, Cloudflare Registrar (`OPERATOR-ACTIONS.md` item 1). Mailbox: bayu@refnusa.dev, Zoho Mail free org, plus a hello@ alias.
- Analytics: Cloudflare Web Analytics on the docs site; Workers analytics for REST and MCP call counts, the primary source for the day 15 to 45 instrument.
- Accounts: Cloudflare (Workers, D1, Pages, Registrar, one account), Polar.sh (shared with project 03 ChatNook), RapidAPI provider, Zyla provider, Zoho Mail, GitHub (`a-data3`), the MCP registry namespace (`io.github.a-data3` or a DNS TXT record on refnusa.dev), and, only if the x402 window is reached, a Bappebti-licensed exchange account (Indodax or Tokocrypto) for the off-ramp.
- Docs: `WORKBOOK.md` (this file), `PLAN.md`, `RESEARCH.md`, `PRODUCT-SPEC.md`, `GTM.md`, `FINANCIALS.md`, `OPERATOR-ACTIONS.md`, `.claude/NOTES.md`.

## 4. Session checklist

- Start: read this file, then `PLAN.md`'s status log, and work out which instrumentation window (`PLAN.md` section 1) applies by calendar day.
- After any change: run `npm test` (`PRODUCT-SPEC.md` section 12); if a dataset file changed, confirm the freshness check passes and the source and effective-date columns are filled in; if the docs site changed, query UI/UX Pro Max before styling it.
- Before ending: deploy with `wrangler deploy`, check `api.refnusa.dev/health`, add a dated line to `PLAN.md`'s status log, and record the current instrumentation numbers if the window is active.

## 5. Recurring routines

- Build runs: only when the operator asks, through the `planner` (section 8). No crons of this project's own; portfolio routines live in the root `ROUTINES.md`.
- Daily, once community accounts exist and the operator has approved them: draft, not post, replies in Indonesian developer communities, ten link-free for every one with a link.
- Weekly: pull Workers analytics and directory star counts into `PLAN.md`'s KPI table (section 8).
- September or October each year: re-run the holiday ingestion script against that year's SKB 3 Menteri decree.
- December each year: re-run the UMP ingestion script against Kemnaker's guidance and the provincial Kepgub figures.
- On every Kemendagri wilayah reissue (three happened in 2025 alone): re-run the wilayah and postal ingestion script and bump the effective-date column.
- On every new PMK covering PPh 21 or PTKP: re-run the tax-table ingestion script.

## 6. Current state, dated

2026-09-06: planning stage. This document set is being written by the planner agent from the CEO memo and the wave 1 and wave 2 research. No code, no D1 database, no domain, no accounts exist yet. The 90-day instrumentation clock has not started. Day 0 is the day the free MCP and REST tier goes live and is listed in the official MCP registry.

## 7. What done looks like for the next month

By day 30: the Worker serves all six v1 datasets over REST and MCP on `api.refnusa.dev`, each record carries its source and effective date, the harness passes, the project is listed in the official MCP registry plus Smithery and Glama, Cloudflare Web Analytics and Workers analytics are both recording, and `PLAN.md`'s status log shows at least two weeks of real, non-test traffic numbers inside the day 15 to 45 window.

## 8. Agents and models

Since 2026-09-23 builds follow the Superpowers method (https://github.com/obra/superpowers), copied in part to `.claude/superpowers/`. Full roster and the mapping to Superpowers in `.claude/NOTES.md`.

- `planner` (Fable 5.1): writes the design delta and the plan, then runs subagent-driven development as the controller and reports its rulings.
- `implementer` (Sonnet, Opus for fix rounds 4 and 5): one plan task at a time, test first, commits, never pushes.
- `task-reviewer` (Sonnet): spec and quality verdict after every task, scoped re-review after every fix.
- `final-reviewer` (Opus): whole-branch review before the push.
- `scout` (Sonnet): source decrees and datasets for the data files, documents saved to `_local_state`.
- `reviewer` (Sonnet): page, copy and design review with renders.
- `fixer` (Sonnet): maintenance and bug fixing once live.
- Mandatory in every build session: the ponytail plugin (`/ponytail`, `/ponytail-review`) for the simplest workable solution on every decision, and the UI/UX Pro Max skill for the docs site and any other visual surface, queried with `python .claude/skills/ui-ux-pro-max/scripts/search.py "<terms>" --domain <ux|style|typography|color|landing|icons|motion|chart|product>`.

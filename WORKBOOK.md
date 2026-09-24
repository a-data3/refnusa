# Refnusa workbook

Session-start map. Read this file first, then `PLAN.md`'s status log (newest entry first).

## 1. The product

Refnusa is a Node service on the shared VPS `playgroundserver` (moved from the planned Cloudflare Worker on 2026-09-23 at the operator's word) that serves Indonesian reference data (public holidays and cuti bersama, provincial and starter regency minimum wages, administrative region and postal codes, income tax tables, computed prayer times, and NIK and plate validators) to two audiences from one SQLite database: AI agents over the Model Context Protocol at `/mcp`, and human developers over a REST API twin. Every record carries the decree or regulation it comes from and the date it took effect, so freshness, not feature count, is what separates it from the two Indonesian incumbents (apiindonesia.id, api.co.id) and the loose set of single-purpose GitHub repos developers currently combine. The product carries no fixed revenue target. The memo (`memos/06-refnusa.md` in the portfolio repo) sets a 90-day pass or fail instrumentation plan instead (`PLAN.md` section 1). It graduates to a funded, targeted effort only if real MCP traffic, a paying Polar.sh key, or an x402 payment shows up by day 90.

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
- Local state: `D:\!! Claude\MONEY MAKING\06 - Refnusa\_local_state`, holding `sources/` (every decree, dataset dump and page the data files cite) and any future keys. Never committed.
- Live URL: `https://refnusa.dev` since 2026-09-24 22:47 WIB, indexable since 23:02 (`robots.txt` allows all; the 404 page stays noindex). `www.refnusa.dev` and the old temporary host `refnusa.43-156-92-70.sslip.io` answer 301 to it. REST under `/v1/`, MCP at `/mcp` (Streamable HTTP, 12 tools), plus `/health`, `/v1/datasets`, `/openapi.json`, `/changelog.json`, `/robots.txt`.
- Hosting: Node 24 service `refnusa-api` on 127.0.0.1:8788 (user `refnusa`, `/opt/refnusa`, env `/etc/refnusa/env`), static page in `/var/www/refnusa/site`, nginx site `/etc/nginx/sites-available/refnusa` enabled as `zz-refnusa`. TiadaKesan runs on the same box and is never touched. Every nginx or certbot step takes `/var/lock/playgroundserver-deploy.lock`, shared with the KitAjar and Cellfolk kits.
- Deploy command: `REDIRECT_HOSTS=www.refnusa.dev,refnusa.43-156-92-70.sslip.io bash deploy/vps/deploy.sh deploy refnusa.dev` from a `git archive HEAD` export (the kit refuses a dirty tree). Pass the same `REDIRECT_HOSTS` every time: a name left out stops being served. `check`, `rollback` and the settings are in `deploy/vps/README.md`. SSH key `~/.ssh/playgroundserver_ed25519`.
- Domain: `refnusa.dev`, bought by the operator at Sav.com on 2026-09-24 (renews USD 12.68 a year, auto-renew on, WHOIS privacy on). DNS at Sav: A `@` and A `www` to 43.156.92.70, proxy off. Certificate from Let's Encrypt for refnusa.dev, www and the sslip name, to 2026-12-23, renewed by certbot. Details in `OPERATOR-ACTIONS.md` step 1.
- Analytics: the nginx access log `/var/log/nginx/refnusa-access.log` (paths without query strings) until a counter exists; the day 15 to 45 instrument counts `POST /mcp` lines a week, excluding the operator's own address.
- Accounts: none needed for hosting since the 2026-09-23 build moved to the VPS. Later, per `OPERATOR-ACTIONS.md`: Zoho Mail on the domain, Polar.sh (shared with ChatNook), RapidAPI and Zyla providers, the MCP registry namespace, and only if the x402 window is reached, a Bappebti-licensed exchange account.
- Docs: `WORKBOOK.md` (this file), `PLAN.md`, `REPORT.md`, `RESEARCH.md`, `PRODUCT-SPEC.md` (with the VPS delta in `docs/superpowers/specs/2026-09-23-vps-build-design.md`), `GTM.md`, `FINANCIALS.md`, `OPERATOR-ACTIONS.md`, `.claude/NOTES.md`.

## 4. Session checklist

- Start: read this file, then `PLAN.md`'s status log and `REPORT.md`, and work out which instrumentation window (`PLAN.md` section 1) applies by calendar day.
- After any change: run `npm test` (83 tests: REST and MCP contracts, rate limit, freshness, renders of the page at 375, 1024 and 1440 plus 1440 dark in the installed Chrome, contrast in both themes, the deploy kit selftest). If a data file changed, confirm its rows carry `source_instrument`, `effective_date` and `source_url`. If the page changed, query UI/UX Pro Max first and look at `build/renders/`.
- Before ending: commit, deploy with the kit from a clean tree, check `https://refnusa.dev/health` and TiadaKesan's `/api/health`, add a dated line to `PLAN.md`'s status log, and record the instrumentation numbers if a window is active.

## 5. Recurring routines

- Build runs: only when the operator asks, through the `planner` (section 8). No crons of this project's own; portfolio routines live in the root `ROUTINES.md`.
- Daily, once community accounts exist and the operator has approved them: draft, not post, replies in Indonesian developer communities, ten link-free for every one with a link.
- Weekly, once the listing is live: count `POST /mcp` and REST lines in the nginx access log and pull directory star counts into `PLAN.md`'s KPI table (section 8).
- September or October each year: re-run the holiday ingestion script against that year's SKB 3 Menteri decree.
- December each year: re-run the UMP ingestion script against Kemnaker's guidance and the provincial Kepgub figures.
- On every Kemendagri wilayah reissue (three happened in 2025 alone): re-run the wilayah and postal ingestion script and bump the effective-date column.
- On every new PMK covering PPh 21 or PTKP: re-run the tax-table ingestion script.

## 6. Current state, dated

2026-09-24 23:05: live at `https://refnusa.dev` (build 9e01588), indexable, sslip and www redirecting. The search plan's Phase A is deployed (brief and log in `seo/`, the MCP method and tool in the app log, the connect line at the top of the page); Phase B runs from here, with Search Console and Bing waiting on the operator (`OPERATOR-ACTIONS.md` step 2a). Handoff and next steps in `PROGRESS.md`.

2026-09-24 18:50: live build 93e935d, the reworked reference-manual page, UMP 27 of 38 and UMK 9 of 10. Brand decided, domain pending. Handoff and next steps in `PROGRESS.md`.

2026-09-24: live at `https://refnusa.43-156-92-70.sslip.io` (build feda0be). Loaded: holidays 2026 and 2027 (SKB 3 Menteri), 91,599 wilayah codes and 83,762 postal codes (cahyadsn, MIT), PPh 21 TER and PTKP (PP 58/2023, PMK 101/PMK.010/2016), computed prayer times for 514 kabupaten/kota (within 1 minute of Kemenag's Jakarta schedule), 57 plate prefixes (Perpol 7/2021), the NIK validator (PP 40/2019 Pasal 31 ayat 1). Partial: UMP 2026, 19 of 38 provinces. Not loaded: UMK. Nothing listed or published; day 0 of the 90-day clock waits for the operator's brand, domain and listing decisions (`REPORT.md`).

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

# Refnusa progress, 2026-09-24 23:10 WIB (overnight run)

This is the handoff for the next session, or for after a context compaction. Read it first, then
`WORKBOOK.md`, then `REPORT.md`. The build history and every ruling are in three places:

- `docs/superpowers/ledgers/2026-09-23-refnusa-build-night.md`
- `docs/superpowers/ledgers/2026-09-24-refnusa-ui-rework.md`
- `.superpowers/sdd/2026-09-24-seo-aeo/` (git-ignored)

## Where things stand

- **Live:** https://refnusa.dev, build `9e01588`, indexable since 23:02 WIB. `www.refnusa.dev` and
  `refnusa.43-156-92-70.sslip.io` answer 301 to it. The Let's Encrypt certificate covers all three
  names and runs to 2026-12-23. TiadaKesan answered 200 before and after every deploy.
- **Domain:** the operator bought refnusa.dev at Sav.com on 2026-09-24. DNS at Sav: A `@` and A
  `www` to 43.156.92.70, with the proxy off (`OPERATOR-ACTIONS.md` step 1).
- **Deploy:** run this from a `git archive HEAD` export:

  ```bash
  REDIRECT_HOSTS=www.refnusa.dev,refnusa.43-156-92-70.sslip.io bash deploy/vps/deploy.sh deploy refnusa.dev
  ```

  Pass the same `REDIRECT_HOSTS` every time.
- **Search plan** (`docs/superpowers/plans/2026-09-24-refnusa-seo-aeo.md`, operator's words: "run
  it partially, and execute it whole after domain purchased"):

  | Task | State |
  |---|---|
  | 1, brief and log (`seo/`) | Done |
  | 2, MCP method and tool in the app log | Done |
  | 3, connect line at the top of the page | Done |
  | 5, domain switch | Done |
  | 6, domain indexable, `robots.txt` | Done |
  | 4, target queries (`seo/queries.md`) | Scout running at 23:10 |
  | 7, Search Console and Bing | Waiting on the operator, `OPERATOR-ACTIONS.md` step 2a |
  | 8, baseline | After Task 7 shows data |
  | 9, listing drafts in `GTM.md` | Next implementer run |
  | 9, listing itself | Only on the operator's yes |
  | 10 to 12 | Gated on search data |

## Overnight work queue (the operator said "Push the project further!")

Done overnight:
- Search plan Tasks 4 (`seo/queries.md`) and 9 (drafts in `GTM.md`).
- The four items deferred from the final review, live in build `2df001d`.
- Search Console verified, with indexing requested for the home page.
- `README.md` rewritten for developers (`aa42636`).

Open:
1. `dataset-scout`, UMP group A (13, 15, 61, 71, 75, 76), ran 03:35 to 03:45. It added no rows,
   and `npm test` passed 95 of 95. Leads for the window:
   - **75 Gorontalo:** "SK Gubernur No.434/34/XII/2025" and Rp3.405.144 are each confirmed, but on
     two separate berita.gorontaloprov.go.id pages.

     Ruling: add the row only if the decree page itself says the decree sets the 2026 UMP. Cite
     both URLs in `note` and the decree page in `source_url`. Why: both are official statements
     about the same instrument, and a province issues one UMP decree a year. Cost if wrong: a
     figure paired with the wrong decree number.
   - **61 Kalimantan Barat:** try sudahi.nakertrans.kalbarprov.go.id/upah-minimum and
     data.kalbarprov.go.id.
   - **71 Sulawesi Utara:** try data.sulutprov.go.id, satudata.sulutprov.go.id and
     opendata.sulutprov.go.id; they timed out.
   - **13 Sumatera Barat:** the press cites Kepgub 562-851-2025 at Rp3.182.955, but no official page
     confirms it yet.
   - **15 Jambi and 76 Sulawesi Barat:** nothing new.
   - **Kemnaker:** satudata.kemnaker.go.id has no UMP table.
2. From the 06:01 parallel window. Refnusa pauses agents from 03:45 until then to spare the usage
   limit it shares with KitAjar and Cellfolk.
   - UMP group B (81, 82, 93, 95, 96);
   - the decree number for Makassar's UMK (73.71);
   - an official Kemenag source for the Isya angle and ihtiyat;
   - a `server.json` draft for the MCP registry. It is a draft only; publishing waits for the
     operator's yes.
3. Bing Webmaster Tools: waits for the operator to accept Microsoft's updated terms on the
   persona account (the prompt is open in the operator's Chrome).
4. The 07:47 wrap-up and the 08:15 hard stop.

## Operator constraints in force (2026-09-24)

- **One agent at a time on Refnusa.** KitAjar and Cellfolk run 2 each; the operator told them so
  through this session at 22:35.
- **From 06:00 to 08:15 WIB on 2026-09-25, as many agents as needed** (operator, 2026-09-24 23:50, applies once, relayed to KitAjar and Cellfolk, each told to note it in memory and delete it after 08:15). Before 06:00, one agent at a time on Refnusa.
- **Hard stop: all progress stops at 08:15 WIB on 2026-09-25** (operator, 2026-09-24 23:15; relayed
  to KitAjar and Cellfolk). Start nothing that cannot finish by then.
- **Timers** (session-only, set at the operator's request):
  - 03:33: a one-shot wakes Cellfolk and KitAjar and resumes Refnusa;
  - :23 every hour: a watchdog resumes after a usage-limit stop, and deletes itself from 08:15;
  - 06:01: the parallel window opens (dispatch parallel agents for what remains);
  - 07:47: wrap-up (commit, docs, push);
  - 08:15: hard stop (stop agents, delete the crons, tell the two sessions to stop, final status).
- **Models:** agents run on Sonnet with the model passed explicitly, and the planner on Fable 5.1.
- **Deploys:** only with a green harness and from a clean export. Never touch TiadaKesan. Take the
  shared lock `/var/lock/playgroundserver-deploy.lock`; the nginx link is `zz-refnusa`.
- **Operator-only actions:** no accounts, passwords, payments, listings or publishing without the
  operator's word. The repo stays private. Remote shell writes outside the deploy kit need the
  operator's approval, so config fixes go through the kit.

## 2026-10-12 deploy

- Shipped abe2951 to https://refnusa.dev (clean `git archive` export, kit ended "deploy finished", IndexNow 200, TiadaKesan 200 after).
- New datasets, each with a REST route and an MCP tool: `bpjs_rates` (`/v1/bpjs-rates`, 20 rows, 15 current), `bank_codes` (`/v1/bank-codes`, 105, OJK head-office list June 2026), `fuel_prices` (`/v1/fuel-prices`, 3), `passport_fees` (`/v1/passport-fees`, 20, PP 45/2024).
- `wages_umk` now national: 123 of 514 kabupaten/kota; `wages_ump` 29 of 38 with Maluku Utara (82). The "starter set" wording is gone; PLAN section 3 records the operator lifting the full-national-UMK limit.
- Open gaps: Kota Medan UMK has no primary source yet; NTB UMP (52) is served from decree 683, but whether 683 is the UMP or the UMK decree is unconfirmed (the NTB site was down); NTB UMK not loaded; Babel UMP decree number 684 vs 654 unresolved (handwritten digit); the 2026 JP wage cap is not served (BPJS pages disagree, no decree); non-subsidised fuel (Pertamax and others) left out; PP 45/2024 has no 48-page or 24-page passport split, so none is served.
- Review notes, not blockers: the bank_codes loader does not check the effective_date format; the 1440 render shows a repeat from 16384 px, a full-page capture limit, not a layout fault.

## 2026-10-11

- UMP Gorontalo (75) added (1b8c748); changelog and sitemap 92028b5; deployed, `wages_ump` row_count 28.
- Still missing, press sources only: UMP 61, 71, 13, 15, 76, 81, 82, 93, 95, 96; UMK Kota Makassar.
- Kemenag Isya and ihtiyat values stay labelled estimates: no official document was found online.
- `server.json` draft is at a06a2da; the steps are in `docs/listing/mcp-registry.md`.

## 2026-10-09 build cycle (no build)

- Live check: https://refnusa.dev/ and /health answered 200; `npm test` 97 of 97 pass.
- Referer field in the nginx log: not added. `deploy/vps/deploy.sh` refuses any `log_format refnusa` that logs the referer (privacy design), so it needs the operator's ruling first.
- UMP Gorontalo (75): berita.gorontaloprov.go.id returned 502 and no search engine was reachable from the shell, so the decree page could not be read; no row added.
- Everything left needs the operator (listing yes, Bing terms) or a working source page. Nothing invented.

## 2026-10-12 night gather (Haiku only, the operator's rule)

Scouts now gather on Haiku and hand over; Sonnet `dataset-scout` verifies (commit 4905572).
Nothing reached the data files or the live site tonight. The results sit in `_local_state/sources/HANDOVER/`:
- `INDEX.md`: wages for Sonnet to verify. 142 UMK candidate rows (129 with the decree number and
  amount on one official document; Jabar 27, Jateng 35, Jatim 38, Banten 8, Kaltim 9, Sultra 3 and
  more) and 17 UMP rows. It also flags existing repo rows to recheck: Medan's decree source, the
  Babel decree number (684 vs 654), and NTB 683.
- `DATASET-PLAN.md`: 20 candidate new datasets, ranked, with 17 operator decisions. Confirmed from
  official text: BPJS rates, bea meterai, passport and visa fees, subsidised BBM, PPN 12%, cukai
  2025, ojol zones (KP 667/2022), zakat 2026, bank codes (OJK XLSX), beras HET (Perbadan 5/2024).
- Waiting on the operator: running Sonnet verification, the national UMK scope (PLAN.md section 2
  says no full national UMK in v1), which new datasets to build, and the licence questions
  (PIHPS, KBLI).

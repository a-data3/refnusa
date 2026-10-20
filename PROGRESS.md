# Refnusa handover, 2026-10-21 (read this first after a compaction)

The newest dated log lines are at the bottom of this file (2026-10-14 to 2026-10-20). The sections under this one are history.

## Live now: https://refnusa.dev (master dfcf77c after this line's commit, pushed to private a-data3/refnusa, 325 tests)

- **Brand:** mark "Matriks pudar", palette "Laut Batik dan Jingga" (#0F5EB4 / #FF731D), Red Hat Display, Text and Mono. The old look is removed. The brand book and assets are in `_local_state/brand/book/`; the site tokens are in `site/tokens.css`.
- **Pages:**
  - docs home `/` (EN) and `/id/` (ID);
  - the map `/peta.html`, with compare and purchasing power;
  - charts `/grafik.html`;
  - three calculators;
  - widgets `/widget/`;
  - the `/data/` catalogue: 20 dataset pages with CSV, JSON and XLSX downloads, a status page and the Atom feed `/changelog.xml`;
  - `/sorotan/`, 5 data stories;
  - about 2,740 region pages: UMP, UMK, jadwal sholat, kode pos, libur.
- **Data:**
  - UMP 1997-2026 is complete. 2017 comes from Statistik Indonesia 2018, Tabel 3.2.23, and Jabar 2016 is filled.
  - UMK 2026: 139 of 514 (136 decree or portal, 3 BPS table rows). UMK history: 1,172 rows (694 from BPS provincial tables; 280 BPS cells equal to the UMP are excluded, listed in umk-history.json bps_excluded_equal_ump). Inflation dataset: 10,065 values.
  - 31 PIHPS food items in two markets (latest 2026-10-20), plus the monthly series from 2017.
  - BPS stats, 65 indicators (60 from the other session plus 5 monthly inflation series from var 2262-2263, 2387, 2261, 2249; inflation dataset 10,065 values), including poverty for 2026-03.
  - Also: KBLI, tax rates, ojol, zakat, HET (marked "Perlu dicek"), BPJS, fuel, passport, bank codes, wilayah and postal codes.
- **API and MCP:** 34 REST endpoints, 32 MCP tools, version 0.2.0. `resources/list` and `prompts/list` return empty lists. The Dataset JSON-LD on all 1,656 blocks has description, creator, license and publisher (the Google Search Console fix of 2026-10-19).
- **Weekly job:** a systemd timer on the VPS, Saturday 03:15 WIB, refreshes PIHPS and pings IndexNow for changed pages. The first scheduled run on 2026-10-17 succeeded. This is the only allowed scheduled job.

## Listings

| Channel | State |
|---|---|
| Smithery | live, aip-data3/refnusa |
| Glama | live and owner-verified (via `/.well-known/glama.json`). Thumbnail and publisher profile set; support contact (internal only) is aip.data3@gmail.com |
| Official MCP Registry | live, `dev.refnusa/refnusa` 0.2.0. Proof at `/.well-known/mcp-registry-auth`. The key is in `_local_state/mcp-registry-key.pem`, outside the repo. Re-publish steps are in `docs/listing/mcp-registry.md` |
| public-apis PRs #8002 (Government) and #8003 (MCP, Glama install link) | open, waiting for the maintainers |
| Hugging Face, awesome-public-datasets | skipped by the operator. The kit is in `_local_state/listing/` |

## Deploy rules (learned the hard way)

1. **Pull the server's food data into the repo before every deploy.** The weekly job writes newer food data on the server. Run:
   - `bash deploy/vps/deploy.sh pihps-pull`;
   - `node scripts/fetch-pihps.mjs --no-fetch`;
   - then commit the `data/food-*` files.

   `food_guard` aborts a deploy that would roll the data back; override with `FORCE_OLDER_FOOD=1` only on purpose.
2. **Never deploy with `PIHPS_FIRST_RUN=0`.**
3. **Deploy command,** run from a clean `git archive HEAD` export: `REDIRECT_HOSTS=www.refnusa.dev,refnusa.43-156-92-70.sslip.io bash deploy/vps/deploy.sh deploy refnusa.dev`.
4. **Check TiadaKesan before and after;** the kit does this.

## Working rules

- **Who does what:**
  - Haiku gathers;
  - Sonnet verifies and builds;
  - Opus reviews before every deploy group;
  - Opus plans at max effort when the operator asks for planning;
  - at most 4 agents at once, at medium effort, each builder in its own git worktree.
- **BPS WebAPI:** the key is in `_local_state/bps-key.txt`. Rules for using it are in `_local_state/BPS-API-NOTES.md`: send a browser user agent, make at most 1 request every 3 seconds, and never print the key.
- **Logos:** only Kuwayama vols 1-3, per the root README rule 7.
- **Email:** internal contacts use aip.data3@gmail.com. Public contacts must be an @refnusa.dev address, and none exists yet.

## Open items

- **@refnusa.dev email, undecided.** Sav has no email forwarding. The NamesLink/Alibaba mailbox (adi@tiadakesan) is a user account: the admin console needs the postmaster login, and the bundle may not take a second domain. The cheapest working route is forwarding to Gmail, via Cloudflare Email Routing (DNS moves to Cloudflare) or ImprovMX (operator account). Sending is optional later (Resend or Mailjet SMTP). SnappyMail is only a client: it needs an IMAP mailbox, and none is installed on playgroundserver. Proposed addresses: `halo@` and `data@`.
- **Google Search Console:** the operator may click "Validate fix" on the Datasets report.
- **Data gaps:**
  - UMK 2026 for most provinces outside Java;
  - Kalteng UMK 2020 (14 rows held back, year unconfirmed);
  - Jatim UMK 2020-2022 (the dates hold, but each year needs a decree check);
  - the current beras HET decree (Kepka Bapanas 299/2025, press only);
  - the zakat SK 14/2026 date;
  - the 2025 JP cap.
- **Restyle from the operator's UI sample image:** the operator said they would send one. Not received yet; the brand restyle shipped in its place.
- **Memory:** about 520 MB peak was expected for the weekly job, with MemoryMax 900M. The 2026-10-17 run used 9.5 s of CPU, and no OOM was seen.

---

# Refnusa 2026-10-14: open-data portal wages (branch build/opendata, not merged)

- **2026-10-14 deployed:** build/opendata merged (31cfe07) and live at refnusa.dev: 173 portal UMK history rows (Kalteng 2020 held back, year unconfirmed), 5 Bengkulu UMK 2026 rows, 484 UMK history rows in all. Live checks and IndexNow 200, TiadaKesan 200.

- **Added:** 173 UMK history rows (Kalteng 2020, 14 rows, held back: year label unconfirmed) from regional open-data portals (Kalbar 2019/2022/2025, Banten 2020-2024,
  Sumsel 2024, Kaltim: PPU, Berau, Kutai Barat, Kutai Timur, Samarinda; Magelang area 2014-2020, Tegal, Rembang) and five Bengkulu UMK 2026 rows
  (decree K.647). UMK 2026 is now 128 of 514. Verification note:
  `_local_state/sources/HANDOVER/verify-opendata.md`.
- **How it is built:** `_local_state/sources/opendata/extract-umk.py` reads the saved portal files and writes
  `verified-umk-rows.csv` / `verified-umk-dropped.csv`; `scripts/build-wage-history.mjs` merges them into
  `data/umk-history.json` (a decree row always wins over a portal row). Bengkulu rows were added to
  `data/umk-2026.json` by hand from the scan.
- Most portal rows have no decree number; their `source_instrument` starts with "Portal" and says so.

# Refnusa 2026-10-13: wave1 shipped (read this section first)

- **Shipped (master = build/wave1 ba15f04, 216 tests):** UMP/UMK wage history, KBLI and small tables,
  food prices, map v2 plus map-ux redesign, BPS stats indicators, per-region static pages (UMP, prayer
  times, postal codes, holidays), `grafik.html` charts, salary calculators (`/v1/calc/net-salary`),
  embeddable widgets (`/widget/`), Opus review fixes (fbefe1f).
- **Next step:** restyle the map, calculator, widget and region pages from the operator's UI sample
  image. Operator review notes are in `_local_state/OVERNIGHT-QUEUE.md` (map: no labels, no sea rings,
  no white province outlines, bad palette; calculator, widget and UMP Aceh page too plain). Build
  locally, deploy only after the operator approves.

# Refnusa progress, 2026-10-12 evening (handover before compaction)

**Read this first.** Then read `docs/superpowers/plans/2026-10-12-tonight-and-visualization.md` (the
plan and the operator's decisions) and `_local_state/sources/HANDOVER/QUEUE.md` (the log of every
gather run). The older sections further down are history.

## Live now: https://refnusa.dev (repo master 03290c5, pushed)

- **Datasets:** holidays 2026 and 2027; wilayah (91,599 codes); postal codes; PPh 21 TER; PTKP;
  prayer times (514 kab/kota); plate prefixes; the NIK validator.
- **Wages:**
  - UMP 2026: 29 of 38 provinces.
  - UMK 2026: 123 of 514 kabupaten/kota, national scope since 2026-10-12.
- **Added 2026-10-12** (each with a REST route, an MCP tool, tests and docs):
  - bank codes (105, from OJK);
  - BPJS rates (20, PP 6/2025 JKK bands);
  - fuel prices (3 subsidised);
  - passport and visa fees (20, PP 45/2024).
- **Infrastructure:** sitemap.xml, robots.txt and IndexNow on every deploy. Search Console and
  Bing are on the operator's own account (aip.data3). The harness has 126 tests.
- **Deploy:** from a `git archive HEAD` export, run
  `REDIRECT_HOSTS=www.refnusa.dev,refnusa.43-156-92-70.sslip.io bash deploy/vps/deploy.sh deploy refnusa.dev`

## The operator's rules in force (2026-10-11 and 2026-10-12)

- **Coordinator:** the main session only coordinates; agents do the tasks. Agents work at medium
  effort; ask the operator before raising effort on a task that keeps failing.
- **Models:**
  - Haiku (pass `model: haiku` explicitly) gathers only. It hands over candidate lists and
    documents under `_local_state/sources/`, and never writes repo data.
  - Sonnet verifies (dataset-scout) and builds.
  - Opus reviews before every deploy.
- **Parallel runs:** at most 4 agents at a time. Each builder works in its own git worktree
  (`git worktree add ../refnusa-wt-<name> -b <branch> master`), then a merge agent merges the
  branches.
- **No regulations:** no policy, licence or copyright concern blocks a project (memory
  `feedback-no-regulations-all`). Data-quality rules still apply: official sources, a decree number
  and figure per row where one exists, no estimates.
- **Scope:** the national UMK limit is lifted (PLAN.md section 2 updated).
- **Git:** stage explicit paths only. The `.claude/agents/*.md` working-tree edits belong to
  another session: never stage or revert them.

## Next: the build (the operator says when)

1. **Sonnet verifiers**, on the gathered data. Hand-overs are in `_local_state/sources/HANDOVER/`:
   - UMP history: `wages_ump_history/bps/bps_ump_<year>.csv` for 1997 to 2026, except 2017. The
     2017 file in `press_ump_2017.csv` is press leads only.
   - UMK history: `wages_umk_history/umk-history-rows*.csv` covers Jabar 2023 to 2026, Jateng
     2022 to 2025 (the 2022 figures are from scans), Jatim 2024 to 2025, Riau 2024 and Bali 2024.
   - BPS series in `sources/bps/<series>/`:
     - TPT per province, 1986 to 2026 (no 1995);
     - poverty, 2015 to 2025;
     - poverty line, 2013 to 2026;
     - IPM per province, 2012 to 2025;
     - IPM per kab/kota (new method), 2014 to 2024;
     - upah buruh;
     - informal income;
     - population;
     - PDRB per kapita, 2010 to 2025;
     - AHH, 2010 to 2024.
   - Food prices: `sources/daily/pihps-history/`, 1,135 monthly JSON files covering 10
     commodities from 2017-05 to 2026-10. 36 files are empty; re-running the script fills them.
   - KBLI: `sources/regulated/ref/kbli/kbli2020.csv`, 2,710 codes, checked.
   - Small confirmed tables, in `HANDOVER/DATASET-PLAN.md`: PPN 12%, bea meterai, cukai 2025,
     ojol zones (KP 667/2022), zakat 2026, beras HET, LPG Jatim.
2. **Sonnet builders, in worktrees:**
   - the new datasets plus their history tables;
   - a local SQLite archive in `_local_state/archive/` as a backup.
3. **The map prototype,** built locally only:
   - a full-screen Indonesia map with dataset and year menus;
   - per-region maps;
   - boundaries from `sources/boundaries/cahyadsn/`: 514 kab/kota and 38 provinces, codes matching
     wilayah.tsv exactly, MIT licence. Simplify them at build time to SVG paths, with no runtime
     library;
   - knowledge from `HANDOVER/dataviz-knowledge.md`.

   Send the operator renders before any deploy.
4. **Then:**
   - the per-region pages ("jadwal sholat <kota>", "UMP <tahun> <provinsi>", "kode pos");
   - the gaji bersih calculator;
   - embeddable widgets.
5. **Opus review, then deploy and push.**

## Open items

- **BPS access:** www.bps.go.id answers 403 to this network since the evening of 2026-10-12,
  probably an IP block triggered by the day's many table reads. The operator's WebAPI sign-up page
  showed "Akses ini ditolak" (Support ID 11951563928107198502). Wait for it to lift, or sign up from
  another network such as a phone hotspot, or contact HaloSIS with the Support ID. Do not send more
  BPS traffic until it clears.
- **The BPS API key:** once the operator has one, store it in `_local_state`, never in the repo.
- **Wage gaps:** the Medan UMK source (Drive only), the Babel UMP decree number (684 vs 654), and NTB
  683 (it is the UMP decree). No official UMK 2026 for Sumatra outside Medan, Batam and Lampung,
  nor for DIY, NTB, NTT, Kalsel or Kalteng.
- **Not pursued:** UMR before 1997 (the yearbooks have no such table) and the Bapanas panel (under
  maintenance).
- **Listing:** the MCP registry needs no account, using the DNS key in `docs/listing/mcp-registry.md`.
  Smithery and Glama need the operator's GitHub sign-in. The operator must also choose a public repo
  name and say "publish".
- **Monetisation idea,** not started: affiliate links (payroll and HR software) on the calculator
  and wage pages, display ads, paid bulk CSV.


---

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

- 2026-10-14: shipped master 2ba096b (build/brand plus the Opus-review fixes) to https://refnusa.dev from a clean
  export with `PIHPS_FIRST_RUN=0`. Fixes: food `latest` default is one row per province and commodity (tradisional,
  else modern); the compare card's beras row falls back to modern and names the market; `het_prices` is "Perlu dicek"
  (Kepka Bapanas 299/2025 unverified); pihps-swap stages and symlink-checks root-owned copies and keeps the last
  `.prev`; MemoryMax=900M and `--max-old-space-size=400` on the child builds; Indonesian `summary_id` in the changelog.
  Live checks passed (pages, API, MCP 32 tools, empty resources, Red Hat fonts, TiadaKesan 200 before and after).
  Timer enabled, next run Sat 2026-10-17 04:25 CST. First job (`pihps-now`, 13:03 to 13:06): "no new data", swap
  skipped, API untouched; the log shows no peak memory.

## 2026-10-18 Glama claim

- Shipped 1c02815: `site/.well-known/glama.json` (Glama ownership claim) is live at https://refnusa.dev/.well-known/glama.json, 200 application/json; test/glama-claim.test.mjs guards it. No nginx change was needed. TiadaKesan 200 after.
- **2026-10-18 MCP registry:** published `dev.refnusa/refnusa` 0.2.0 to registry.modelcontextprotocol.io (HTTP proof at /.well-known/mcp-registry-auth, deployed). Steps in docs/listing/mcp-registry.md. Key in _local_state/mcp-registry-key.pem (outside repo).

- 2026-10-19: GSC Dataset structured data fix, commit 9545d84, deployed. All 1,656 Dataset blocks (ump 1002, umk 612, libur 2, data 20 pages incl. hub list items) now carry description, creator, publisher, license (publisher URL, else /data/<slug>/#lisensi), isAccessibleForFree. New test/dataset-ld.test.mjs. Root cause of 'missing description': hub DataCatalog list items had only name and url. Sorotan pages have no Dataset blocks.

- 2026-10-20: the live food prices had been rolled back to 14 Oct by three deploys that shipped git's older `data/food-*` with
  `PIHPS_FIRST_RUN=0`. Fix: pulled the server's raw store (`pihps-pull`), rebuilt `data/food-*` with
  `scripts/fetch-pihps.mjs --no-fetch` (snapshot 2026-10-16), and `deploy.sh deploy` now refuses when the server's
  `observed_on_max` is newer than the repo's (`food_guard`, `FORCE_OLDER_FOOD=1` overrides; test in deploy-kit.test.mjs).
  Never deploy with `PIHPS_FIRST_RUN=0`; the default first run restores the server's newest data. After a weekly run,
  `pihps-pull` then `fetch-pihps.mjs <dir>/pihps-latest --latest --no-fetch` and `<dir>/pihps-history --no-fetch` before committing.
- 2026-10-21: other session: 44 new BPS indicators (60 in total), FAOSTAT dataset faostat_idn (/data/fao-indonesia/, /v1/faostat/indonesia, MCP get_fao_indonesia), master 7d8dca3, deployed; details in _local_state/HANDOVER-from-kettlehour-2026-10-21.md.
- 2026-10-21: wave-1020 deployed (merged on top of 7d8dca3; stats now 65 indicators, ids distinct: national long series is inflation_yoy_national, provincial is inflation_yoy). BPS UMK cells equal to the UMP are excluded (280 region-years, 31 of 34 for 2026; reason on file in umk-history.json bps_excluded_equal_ump), UMK 2026 coverage 139 of 514. Jateng 2017-2018 portal rows for Purworejo, Wonosobo and Temanggung dropped (rotated labels), BPS fills them. UMK pages say sama dengan UMP when equal. Inflation dataset has 10,065 values. Generator order: npm run gen-bps (stats, econ, inflation). Food latest 2026-10-20.

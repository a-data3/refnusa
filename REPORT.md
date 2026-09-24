# Refnusa report, 2026-09-24

## What is live

**https://refnusa.dev** is live on the shared VPS `playgroundserver`, open to search engines since
23:02 WIB. The live build is `9e01588`. `www.refnusa.dev` and the old temporary address
`refnusa.43-156-92-70.sslip.io` both redirect to it.

- **The domain:** you bought refnusa.dev at Sav.com, and I set its DNS in your Chrome. Two A records
  (the bare name and www) point to 43.156.92.70, with Sav's proxy off.
- **The certificate:** Let's Encrypt, valid to 2026-12-23, renewed automatically.

- **The docs page is now a reference manual.** It was reworked on 2026-09-24 against the three
  references you named: UI/UX Pro Max, 21st.dev and Material 3. The page has:
  - a top app bar and a navigation drawer (a menu on phones);
  - one row per endpoint, with cURL, JavaScript and Python tabs and the real response from the
    database;
  - copy buttons, coverage meters, and light and dark themes;
  - IBM Plex type and one red accent.
  The old "government gazette" look and its serif headings are gone.
- A REST API under `/v1/` and an MCP server at `/mcp` (Streamable HTTP, 12 tools, no login). Both are
  built from one route table, so they never disagree. The service also answers `/health`,
  `/v1/datasets`, `/openapi.json` and `/changelog.json`.
- Every record carries `source_instrument` and `effective_date`. A dataset that is not loaded
  answers a plain 404 that says so, never a guessed figure.

| Dataset | State | Source |
|---|---|---|
| Holidays and cuti bersama | Loaded, 2026 and 2027 (51 days) | SKB 3 Menteri 1497/2/5 of 2025 and 1205/3/2 of 2026 |
| Region codes | Loaded, 91,599 | Kepmendagri wilayah decree via cahyadsn/wilayah (MIT) |
| Postal codes | Loaded, 83,762 | cahyadsn/wilayah_kodepos (MIT) |
| PPh 21 TER | Loaded, 125 brackets | PP 58/2023, Lampiran A, B, C |
| PTKP | Loaded, 12 statuses | PMK 101/PMK.010/2016 |
| Prayer times | Loaded, 514 kabupaten/kota | Computed; within 1 minute of Kemenag's own Jakarta schedule on six dates |
| Plate prefixes | Loaded, 57 | Perpol 7/2021, Lampiran huruf A |
| NIK validator | Works; the NIK travels only in a POST body and is never logged or returned | PP 40/2019, Pasal 31 ayat (1) |
| UMP 2026 | Partial, 27 of 38 provinces | Each province's governor's decree or official page |
| UMK 2026 | Partial, starter set 9 of 10 kabupaten/kota | Each governor's UMK decree |

Some regions are still missing:

- **UMP:** 11 provinces (13, 15, 61, 71, 75, 76, 81, 82, 93, 95, 96).
- **UMK:** Kota Makassar.

These figures appear in the press, but no official page shows them together with their decree
number, so they are left out rather than guessed. Papua Pegunungan may not have set a 2026 UMP at
all.

## How it was built

The build followed the Superpowers method, as you asked.

1. The Fable 5.1 planner wrote the VPS design delta and Task 1, then hit its usage limit.
2. I wrote the rest of the tasks from its design and ran the loop. Sonnet agents did the building
   and found the decrees.
3. One Opus review of the whole branch closed the first build.

After that, the work ran one agent at a time, as you set:

1. Three `dataset-scout` runs filled 8 UMP provinces and 9 UMK regencies and cities.
2. One implementer did the UI rework.
3. I reviewed its renders at phone, tablet and desktop widths in both themes, and fixed six small
   findings myself:
   - the UMK meter said "Complete";
   - the changelog lacked the new wage data;
   - there was a double rule between endpoints;
   - the footer cut off the navigation;
   - the desktop column was too narrow;
   - one menu entry broke at a hyphen.

The test suite has 81 tests, and all pass. It checks:

- contrast in both themes;
- that the page works with JavaScript off;
- that the tabs work with JavaScript on.

The server setup copies TiadaKesan's kit, with Refnusa's own user, paths, port 8788 and nginx site
`zz-refnusa`. Every nginx step takes the lock it shares with KitAjar and Cellfolk. TiadaKesan answered
200 before and after every deploy.

## What needs your hand

1. Look at https://refnusa.dev on your phone and desktop.
2. **Search Console and Bing** (`OPERATOR-ACTIONS.md` step 2a). Use the project Google account:
   1. Add a Domain property for refnusa.dev.
   2. Paste the TXT value it shows into chat. I add it at Sav.
   3. Click Verify.

   Bing then imports the property from Search Console.
3. **Say when to list it.** Listing means a public code repo with fresh history under the persona,
   the official MCP registry, then Smithery and Glama. That day starts the 90-day test in `PLAN.md`.
4. **Later, per `OPERATOR-ACTIONS.md`:** the mailbox on the new domain, then the Polar.sh product at
   day 46.

## Decisions I made on your behalf

- **Running the build myself.** I ran the loop as controller and kept Fable to the planner's work.
  Fable hit its limit, and you capped the run at two agents (later one).
- **Reviews.** I reviewed the smaller tasks and the UI fixes myself instead of sending a review
  agent, to save usage. The Opus final review was the independent check on the code.
- **The UMK coverage meter.** It measures against the ten-city starter set, not all 514
  kabupaten/kota. The page says so: "9 of 10 kabupaten/kota".
- **Prayer times.** Kemenag's own schedule service stood in for the Ramadan PDFs, which are now
  offline. The Isya angle and the 2-minute margin stay labelled as estimates, even though they match
  Kemenag within a minute.
- **Wage figures.** I kept the sen where decrees state it. Bengkulu's decree number shows its
  unreadable part as unreadable instead of a guess.

## Money

There is no revenue yet, by design: the free tier stays free, and the paid tier waits for day 46
after the listing. `FINANCIALS.md` still holds: the expected case reaches about USD 36 a month by
month 12. This project is an experiment gated by the three instruments in `PLAN.md` section 1.

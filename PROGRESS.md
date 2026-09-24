# Refnusa progress, 2026-09-24 18:50 WIB

This is the handoff for the next session, or for after a context compaction. Read it first, then
`WORKBOOK.md`, then `REPORT.md`. The build history and every ruling are in two ledgers:

- `docs/superpowers/ledgers/2026-09-23-refnusa-build-night.md`
- `docs/superpowers/ledgers/2026-09-24-refnusa-ui-rework.md`

## Where things stand

- **Live:** https://refnusa.43-156-92-70.sslip.io runs on the shared VPS `playgroundserver`. It is
  noindex and on a temporary host. The live build is `93e935d`, deployed at 18:45. It carries the
  reworked reference-manual page, UMP 2026 for 27 of 38 provinces and the UMK starter set for 9 of 10
  kabupaten/kota. TiadaKesan answered 200 before and after the deploy.
- **Repo:** `a-data3/refnusa`, branch `master`, pushed. The harness has 81 tests, all passing.
- **Brand:** decided on 2026-09-24, Refnusa. That day's audit was clean:
  - no trademark filing in PDKI or TMview;
  - nobody using the name;
  - refnusa.com, .dev and .id all free.
- **Done today:**
  - the three `dataset-scout` runs;
  - Task 11, the UI rework (commits `feca6f5`, `da69c3b`, and `93e935d` for the controller's review
    fixes).

  The design is in the decision block at the top of `design-system/refnusa/MASTER.md`. It follows
  UI/UX Pro Max, 21st.dev (as a visual reference only; never sign in there) and Material 3.

## Next, waiting on the operator

1. **The operator buys refnusa.com** (refnusa.dev optional) and says so. Then:
   1. Point the domain at 43.156.92.70.
   2. Deploy with the sslip name in `REDIRECT_HOSTS` and the new `PUBLIC_ORIGIN`
      (`deploy/vps/README.md`).
   3. Check the site live and check TiadaKesan.
   4. Update `WORKBOOK.md` sections 3 and 6, `PLAN.md` and `REPORT.md`.
2. **Listing, only on the operator's word:**
   1. A public code repo with fresh history under the persona.
   2. The official MCP registry (`server.json`).
   3. Smithery, then Glama.

   The listing day is day 0 of the 90-day clock in `PLAN.md` section 1.
3. **Data gaps**, run with `.claude/agents/dataset-scout.md`, one run at a time:
   - UMP: 13, 15, 61, 71, 75, 76, 81, 82, 93, 95, 96.
   - UMK: the decree number for 73.71 Kota Makassar.
   - Prayer times: the Isya angle and ihtiyat from an official Kemenag document.
4. **Deferred from the final review:**
   - parameter schemas in `server/openapi.json`;
   - HEAD answers;
   - source fields on invalid-plate answers;
   - an MCP `protocolVersion` list.

## Data coverage and gaps

| Dataset | State | Gap |
|---|---|---|
| Holidays 2026, 2027 | Loaded | none |
| Wilayah and postal codes | Loaded | none |
| TER, PTKP | Loaded | none |
| Prayer times, 514 kab/kota | Loaded | Isya angle and ihtiyat are labelled estimates, not a Kemenag document |
| Plate prefixes, NIK validator | Loaded | Papua prefixes predate the 2022 split |
| UMP 2026 | 27 of 38 | 13, 15, 61, 71, 75, 76, 81, 82, 93, 95, 96 |
| UMK 2026 starter set | 9 of 10 | 73.71 Kota Makassar |

For every UMP and UMK gap, the figure is in the press, but no official page confirms it with its
decree number. Papua Pegunungan may not have set a 2026 UMP at all.

## Deploy recipe

1. In Git Bash, from the repo, export a clean tree: `git archive HEAD | tar -x -C <scratch dir>`.
2. Inside that directory, run `bash deploy/vps/deploy.sh deploy refnusa.43-156-92-70.sslip.io`.
   The kit refuses a dirty tree, takes the shared lock, and checks TiadaKesan before and after.

## Operator constraints in force (2026-09-24)

- **One agent at a time, and Refnusa only.** Message the KitAjar or Cellfolk sessions only when the
  operator asks.
- **Models:** agents run on Sonnet, with the model passed explicitly. The final review ran on Opus.
- **Deploys:** only with a green harness and from a clean export. Never touch TiadaKesan. Take the
  shared lock `/var/lock/playgroundserver-deploy.lock`; the nginx link is `zz-refnusa`.
- **Operator-only actions:** no accounts, passwords, payments, listings or publishing without the
  operator's word. The repo stays private.

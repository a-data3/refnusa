# Refnusa progress, 2026-09-24 evening

Handoff for the next session or after a context compaction. Read this first, then `WORKBOOK.md`,
then `REPORT.md`. The full build history and every ruling are in
`docs/superpowers/ledgers/2026-09-23-refnusa-build-night.md`.

## Where things stand

- **Live:** https://refnusa.43-156-92-70.sslip.io on the shared VPS `playgroundserver` (noindex,
  temporary host). The deployed build is `ee40ad9` (UMP 25 of 38). TiadaKesan answered 200 before and
  after every deploy.
- **Repo:** `a-data3/refnusa`, `master`, pushed to `3a17ebe`. Committed since the last deploy:
  UMP now 27 of 38 (`3db0656`) and the UMK starter set, 9 of 10 (`3a17ebe`).
- **Brand:** decided on 2026-09-24, Refnusa. The audit that day was clean: no mark in PDKI or
  TMview, nobody using the name, and refnusa.com, .dev and .id all free. The operator buys the
  domain (refnusa.com first) after the UI rework; nothing is listed or published yet.

## In progress: Task 11, the UI rework

- The operator judged the current page as looking AI-built and named three references: the
  UI/UX Pro Max skill in this repo, 21st.dev (visual reference only; its component source needs a
  login, so never sign in) and Material 3 components (https://m3.material.io/components).
- The design is fixed in the decision block at the top of `design-system/refnusa/MASTER.md`, a
  reference manual with a top app bar, a navigation drawer, Stripe-style endpoint rows, dark code
  panels with copy, Material 3 tabs, coverage meters, real examples built from the database, and
  light and dark themes. The task text is Task 11 at the end of
  `docs/superpowers/plans/2026-09-23-refnusa-build-night.md`.
- One implementer (Sonnet) is running it. Its brief, report and ledger are in
  `.superpowers/sdd/2026-09-24-ui-rework/` (git-ignored). Its step 0 fixes three tests that fail by
  design at `3a17ebe`: they used `wages_umk` as the example of a not-loaded dataset, and none is left.
  They move to a fixture database.
- **Next, controller:**
  1. Read `task-11-report.md`.
  2. Review the renders in `build/renders/` (375, 1024 and 1440 in light, 1440 in dark) against the
     MASTER.md decision block.
  3. Run fix rounds by resuming the implementer.
  4. Get `npm test` fully green.
  5. Deploy from a clean export: in Git Bash, `git archive HEAD | tar -x -C <scratch dir>`, then run
     `bash deploy/vps/deploy.sh deploy refnusa.43-156-92-70.sslip.io` inside that directory. The new
     CSP with `script-src 'self'` ships with it.
  6. Check the live URL and TiadaKesan.
  7. Update `WORKBOOK.md` section 6, `PLAN.md` and `REPORT.md`, then push.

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

For every UMP and UMK gap the figure is in the press, but no official page confirms it with its
decree number. Papua Pegunungan may not have set a 2026 UMP at all. The details are in the
`dataset-scout` reports (summarised in the ledger).

## Operator constraints in force (2026-09-24)

- One agent at a time. Refnusa only; message the KitAjar or Cellfolk sessions only when the
  operator asks. The three UI references were passed to both at the operator's request.
- Agents run on Sonnet (the final review ran on Opus). The data-gap agent is
  `.claude/agents/dataset-scout.md`.
- Deploy only with a green harness, from a clean export. Never touch TiadaKesan. Take the shared
  lock `/var/lock/playgroundserver-deploy.lock`; the nginx link is `zz-refnusa`.

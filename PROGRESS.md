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

## Overnight work queue (one agent at a time; the operator said "Push the project further!")

1. **Task 4 scout.** It writes `seo/queries.md` and commits.
2. **Task 9 drafts.** An implementer rewrites `GTM.md` sections 3 and 4, with the canonical
   descriptions from `seo/brief.md`, the real coverage figures, and the live refnusa.dev address.
   These are drafts only.
3. **Items deferred from the final review.** An implementer covers:
   - parameter schemas in `server/openapi.json`;
   - HEAD answers;
   - source fields on invalid-plate answers;
   - a supported-versions list for the MCP `protocolVersion`.

   Test first, then deploy.
4. **Finish:** update `WORKBOOK.md`, `PLAN.md`, `REPORT.md` and this file, then push to
   `a-data3/refnusa` (private).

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

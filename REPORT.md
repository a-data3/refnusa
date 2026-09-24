# Refnusa report, 2026-09-24

## What is live

https://refnusa.43-156-92-70.sslip.io, a temporary address on the shared VPS `playgroundserver`,
hidden from search engines (noindex) until the brand and domain are decided.

- A docs page in a "government gazette" style: paper, ink, hairline rules, one red accent, Newsreader
  headings with IBM Plex text, readable at phone and desktop widths.
- A REST API under `/v1/` and an MCP server at `/mcp` (Streamable HTTP, 12 tools, no login), both
  from one route table, so they never disagree. Also `/health`, `/v1/datasets`, `/openapi.json`,
  `/changelog.json`.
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
| UMP 2026 | Partial, 19 of 38 provinces | Each province's governor's decree or official page |
| UMK | Not loaded | Not researched yet |

The 19 UMP provinces not yet loaded (12, 13, 14, 15, 16, 35, 53, 61, 63, 71, 72, 74, 75, 76, 81,
82, 93, 95, 96) have figures in the press, but no official page confirmed the figure with its
decree number. They are left out, not guessed.

## How it was built

Superpowers method, as you asked. The Fable 5.1 planner wrote the VPS design delta, the page
design and Task 1, then hit its usage limit. I wrote Tasks 2 to 10 from its design and ran the loop:
Sonnet implementers, Sonnet scouts for the decrees, my own reviews of the small tasks, and one Opus
review of the whole branch at the end. The harness has 73 tests: 72 pass and 1 skips, the UMK test,
which has no data file yet.

The server setup copies TiadaKesan's kit with Refnusa's own user, paths, port 8788 and nginx site
`zz-refnusa`, and every nginx step takes the lock shared with KitAjar and Cellfolk. TiadaKesan
answered 200 before and after each of the three deploys.

The final review found one serious bug: a crafted request path could crash the API process. It is
fixed and deployed; the same request now answers 404 and the API stays up. The review's eight
smaller findings are fixed too.

## What needs your hand

1. Look at the site on your phone and desktop.
2. Brand: decided on 2026-09-24, Refnusa. The audit that day found no mark in PDKI or TMview, no
   company or product using the name, and refnusa.com, refnusa.dev and refnusa.id all free.
3. Buy refnusa.com (refnusa.dev optional) once the data gaps are filled. After that I point the site
   at it and turn the sslip address into a redirect.
4. Say when to list it. Listing means a public code repo with fresh history under the persona, the
   official MCP registry, then Smithery and Glama. That day starts the 90-day test in `PLAN.md`.
5. Later, per `OPERATOR-ACTIONS.md`: the mailbox on the new domain, then the Polar.sh product at
   day 46.

## Decisions I made on your behalf

- I ran the loop myself as controller and kept Fable to the planner's work, because Fable hit its
  limit and you capped the run at two agents (later one).
- I reviewed the smaller tasks myself instead of sending a review agent, to save usage; the Opus
  final review was the independent check. The deploy and the page had a closer look.
- Kemenag's own schedule service stood in for the Ramadan PDFs, which are now offline. The Isya
  angle and the 2-minute margin stay labelled as estimates, even though they match Kemenag within a
  minute.
- I kept the sen where decrees state it (Bengkulu, Jawa Tengah, Banten, Sulawesi Selatan).
  Bengkulu's decree number shows its unreadable part as unreadable instead of a guess.
- No further research after the first deploy, to protect the usage limit. That is why UMK and 19
  UMP provinces are still missing.

## Money

No revenue yet, by design: the free tier stays free, and the paid tier waits for day 46 after the
listing. `FINANCIALS.md` still holds: the expected case reaches about USD 36 a month by month 12.
This project is an experiment gated by the three instruments in `PLAN.md` section 1.

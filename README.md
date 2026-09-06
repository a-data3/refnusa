# NusaData

NusaData is a Cloudflare Worker that serves Indonesian reference data as a remote MCP server for AI agents and as a REST API twin for human developers, from one D1 database. Version 1 covers six datasets: public holidays and cuti bersama, provincial UMP wages plus a starter UMK set, administrative region and postal codes, PPh 21 TER and PTKP tax tables, computed prayer times, and NIK and vehicle plate validators. Every record carries its source decree and an effective date. The decisions below are fixed by the CEO memo (`memos/06-nusadata.md` in the portfolio repo); this document set expands them, it does not change them.

Who it serves: AI agents and the developers who build them, plus HR, payroll and e-commerce teams. Human developers already pay Rp 19,000 to 149,000 a month for pieces of this same data from apiindonesia.id and api.co.id (see RESEARCH.md).

Money target and honest trajectory: this project does not carry the portfolio's usual target of about USD 100 net by month 3 and USD 1,000 a month by month 12. The memo sets no such target here, and both research passes say this product should not carry one: no Indonesia-specific MCP server is known to charge, and MCP downloads concentrate in a handful of vendor-official servers. Instead, the first 90 days run a pass-or-fail instrumentation plan (PLAN.md section 1). The product only becomes a funded, targeted effort if one of three thresholds passes by day 90; if none pass, it moves to maintenance and further build hours shift to the portfolio's reserve list.

Folder map: `WORKBOOK.md` (session map), `PLAN.md` (rules, phases, risks, status log), `RESEARCH.md` (evidence), `PRODUCT-SPEC.md` (schema, routes, MCP tools, harness), `GTM.md` (listings and launch), `FINANCIALS.md` (month by month), `OPERATOR-ACTIONS.md` (accounts and fees), `.claude/` (agents, skills, build notes).

Harness: once the Worker exists, `npm test` from the project root runs the contract tests, the rate-limit test and the freshness check described in `PRODUCT-SPEC.md` section 12.

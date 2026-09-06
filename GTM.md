# NusaData go to market

Brand, domain and persona are fixed by the memo, not open candidates: NusaData, nusadata.dev (Cloudflare Registrar), persona Bayu Santoso, developer, bayu@nusadata.dev on a Zoho free organisation, disclosed as the maker on every listing and post.

## 1. Registries and directories

| Where | Requirement | When |
|---|---|---|
| Official MCP registry (registry.modelcontextprotocol.io) | `server.json` manifest (schema dated 2025-12-11); namespace ownership via GitHub login (`io.github.a-data3`) or a DNS TXT record on nusadata.dev; submit with the `mcp-publisher` CLI | Week 4 |
| Smithery | Manual submission, hosted remote server; about 7,000+ listed (self-reported, 2026-09) | Week 4 |
| Glama | Manual submission; largest directory checked, 21,000 to 81,811 listed (self-reported, daily updates) | Week 4 |
| PulseMCP | Manual submission; about 11,840+ listed (hand-reviewed daily) | Week 5 |
| mcp.so | Manual submission; about 19,700 to 20,222+ listed (community-submitted) | Week 5 |

Individual submission steps for the last four were not confirmed by direct fetch in research (`indonesia-data-mcp.md` section 4); check each site's own form at build time rather than assume the official registry auto-propagates on a fixed schedule.

## 2. RapidAPI and Zyla listings

Both list the REST twin only, from day 46, never the MCP side:

- RapidAPI: provider account with PayPal payout, flat 25% marketplace cut effective 2025-11-15, PayPal fee about 2% capped near $20 on top, paid 4 to 6 weeks after the monthly charge (`developer-ai-products.md` section 2.1). Category: Data or Location, matching the platform's 500,000+ developer, 350B+ calls/month scale (same source).
- Zyla: provider account with PayPal payout, 80% revenue share to the provider, paid only after 60 days with 95% or higher uptime that month and no disputes or refunds (`developer-ai-products.md` section 2.2). Any working API is accepted at signup.
- Shared listing copy: title "NusaData, Indonesian holidays, wages, regions, tax tables and prayer times"; description covers the six datasets and the per-record source and effective date; pricing mirrors the Polar tier, Rp 49,000 a month (about USD 4, the memo's own figure).

## 3. Dev.to article outline

Working title: "A free MCP server for Indonesian holidays, wages and tax tables." Sections: (1) the gap, no MCP server bundles this and wages and tax tables have zero wrappers, citing apiindonesia.id and api.co.id pricing as proof developers already pay; (2) what is inside, the six datasets, source and effective date on every record; (3) how to connect, Claude bearer-header steps, ChatGPT steps once tested, a REST curl example; (4) the freshness problem and how the changelog answers it; (5) honest scope, what is left out, the 90-day instrumentation plan, an invitation to file issues. Publish after week 4, once the server is live and listed, disclosed as an AI-assisted build under the Bayu Santoso persona, operator approves the draft before posting.

## 4. Show HN draft

Title: "Show HN: NusaData, free MCP server and REST API for Indonesian holidays, wages, tax tables." Body: what it is, why (the gap this research found), the stack (Cloudflare Workers, D1, Hono, the Agents SDK), what is free, a link to the docs and the GitHub repo. Post after the Dev.to article, once at least one full week of the day 15 to 45 instrumentation window has real traffic to reference honestly if asked in the comments.

## 5. Community rules

Same as every project: ten helpful, link-free replies for every one reply carrying a link; disclose the maker whenever linking; drafts are written first and posted only after the operator approves them in chat. Target communities: Indonesian developer spaces on Telegram, Discord and Threads (memo), plus Hacker News and Dev.to comments for the English-language technical audience. No fake reviews, votes or sockpuppets.

## 6. Content calendar, first three months

- Month 1: Dev.to article, Show HN post, all registry and directory submissions above.
- Month 2: no new content; instrumentation reading only (`PLAN.md` day 15 to 45 window); one changelog update if any dataset's decree reissues in this window.
- Month 3: if the day-45 read passed, a short follow-up post announcing the paid tier and the RapidAPI and Zyla listings; if it did not pass, no promotional content, only the scheduled data-calendar updates (`PLAN.md` section 6).

## 7. Metrics that say it is working

Mirrors `PLAN.md` section 8: real MCP calls a week (target 500 or more by day 45), directory and repo stars (target 50 or more by day 45), Dev.to views and reactions and Show HN upvotes and comments (directional only, not a pass or fail gate), paying Polar keys (target one or more by day 75), x402 payments (target one or more by day 90). Nothing here is promoted with ad spend; every channel above is either free listing, free posting, or a revenue-share marketplace.

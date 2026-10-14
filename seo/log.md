# Refnusa SEO and AEO log

Append-only. Newest entry at the bottom. One line per entry.

2026-09-24 plan adopted; Phase A Tasks 1 to 4 begin; the temporary host stays noindex.
2026-09-24 22:40 the operator bought refnusa.dev at Sav.com; DNS set to Sav custom records, A @ and A www to 43.156.92.70, no proxy.
2026-09-24 22:47 Task 5 done: domain switch deployed (1b4e9d5), certificate for refnusa.dev, www.refnusa.dev and the sslip name; www and the sslip name answer 301 to https://refnusa.dev.
2026-09-24 23:02 Tasks 2, 3 and 6 deployed (9e01588): noindex removed on refnusa.dev, robots.txt live, the connect line at the top of the page, the MCP method and tool in the app log. PUBLIC_ORIGIN fixed to https://refnusa.dev by the kit.
2026-09-24 23:02 manual test calls against production by the main session: one MCP ping (the deploy check) and one tools/call check_holiday for 2026-12-25; not real traffic.
2026-09-24 Task 4 done: seo/queries.md written, six target queries researched read-only against Google web results (hl=id&gl=id), no CAPTCHA hit so WebSearch/DuckDuckGo fallback was not needed. Found two paid multi-product Indonesian API platforms (apiindonesia.id, api.co.id) and an MCP-native paid competitor for postal codes (kodepos.dev); emsifa/api-wilayah-indonesia is the dominant free wilayah reference (749 stars). No competitor found for "mcp server indonesia" as a phrase, but also little integration intent behind it.
2026-09-24 23:35 Task 7, Google: Search Console Domain property sc-domain:refnusa.dev added under the project Google account (the one that holds TiadaKesan and KettleHour), verified by a TXT record added at Sav (keep it). URL Inspection: https://refnusa.dev/ was unknown to Google; indexing requested once, now in the priority crawl queue.
2026-09-24 23:40 Task 7, Bing: blocked. The Microsoft account behind KettleHour's Bing Webmaster Tools is still signed in, but Microsoft asks it to accept an updated Services Agreement first; waiting for the operator's yes.
2026-09-25 00:10 Task 9 drafts done (GTM.md sections 3 and 4, 6515797 and 2df001d): answer-first Dev.to article and Show HN post, nothing posted. Deployed 2df001d with the review items: OpenAPI parameters from the route table, HEAD answers, plate source on invalid answers, MCP protocolVersion negotiation. Harness 95 of 95.
2026-09-25 morning: sitemap.xml live (dc1d666): one URL, https://refnusa.dev/, lastmod 2026-09-24T22:59:34+07:00; robots.txt names it. Search Console moved to the operator's account aip.data3 (verified by a second TXT at Sav; aip.maengame's TXT still there); Bing imported from it. The operator or the maintenance session resubmits the sitemap.
2026-09-25 morning: IndexNow key file live (0362f7e); first ping HTTP 202 for https://refnusa.dev/; every deploy pings the sitemap URLs from now on.
- 2026-10-14: opened public-apis PRs #8002 (Government row) and #8003 (MCP Servers row) from fork a-data3/public-apis; awaiting review.

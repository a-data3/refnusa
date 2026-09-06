# NusaData financials

Two cases to month 12. Both are gated by `PLAN.md` section 1's instrumentation windows: no revenue is possible before day 46 (Polar tier) or day 76 (x402) by rule, not by assumption.

## 1. Costs

Operating cost is USD 0 in both cases: Workers, D1, Pages and Cloudflare Web Analytics are all free tier for plausible year-one traffic (`RESEARCH.md` section 5). The one paid line item is the nusadata.dev domain, about USD 12 to 15 one time, already the project's only approved paid item under the portfolio's free-tier rule. Because operating cost is USD 0, the traditional break-even question does not apply; the real decision points are the day 45, 75 and 90 gates in `PLAN.md` section 1.

## 2. Pessimistic case

All three day-90 instruments read zero: fewer than 500 real MCP calls a week and fewer than 50 stars by day 45, zero paying Polar keys by day 75, zero x402 payments by day 90. Revenue stays USD 0 every month, months 1 to 12. At day 90 the project moves to maintenance per the memo's own fallback: only the yearly data calendar (`PLAN.md` section 6) continues, no further build hours, and effort shifts to the portfolio's reserve list.

## 3. Expected case

Assumption, labelled: no Indonesia-specific MCP or reference-data-API solo case study with a dated customer-count trajectory was found in either research pass, so the growth curve below is this planner's own conservative modelling choice, not a sourced figure. The closest comparable is RapidAPI's forum-reported, unverified claim of a solo provider reaching "consistent revenue" by month 4 on a document-parsing API, and about USD 800 a month after roughly 12 months on a weather API (`developer-ai-products.md` section 2.1); both are single anecdotes with no revenue screenshots, used here only to justify that slow, single-digit growth is plausible, not to size it. The model below assumes the day-75 pass threshold is just met (one key by day 75) and one net-new key a month after that, sold through Polar.sh direct (the primary paid rail per the memo), net about USD 3.30 a key after Polar's estimated 5% plus 50 cents fee (`PLAN.md` section 5).

| Month | Expected cumulative keys | Expected net (USD) | Pessimistic net (USD) |
|---|---|---|---|
| 1 | 0 | 0 | 0 |
| 2 | 0 | 0 | 0 |
| 3 | 2 | 6.60 | 0 |
| 4 | 3 | 9.90 | 0 |
| 5 | 4 | 13.20 | 0 |
| 6 | 5 | 16.50 | 0 |
| 7 | 6 | 19.80 | 0 |
| 8 | 7 | 23.10 | 0 |
| 9 | 8 | 26.40 | 0 |
| 10 | 9 | 29.70 | 0 |
| 11 | 10 | 33.00 | 0 |
| 12 | 11 | 36.30 | 0 |

Even the expected case reaches only about USD 36 net a month by month 12, against the portfolio's usual USD 100 by month 3 and USD 1,000 by month 12 mandate. This is the arithmetic behind `PLAN.md` section 9's recorded contradiction: the memo's own price example needs roughly 31 keys through Polar direct to clear USD 100 a month, a volume this model, and both research passes, give no reason to expect within year one. RapidAPI and Zyla listings add a small amount on top if either lists sell, at lower per-key margins (about USD 2.90 and USD 3.20 respectively, `PLAN.md` section 5), not modelled separately here since neither research pass gives a reason to expect meaningfully different volume through those channels. x402 revenue is not modelled in dollars; per the memo, any payment there proves the mechanism, not a business.

## 4. Decision points

- Day 45: below both thresholds does not change spend, since spend is already USD 0, but it is the first honest signal that day 75 is unlikely to pass.
- Day 75: zero paying keys despite a live, indexed listing means re-examine pricing and positioning, per the memo's own fail-signal wording, not abandon the listings.
- Day 90: if all three instruments read zero, stop new-feature work, move to maintenance only, and redirect hours to the reserve list (the Cloudflare starter kit or the Polar-funded dev tool, scored 46 and 43 against this project's 42, `developer-ai-products.md` section 4). If any threshold passes, continue at the pace modelled above and re-check the same three instruments at month 6 and month 12.

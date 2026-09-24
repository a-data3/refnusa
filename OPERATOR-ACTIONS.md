# Refnusa operator actions

Everything below is the operator's job; the assistant never creates accounts, enters passwords, or spends money. Order matters: later steps depend on earlier ones.

1. **Register refnusa.dev.** Done 2026-09-24 at Sav.com (https://v2.sav.com/domains/list), not Cloudflare: about Rp 88,800 for the first year, renewal USD 12.68 a year, auto-renew on, WHOIS privacy on, transfer lock until 2026-11-23. The assistant set the DNS the same night in the operator's Chrome: Sav custom records, A `@` and A `www` to 43.156.92.70, proxy off. Sav's account-wide "SSL" and "DDoS Protection" switches still read True after saving; they have no effect while each record's proxy is off, and the A records resolve straight to the VPS.

2. **Cloudflare account for Workers, D1 and Pages.** Not needed: hosting moved to the shared VPS on 2026-09-23 at the operator's word.

2a. **Google Search Console and Bing Webmaster Tools.** Google done 2026-09-24 23:35 by the assistant at the operator's request: Domain property `sc-domain:refnusa.dev` under the project Google account, verified by a TXT record at Sav (keep it), indexing of the home page requested. Bing waits for the operator: the Microsoft account used for KettleHour's Bing must first accept Microsoft's updated Services Agreement (click Next at the prompt, or tell the assistant "yes, accept"), then the assistant adds and verifies refnusa.dev. Original plan text: (search plan Task 7, `docs/superpowers/plans/2026-09-24-refnusa-seo-aeo.md`). Under the project Google account, never the personal one: add a Domain property for `refnusa.dev` at https://search.google.com/search-console and copy the TXT value it shows into chat. The assistant adds that TXT record at Sav in the operator's Chrome, then the operator clicks Verify. Then Bing Webmaster Tools (https://www.bing.com/webmasters) imports the property from Search Console. After both, on the operator's yes, the assistant requests indexing of `https://refnusa.dev/` once in each.

3. **Open a Zoho Mail free organisation for bayu@refnusa.dev.** https://www.zoho.com/mail/zohomail-pricing.html, free plan, using the refnusa.dev domain from step 1. Right after: the assistant sets MX, SPF, DKIM and DMARC at Sav's DNS in the operator's Chrome, then verifies the mailbox with a self-test email.

4. **Open or reuse the Polar.sh account** (shared with project 03, ChatNook, per `PORTFOLIO-PLAN.md` section 5). https://polar.sh/, connect Stripe Connect Express, Indonesia is explicitly supported (`payout-feasibility.md` source [11]). Right after: the assistant creates the "Refnusa Pro" product and licence-key benefit in week 5, kept unpublished until day 46 (`PRODUCT-SPEC.md` section 11).

5. **Open a RapidAPI provider account with PayPal.** https://rapidapi.com/provider, connect PayPal for payout (`developer-ai-products.md` section 2.1). Right after: the assistant prepares the listing copy in `GTM.md` for the operator to paste in; nothing is listed before day 46.

6. **Open a Zyla API Hub provider account with PayPal.** https://zylalabs.com/monetize-your-api, connect PayPal (`developer-ai-products.md` section 2.2). Right after: same as step 5, listing copy ready, nothing published before day 46.

7. **Create the GitHub account and repo** `a-data3/refnusa` if not already covered by the shared `a-data3` account. https://github.com/. This also proves the MCP registry namespace (`io.github.a-data3`) at publish time (`indonesia-data-mcp.md` section 4). Right after: the assistant pushes the code and, in week 4, runs `mcp-publisher` against `server.json`.

8. **Optional, only if the day 45 or day 75 reads justify continuing to day 76:** open an account on a Bappebti-licensed exchange for the USDC-to-IDR off-ramp, either Indodax (https://indodax.com/) or Tokocrypto (https://tokocrypto.com/). KTP and NPWP are required, same as any Indonesian exchange KYC (`indonesia-data-mcp.md` section 5). Right after: the assistant wires the x402 endpoint per `PRODUCT-SPEC.md` section 11 and hands off each off-ramp sale manually; this step is never automated.

## Fees to approve

Only the domain in step 1 (about USD 12 to 15 a year) needs approval before it is spent. Every account above is free to open. No marketplace listing, article or community post goes out until the operator has agreed to the specific piece in chat, per the portfolio's publishing rule.

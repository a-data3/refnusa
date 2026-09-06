# NusaData operator actions

Everything below is the operator's job; the assistant never creates accounts, enters passwords, or spends money. Order matters: later steps depend on earlier ones.

1. **Register nusadata.dev.** Cloudflare dashboard, Domain Registration, https://dash.cloudflare.com/ then Register Domain. About USD 12 to 15 a year at Cloudflare's at-cost .dev pricing, consistent with the portfolio's USD 10 to 15 per domain estimate (`PORTFOLIO-PLAN.md` section 5). This is the one paid item approved for this project. Right after: the assistant sets DNS, adds the custom domain to the Worker, and configures Pages for the docs site.

2. **Open or reuse the Cloudflare account for Workers, D1 and Pages.** https://dash.cloudflare.com/sign-up. No card needed for Workers or D1 (`payout-feasibility.md` source [44]); a card is only asked for the separate Zero Trust free tier, not used here. Right after: the assistant runs `wrangler login`, creates the D1 database (`wrangler d1 create nusadata-db`), and scaffolds the repo per `PRODUCT-SPEC.md` section 3.

3. **Open a Zoho Mail free organisation for bayu@nusadata.dev.** https://www.zoho.com/mail/zohomail-pricing.html, free plan, using the nusadata.dev domain from step 1. Right after: the assistant sets MX, SPF, DKIM and DMARC at Cloudflare DNS, then verifies the mailbox with a self-test email.

4. **Open or reuse the Polar.sh account** (shared with project 03, ChatShelf, per `PORTFOLIO-PLAN.md` section 5). https://polar.sh/, connect Stripe Connect Express, Indonesia is explicitly supported (`payout-feasibility.md` source [11]). Right after: the assistant creates the "NusaData Pro" product and licence-key benefit in week 5, kept unpublished until day 46 (`PRODUCT-SPEC.md` section 11).

5. **Open a RapidAPI provider account with PayPal.** https://rapidapi.com/provider, connect PayPal for payout (`developer-ai-products.md` section 2.1). Right after: the assistant prepares the listing copy in `GTM.md` for the operator to paste in; nothing is listed before day 46.

6. **Open a Zyla API Hub provider account with PayPal.** https://zylalabs.com/monetize-your-api, connect PayPal (`developer-ai-products.md` section 2.2). Right after: same as step 5, listing copy ready, nothing published before day 46.

7. **Create the GitHub account and repo** `a-data3/nusadata` if not already covered by the shared `a-data3` account. https://github.com/. This also proves the MCP registry namespace (`io.github.a-data3`) at publish time (`indonesia-data-mcp.md` section 4). Right after: the assistant pushes the code and, in week 4, runs `mcp-publisher` against `server.json`.

8. **Optional, only if the day 45 or day 75 reads justify continuing to day 76:** open an account on a Bappebti-licensed exchange for the USDC-to-IDR off-ramp, either Indodax (https://indodax.com/) or Tokocrypto (https://tokocrypto.com/). KTP and NPWP are required, same as any Indonesian exchange KYC (`indonesia-data-mcp.md` section 5). Right after: the assistant wires the x402 endpoint per `PRODUCT-SPEC.md` section 11 and hands off each off-ramp sale manually; this step is never automated.

## Fees to approve

Only the domain in step 1 (about USD 12 to 15 a year) needs approval before it is spent. Every account above is free to open. No marketplace listing, article or community post goes out until the operator has agreed to the specific piece in chat, per the portfolio's publishing rule.

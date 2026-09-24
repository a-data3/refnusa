# Refnusa search and AI answers plan (SEO and AEO)

> **For agentic workers:** the controller runs this plan with
> `.claude/superpowers/subagent-driven-development.md`, one agent at a time (operator, 2026-09-24).
> Phase A is Tasks 1 to 4 and runs now. Phase B is Tasks 5 to 12 and starts the day the operator
> says the domain is live. Steps use checkbox (`- [ ]`) syntax. Task headings are numbered so
> `.claude/superpowers/scripts/task-brief <plan> N` finds them.

**Goal:** Make Refnusa findable, by developers who need Indonesian reference data, in Google and
Bing and in AI answers (ChatGPT, Claude, Google AI Mode), and measure success by real MCP and REST
use, not by impressions.

**Architecture:** Nothing new runs. A `seo/` folder in the repo holds a brief, an append-only log
and, from Phase B, a state file of baseline numbers. The app log gains the JSON-RPC method and the
tool name so `tools/call` can be counted with `grep`. The page gains the MCP connect line at the
top. Everything else is reading, judging and one change at a time through the existing harness and
deploy kit.

**Tech:** no new dependencies. Free tools only: Google Search Console, Bing Webmaster Tools with its
AI Performance report, PageSpeed Insights (web UI), web search and page fetches (the scout's
WebSearch and WebFetch; Firecrawl's free tier from the main session), the nginx access log and the
app log.

**Spec:** `PLAN.md` sections 1, 2, 7 and 8, `GTM.md`, `WORKBOOK.md` section 2, and the operator's
words of 2026-09-24: "so, in short, that post is applicable to refnusa? if yes, add it into the
plan. ask planner to review it and commit it to our plan. Lets run it partially, and execute it
whole after domain purchased."

**Source:** the X Article by @EXM7777, "How to automate SEO with Opus 5.5 (Full Course)", published
2026-09-23, read 2026-09-24 through api.fxtwitter.com. The main session passes its URL into the
Task 1 dispatch.

- **Adopted:** conversion first; a brief, a state file and an append-only log; one page and one
  change at a time; the four-pass checkup; a wait of at least two weeks, judged on search and
  conversions together; a source URL behind every claim; the operator's yes before anything is
  published or submitted.
- **Not adopted:** Viktor, DataForSEO, Ahrefs, PostHog and Parallel, all paid (WORKBOOK section 2);
  schema and llms.txt as shortcuts to AI answers, since the article reports that neither moves
  citations; a scheduled agent for the weekly loop, because the consoles need a signed-in browser
  that only the main session has, and `PLAN.md` section 8 already has a weekly ritual.

## What counts as a conversion

| Signal | Where it is read | Counts |
|---|---|---|
| A `tools/call` on `/mcp` | App log (`journalctl -u refnusa-api`), Task 2 | Primary. The day 15 to 45 instrument: 500 or more real calls a week (PLAN.md section 1) |
| A REST call to `/v1/*`, per dataset | nginx access log (path only) | Secondary |
| A paying Polar.sh key | Polar.sh | From day 46 |
| Page views, impressions, average position, AI citations | Search Console, Bing | Context only, never a win by themselves |

The app log carries no IP address by design, so the `tools/call` count cannot exclude the
operator's own calls. The nginx access log does carry the address, so the existing `POST /mcp`
count excluding the operator's address (WORKBOOK section 3) stays the cross-check. Tests run
locally; any manual call against production is noted in `seo/log.md` the same day.

## Global constraints

- Repo root `D:\!! Claude\MONEY MAKING\06 - Refnusa\refnusa`; Git Bash path
  `/d/!! Claude/MONEY MAKING/06 - Refnusa/refnusa`. Work on `master`. Commit with
  `git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit`. Implementers never
  push.
- Free tier only. No account, password, payment or verification code is ever entered by an agent;
  the operator does those.
- No NIK, request body, JSON-RPC argument, query string or IP address in any log line. A
  client-supplied string never reaches the log: only names the server already knows are logged.
- The temporary host `refnusa.43-156-92-70.sslip.io` stays noindex through Phase A. Only the
  bought domain is ever opened to search (Task 6).
- Nothing is published, listed, submitted to a search engine or posted without the operator's yes
  in chat. Drafts are fine.
- One page and one change at a time. A change is judged after at least two weeks, on search and
  conversions together: more calls with a flat ranking is a win; a higher ranking with no extra
  calls is a miss. Smaller swings are ignored. Instructions stay frozen while a test runs.
- Every claim in `seo/` carries the URL it came from and the date it was read; missing data is
  written as missing, never estimated.
- The plan is domain-agnostic: `<domain>` below is whatever the operator buys. Nothing here changes
  if it is refnusa.com, refnusa.dev or another name.
- Copy rules from WORKBOOK section 2: sentence-case labels, no em dashes as clause glue, no filler
  adverbs, no emoji. Deploys only from a clean export with the kit, TiadaKesan checked before and
  after.

## Review focus

1. A `tools/call` whose `name` is unknown or hostile (a 300-character string, a NIK, a newline)
   must log `tool=unknown`, never the string; pinned in Task 2.
2. A NIK passed as the `validate_nik` argument never appears in the log, whatever the result;
   pinned in Task 2.
3. The connect line on the page carries the built origin, never `__ORIGIN__`, and survives the
   domain switch unchanged because it is templated; pinned in Task 3 and the existing markers test.
4. Phase A never removes noindex; `test/site.test.mjs` keeps asserting it until Task 6 flips the
   assertion on the bought domain.
5. After Task 6 the sslip name still answers 301 to `<domain>`; pinned by
   `bash deploy/vps/deploy.sh check <domain>` in Task 6.

---

## Phase A: now, before the domain (the temporary host stays noindex)

### Task 1: the brief and the log (Phase A)

**Agent:** implementer (sonnet). Files only, no code.

**Files:**
- Create: `seo/brief.md`, `seo/log.md`

**Interfaces:**
- Produces: the canonical name and three canonical descriptions (one line of up to 80 characters,
  about 160 characters, about 400 characters) that every later listing reuses unchanged:
  `package.json`, `server.json` when it is written, the public README, Smithery, Glama, PulseMCP,
  mcp.so and the Dev.to article (Task 9).
- Consumes: the article URL from the dispatch; `site/index.html` lines 7 and 8 (`<title>` and
  `<meta name="description">`); the `description` in `package.json`.

- [ ] **Step 1: write `seo/brief.md`** with these sections, in this order:
  - What Refnusa is and who it is for: developers building AI agents, and HR, payroll and
    e-commerce apps for Indonesia. The offer: a free REST API and MCP server, every record sourced
    to a decree or regulation.
  - The conversion table and the global constraints from this plan, copied, not paraphrased.
  - The canonical name `Refnusa` and the three canonical descriptions. Start from the page's
    existing `<meta name="description">` for the 160-character one; the one-liner and the
    400-character version state the same facts in the same dataset order (holidays, minimum wages,
    region and postal codes, tax tables, prayer times, NIK and plate checks). Record where the
    current texts differ (`package.json` says "source instrument and effective date", the page says
    "the instrument it comes from") and pick one wording. Do not edit the page here; Task 3 aligns
    it.
  - A heading "Weekly count commands" with one line saying Task 2 fills it.
  - Search Console caveats, each line ending with the article URL as its source: data lands 2 to 3
    days late; the report drops rows when page and query are combined; AI Overviews inflate the
    average position.
  - How a change is judged (the two-week rule above) and what every log entry records: date, page,
    exact change, commit hash, deploy time, who asked.
- [ ] **Step 2: write `seo/log.md`**, append-only, newest at the bottom, one line per entry. First
  entry: `2026-09-24 plan adopted; Phase A Tasks 1 to 4 begin; the temporary host stays noindex.`
- [ ] **Step 3: check** the copy rules: `grep -c $'\xe2\x80\x94' seo/brief.md seo/log.md` prints 0
  for both, headings are sentence case, and every caveat line ends with the article URL.
- [ ] **Step 4: commit:**
  `git add seo/brief.md seo/log.md && git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "SEO: brief and log (Task 1)"`

### Task 2: name the conversion in the app log (Phase A)

**Agent:** implementer (sonnet)

**Files:**
- Modify: `server/mcp.mjs` (after `const { id, method } = msg;` and inside `case 'tools/call'`),
  `server/server.mjs:130` (the request log line), `seo/brief.md` (the weekly count commands)
- Test: `test/mcp.test.mjs`

**Interfaces:**
- Produces: `req.logTag`, a string set by `handleMcp` and appended to the log line by
  `server.mjs`. Log line shape:
  `2026-09-24T12:00:00.000Z POST /mcp 200 4ms mcp=tools/call tool=get_ump`. Methods logged
  verbatim: `initialize`, `ping`, `tools/list`, `tools/call`; anything else logs `mcp=other`. The
  tool name is logged only when it matches a `ROUTES[].tool`; otherwise `tool=unknown`. A
  notification (no `id`) and a rejected message (400) log nothing extra. Batches are already
  rejected with 400 (`Array.isArray(msg)`), so there is no `mcp=batch`.
- Consumes: `startServer().logs()` and `rpc()` from `test/helpers.mjs`; `ROUTES` from
  `server/routes.mjs`.

- [ ] **Step 1: write the failing test** at the end of `test/mcp.test.mjs`:

```js
test('the log names the MCP method and the tool, never the arguments or a hostile name', async () => {
  await rpc(s.base, 'tools/call', { name: 'validate_nik', arguments: { nik: '3171010101901234' } });
  await rpc(s.base, 'tools/call', { name: `no_such_tool_${'z'.repeat(300)}\nGET /evil`, arguments: {} });
  await rpc(s.base, 'tools/list', {});
  await rpc(s.base, 'resources/list', {});
  await new Promise((ok) => setTimeout(ok, 100));
  const logs = s.logs();
  assert.match(logs, /POST \/mcp 200 \d+ms mcp=tools\/call tool=validate_nik$/m);
  assert.match(logs, /POST \/mcp 200 \d+ms mcp=tools\/call tool=unknown$/m);
  assert.match(logs, /POST \/mcp 200 \d+ms mcp=tools\/list$/m);
  assert.match(logs, /POST \/mcp 200 \d+ms mcp=other$/m);
  assert.doesNotMatch(logs, /3171010101901234/);
  assert.doesNotMatch(logs, /zzzz|evil/);
});
```

- [ ] **Step 2: run it and watch it fail** (run `npm run build` first if `build/refnusa.db` is
  missing):
  `node --disable-warning=ExperimentalWarning --test --test-name-pattern="hostile name" test/mcp.test.mjs`
- [ ] **Step 3: the smallest change.** In `server/mcp.mjs`, after the imports:

```js
const LOGGED_METHODS = new Set(['initialize', 'ping', 'tools/list', 'tools/call']);
```

  After `const { id, method } = msg;`:

```js
  req.logTag = ` mcp=${LOGGED_METHODS.has(method) ? method : 'other'}`;
```

  Inside `case 'tools/call'`, right after `const route = ROUTES.find((r) => r.tool === params.name);`:

```js
      req.logTag += ` tool=${route ? route.tool : 'unknown'}`;
```

  In `server/server.mjs`, the log line becomes:

```js
  console.log(`${new Date().toISOString()} ${req.method} ${pathname} ${status} ${Date.now() - started}ms${req.logTag ?? ''}`);
```

- [ ] **Step 4: run the test again, then the whole suite:** `npm test`. Expected: the new test
  passes and the count rises from 81 to 82.
- [ ] **Step 5: record the weekly count commands** in `seo/brief.md` under the heading Task 1 left.
  They run from Git Bash on the operator's machine:

```bash
ssh -i ~/.ssh/playgroundserver_ed25519 ubuntu@43.156.92.70 'sudo journalctl -u refnusa-api --since "7 days ago" -o cat | grep -c "mcp=tools/call"'
ssh -i ~/.ssh/playgroundserver_ed25519 ubuntu@43.156.92.70 'sudo journalctl -u refnusa-api --since "7 days ago" -o cat | grep -o "tool=[a-z_]*" | sort | uniq -c | sort -rn'
ssh -i ~/.ssh/playgroundserver_ed25519 ubuntu@43.156.92.70 'sudo sh -c "zcat -f /var/log/nginx/refnusa-access.log* | grep -c \"POST /mcp \""'
```

  The third is the cross-check over the rotated nginx files, not an exact seven days. To exclude
  the operator's own calls, pipe it through `grep -v "^<address> "` with the address the operator
  gives in chat; the address is never written into the repo.
- [ ] **Step 6: commit:**
  `git add server/mcp.mjs server/server.mjs test/mcp.test.mjs seo/brief.md && git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "Log the MCP method and tool name, never the arguments (Task 2)"`.
  The deploy happens once, after Task 3.

### Task 3: one clear next step at the top of the page (Phase A)

**Agent:** implementer (sonnet)

**Files:**
- Modify: `site/index.html` (the `#overview` section, lines 40 to 45; line 8 only if Task 1 chose a
  different 160-character description)
- Test: `test/site.test.mjs`

**Interfaces:**
- Consumes: `__ORIGIN__`, which `scripts/build-site.mjs` replaces in every built file; the
  `.code-panel` markup, to which `site/app.js` adds the Copy button on its own. No change to
  `build-site.mjs` is needed.
- Produces: the connect line in `#overview`, the same command as the Claude Code tab in `#mcp`.

- [ ] **Step 1: write the failing test** in `test/site.test.mjs`, after the markers test:

```js
test('the overview offers the MCP connect line as the first next step', () => {
  const overview = /<section id="overview">([\s\S]*?)<\/section>/.exec(html)[1];
  const connect = overview.indexOf('claude mcp add --transport http refnusa https://example.test/mcp');
  assert.ok(connect > -1, 'connect line missing from #overview');
  assert.ok(connect < overview.indexOf('GET /v1/holidays/2026-08-17'), 'connect line must come before the example request');
  assert.ok(html.indexOf('claude mcp add') < html.indexOf('<h2'), 'connect line must come before the first h2');
});
```

- [ ] **Step 2: run it and watch it fail:**
  `node --disable-warning=ExperimentalWarning --test --test-name-pattern="first next step" test/site.test.mjs`
- [ ] **Step 3: the smallest change.** In `site/index.html`, directly after the intro `<p>` in
  `#overview` and before the Base URL panel, add one line:

```html
      <div class="code-panel"><div class="code-panel-header"><span class="code-label">Connect from Claude Code</span></div><pre><code>claude mcp add --transport http refnusa __ORIGIN__/mcp</code></pre></div>
```

  `__ORIGIN__` is replaced at build time and `app.js` adds the Copy button, so nothing else
  changes. If Task 1 changed the 160-character description, set line 8's `content` to it.
- [ ] **Step 4: run the whole suite:** `npm test`. Look at `build/renders/` at 375 and 1440: the
  panel sits under the intro, before Base URL, and does not overflow at 375.
- [ ] **Step 5: commit, then one deploy for Tasks 2 and 3.**
  `git add site/index.html test/site.test.mjs && git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "Overview: the MCP connect line as the first next step (Task 3)"`.
  The controller then deploys from a clean export: `git archive HEAD | tar -x -C <scratch>` and,
  inside it, `bash deploy/vps/deploy.sh deploy refnusa.43-156-92-70.sslip.io`. Evidence: `/health`
  200, the live page shows the connect line, TiadaKesan `/api/health` 200 before and after, and one
  `tools/call` against production shows `tool=` in the journal (noted in `seo/log.md` as a test
  call).

### Task 4: target queries and who ranks for them now (Phase A, read-only)

**Agent:** scout (sonnet). At most 40 page loads. Never signs in, never solves a CAPTCHA, never
posts. Reading competitor pages is research, not the data scraping `PLAN.md` section 2 bans:
nothing read here goes into `data/`.

**Files:**
- Create: `seo/queries.md`
- Modify: `seo/brief.md` (one link line to `seo/queries.md`), `seo/log.md` (one entry)

**Interfaces:**
- Consumes: the dataset list from `server/datasets.mjs` or the live `/v1/datasets`; WebSearch and
  WebFetch.
- Produces: `seo/queries.md`, the table Task 10 picks from.

- [ ] **Step 1: list the queries** a developer types when ready to integrate, in Indonesian and in
  English, at least two per dataset. Seeds: "api hari libur nasional 2026", "api kode wilayah
  indonesia", "api kode pos indonesia", "api ump 2026", "indonesia public holidays api", "indonesia
  minimum wage api", "api ptkp pph 21", "api jadwal sholat", "cek nik api", "mcp server indonesia".
- [ ] **Step 2: for the six most promising queries**, search and read the current top results in
  full. Record per result: who ranks (apiindonesia.id, api.co.id, GitHub repos, blog lists,
  government pages), what it covers, what Refnusa covers better, what Refnusa lacks. Every row
  carries its URL and the date it was checked. No search volumes: there is no paid tool, and no
  figure is estimated.
- [ ] **Step 3: write `seo/queries.md`** as one table per query with the rows above, plus a
  one-paragraph verdict per query: is the top of the results an API reference page, a data table
  or an article? That answer decides in Task 10 whether the docs page can rank for it at all or a
  supporting page would be needed.
- [ ] **Step 4: link and commit.** Add the link line to `seo/brief.md` and the entry to
  `seo/log.md`, then
  `git add seo/ && git -c user.name="a-data3" -c user.email="aip.maengame@gmail.com" commit -m "SEO: target queries and who ranks now (Task 4)"`.

## Phase B: after the domain (Tasks 5 to 12)

These tasks are outlines. The numbers, the chosen page and the first change are not known yet, so
their code would be guesswork today. The day the operator says the domain is live, the planner
writes Task 6 out in full (Files, test code, commands) in this file, and Task 11 the same once
Task 10 has named the change. Tasks 5 and 9 already exist in `PLAN.md` section 11 and are
cross-referenced, not duplicated.

### Task 5: switch the domain (Phase B, already in PLAN.md section 11)

- [ ] The operator points `<domain>`'s A record at 43.156.92.70 and says so.
- [ ] Deploy from a clean export with
  `REDIRECT_HOSTS=refnusa.43-156-92-70.sslip.io bash deploy/vps/deploy.sh deploy <domain>`
  (`deploy/vps/README.md`, "Switching to a real domain"). Evidence: `https://<domain>/health` 200,
  the sslip name answers 301, TiadaKesan 200 before and after.
- [ ] Log the date and the domain in `seo/log.md`.

### Task 6: open the domain to search (Phase B)

**Agent:** implementer (sonnet), after Task 5.

**Files:**
- Modify: `site/index.html:6` (remove the robots meta; `site/404.html` keeps its noindex),
  `deploy/vps/nginx/refnusa-https.conf:53` (remove the `X-Robots-Tag` line),
  `test/site.test.mjs:44` (the assertion flips to `assert.doesNotMatch(html, /noindex/)`)
- Create: `site/robots.txt` with two lines, `User-agent: *` and `Allow: /`. `build-site.mjs`
  copies `site/` as is, and the test server already serves `.txt`.

- [ ] The removal is unconditional, not templated by host: after Task 5 the sslip name only
  answers 301 and is never served, so nothing is left to keep noindex.
- [ ] No `sitemap.xml` while the site is one page: Search Console finds one URL from the domain
  property. Add a sitemap only when Task 10 has added a second indexable page.
- [ ] Deploy from a clean export. Evidence: `curl -sI https://<domain>/ | grep -i x-robots` prints
  nothing, `curl -s https://<domain>/robots.txt` prints the two lines,
  `bash deploy/vps/deploy.sh check <domain>` passes and the sslip name still answers 301.

### Task 7: search consoles (Phase B, operator)

- [ ] The operator verifies a Google Search Console domain property for `<domain>` by DNS TXT, and
  Bing Webmaster Tools by import from Search Console, both under the project Google account, never
  the personal one (root `README.md`, Measurement). Agents never touch these accounts.
- [ ] With the operator's yes, request indexing of `https://<domain>/` once, in Search Console's
  URL Inspection and in Bing's URL submission. There is no sitemap to submit (Task 6).
- [ ] Log both dates in `seo/log.md`.

### Task 8: the baseline (Phase B, the first week the consoles show data)

**Agent:** the main session, reading the consoles in the browser pane. No agent signs in.

**Files:**
- Create: `seo/state.json`

- [ ] Write `seo/state.json`, at minimum
  `{ "baseline_week": "<ISO date>", "search": { "clicks": n, "impressions": n, "queries": { "<query>": { "impressions": n, "position": n } } }, "bing_ai_citations": n, "psi_mobile": { "score": n, "lcp_s": n, "inp_ms": n, "cls": n }, "calls": { "tools_call_week": n, "rest_week": n } }`,
  each number read once from the console's 28-day view and the Task 2 commands. A value a console
  does not show yet is `null`, never 0.
- [ ] Reading in the browser is enough at this size. The Search Console API needs an OAuth client
  the operator would have to create; add it only if the weekly pull (Task 12) proves too slow by
  hand.
- [ ] Expect near-zero numbers on a new domain for several weeks. Do not add pages to force
  impressions; the listings (Task 9) are the lever that moves both search and AI answers first.

### Task 9: mentions on other sites (Phase B, the operator's word, already in PLAN.md section 11)

AI answers draw on what other sites say, so the listings and the article matter as much as the
page. Nothing here is posted without the operator's yes.

- [ ] **Drafts first (implementer, sonnet):** rewrite `GTM.md` sections 3 and 4 (the Dev.to article
  and the Show HN post) into full copy with the canonical descriptions from Task 1: the answer in
  the first line under each heading, headings phrased the way developers ask ("How do I get
  Indonesia's 2026 public holidays as JSON?"), each section readable on its own, the live `<domain>`
  and the real coverage figures from `/v1/datasets` on the day of writing, the AI build disclosed
  under the persona. The listing title in `GTM.md` section 2 stays as is.
- [ ] **Listing day (main session, on the operator's yes):** the public repo, the official MCP
  registry, Smithery, Glama, PulseMCP, mcp.so, then the Dev.to article and the Show HN post, each
  with the same canonical name and descriptions. That day is day 0 of `PLAN.md` section 1.
- [ ] Add every listing URL to `seo/log.md` the day it goes live. Community replies follow
  `GTM.md` section 5: drafted first, approved in chat.

### Task 10: pick the one page and run the four-pass checkup (Phase B)

**Gate:** Search Console shows impressions for at least one target query in two consecutive weekly
pulls, or day 45 of `PLAN.md` section 1 arrives, whichever comes first. Before the gate there is
nothing to pick.

- [ ] **Pick.** There is one page, so the pick is which query the docs page targets: the query
  from `seo/queries.md` with impressions and a position between 5 and 20 (the article's "just below
  view"). A supporting page is proposed only when a dataset query shows impressions while the docs
  page sits low because the results want a data table or an article, not a reference page. Then
  propose one, for example the year's holiday list as a table with the decree and the API call,
  linking to the docs. It is built only if the live results say so, and it brings the sitemap with
  it (Task 6).
- [ ] **Access:** Search Console URL Inspection and Page Indexing; PageSpeed Insights on mobile,
  recording only failures a visitor would feel.
- [ ] **Competition:** read the top 10 results for the chosen query in full (Firecrawl's free tier
  or page fetches). Record what they cover that Refnusa does not and what Refnusa says better, each
  with its URL and date.
- [ ] **AI answers:** the first line under each heading of the page answers it, including the
  endpoint intros (what it returns, from which instrument); headings match how developers ask; each
  section stands alone; name and descriptions match every listing; web search shows where the
  topic is discussed and where Refnusa is missing; Bing's AI Performance report shows which pages
  are cited.
- [ ] **Conversion path:** the connect line and a curl example sit at the top (Task 3); the Task 2
  tag counts the calls; in-page links lead from the sections that get traffic to the connect line.
- [ ] Write `seo/reports/<date>-docs-page.md`: fixes ranked, one first change recommended, every
  claim with its URL.

### Task 11: ship one change (Phase B)

**Agent:** implementer (sonnet), after the operator's yes on the recommended change. The planner
writes the Files and test code into this task once Task 10 has named the change.

- [ ] Test first, harness green, commit, deploy from a clean export, check it live.
- [ ] Log the date, the exact change and the commit hash in `seo/log.md`. Freeze everything else on
  the page for at least two weeks.

### Task 12: the weekly loop (Phase B, folded into PLAN.md section 8)

No scheduled agent. The consoles need a signed-in browser, which only the main session has, and
`PLAN.md` section 8 already pulls the five KPIs on the first session of each week. That ritual
gains four steps:

- [ ] Read the search numbers (clicks, impressions and position for the target queries; Bing AI
  citations) and the Task 2 counts into `seo/state.json` next to the baseline, and add the context
  line to the status log.
- [ ] Compare with the numbers from before the last change, only once two weeks have passed since
  it; read search and calls together.
- [ ] Check the page still renders and answers 200 (the harness and `deploy.sh check`).
- [ ] Propose at most one change with its evidence, wait for the operator's yes, then Task 11
  again. Append every reading and every decision to `seo/log.md`.

A scheduled run is added only if the operator asks for it, once a Search Console API credential
exists.

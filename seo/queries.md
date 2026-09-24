# Refnusa target queries and who ranks now

Source plan: `docs/superpowers/plans/2026-09-24-refnusa-seo-aeo.md`, Task 4. Read-only research: nothing
below was scraped into `data/`, nothing was posted, and no account was signed into or created.

Method: Google web search, Indonesian locale (`hl=id&gl=id`), read with the "Web" results filter
(`udm=14`) so the organic list shows without the AI Overview panel in the way; the AI Overview is
recorded separately where it appears. No CAPTCHA was shown, so the WebSearch and DuckDuckGo fallback
was not needed. Every result below was checked 2026-09-24. No search volumes appear anywhere in this
file: there is no paid tool for them, and no figure is estimated.

## Candidate queries

At least two per dataset (`server/datasets.mjs`), in Indonesian and in English, plus queries that cross
datasets. Six are researched in full below; the rest are listed here for Task 10 to check against
Search Console impressions once there are any.

| Dataset | Indonesian | English |
|---|---|---|
| holidays | api hari libur nasional 2026 | indonesia public holidays api |
| wages_ump | api ump 2026 | indonesia minimum wage api |
| wages_umk | api umk 2026 kabupaten kota | indonesia city minimum wage api |
| wilayah | api kode wilayah indonesia | indonesia administrative region api |
| postal_codes | api kode pos indonesia | indonesia postal code api |
| tax_pph21_ter | api tarif ter pph 21 | indonesia pph 21 withholding tax api |
| tax_ptkp | api ptkp pph 21 | indonesia non-taxable income ptkp api |
| prayer_times | api jadwal sholat | indonesia prayer times api |
| plate_prefixes | kode plat nomor kendaraan indonesia | indonesia vehicle plate code api |

Cross-cutting, not tied to one dataset: cek nik api, validate indonesian nik api, mcp server indonesia,
indonesia reference data api.

## The six researched queries

Chosen for integration intent and spread: holidays, wilayah and postal codes are used by most
Indonesian business apps; prayer times sits in a crowded, established niche worth measuring against;
NIK checks carry commercial intent and a distinct field of competitors; the MCP-specific phrase tests
whether the server side of Refnusa is a real advantage anywhere search can see it. Wages, the other tax
table and plate prefixes stay in the candidate list above for now.

### 1. api hari libur nasional 2026

| Who ranks | What it covers | What Refnusa covers better | What Refnusa lacks | Checked |
|---|---|---|---|---|
| [Google AI Overview](https://www.google.com/search?q=api+hari+libur+nasional+2026&hl=id&gl=id) | Names three sources in the generated answer: Tanggal Merah API, "API Libur Nasional Indonesia" (api.kemendesa.link), and the GitHub repo APIHariLibur_V2 | Not applicable, this is a summary of other results | Not applicable | 2026-09-24 |
| [api.kemendesa.link](https://api.kemendesa.link/libur-nasional) | Free REST API, holidays and cuti bersama only, cites SKB 3 Menteri 2026, an interactive calendar page, fields for civic, religious and cuti bersama | Bundles 8 more datasets under one MCP and REST surface; names the decree per record through `/v1/datasets` and `check_holiday` | An interactive calendar page; a "latest year" endpoint that takes no year argument | 2026-09-24 |
| [Tanggal Merah API](https://upset.dev) | Free, open source, 3 endpoints (list by year or month, check one date, list available years), a single `is_off_day` boolean | Bundles 8 more datasets; a live MCP tool an agent can call, not only REST | A single-boolean "day off" convenience field; an available-years endpoint | 2026-09-24 |
| [API Indonesia, hari libur](https://apiindonesia.id/produk/hari-libur) | One of 3 "main products" (with wilayah and prayer times) on a paid, 9-plus-product platform; signup and an API key required, 3,000 free credits then paid | No signup or API key at any point; tax and NIK/plate datasets this platform does not list | Schools, campuses, hospitals, trademark registry and earthquake datasets this platform bundles alongside holidays | 2026-09-24 |
| [guangrei/APIHariLibur_V2](https://github.com/guangrei/APIHariLibur_V2) | Open source, a static `calendar.min.json` file kept up by the community | A live queryable API and MCP server, not a file to download and parse | Not applicable, different category | 2026-09-24 |
| [Holiday API](https://holidayapi.com/countries/2026/indonesia) | A global commercial holiday API; Indonesia is one of over 100 countries | Sourced to the Indonesian decree rather than a generic global feed; free with no signup | Coverage of any country besides Indonesia (not a gap for Refnusa's audience) | 2026-09-24 |
| Bank Indonesia PDF (`bi.go.id/Kalender-Libur-BI-2026`) and a university blog post (`s3pendsains.fmipa.unesa.ac.id`) | Plain calendar listings of the 2026 dates for the general public, no API | Not applicable, different audience | Not applicable | 2026-09-24 |

**Verdict:** the results mix two content types. The AI Overview and most developer-facing results
(Tanggal Merah API, api.kemendesa.link, the API Indonesia product page, the GitHub file) are API
reference pages; a central bank PDF and a university blog post are plain data-table listings for the
general public, not developers. That split is the trigger Task 10 names for a supporting page: a table
of the 2026 dates with the decree and the API call, linking to the docs, would reach the listing half
of the query that a reference page alone does not.

### 2. api kode wilayah indonesia

| Who ranks | What it covers | What Refnusa covers better | What Refnusa lacks | Checked |
|---|---|---|---|---|
| [Wilayah.id](https://wilayah.id) | Free static JSON API, 4 levels (province to village), sourced from the same upstream repo (cahyadsn/wilayah) Refnusa uses, data dated 2025-07-04 | Postal codes in the same surface; a live queryable API rather than pre-generated files | Nothing structural; its plain 4-level JSON is simpler for a bare lookup | 2026-09-24 |
| [emsifa/api-wilayah-indonesia](https://github.com/emsifa/api-wilayah-indonesia) | The dominant reference: 749 stars, 1.4k forks, free, MIT, no API key, weekly auto-update; adds postal codes, lat/lng, elevation, population, area and full polygon boundaries; ships a CLI and an installable SKILL.md for coding agents | A live MCP tool an agent calls directly, no skill file to install first; 8 other datasets in the same surface | Polygon boundaries, lat/lng, elevation, population and area figures; the scale of pre-built endpoints (201,309) | 2026-09-24 |
| [kodewilayah.web.id](https://kodewilayah.web.id) | An interactive lookup site, click through province to kelurahan, not an API | A real API a program can call | Not applicable | 2026-09-24 |
| `sipedas.pertanian.go.id/api/wilayah` and `source.imigrasi.go.id/maestro/api-wilayah-in...` | Two live `.go.id` pages: the Ministry of Agriculture's own wilayah API docs, and Immigration's internal mirror of emsifa's repo | Both confirm government agencies reuse the same open data Refnusa's own source (cahyadsn) provides, rather than compete on data quality | Not applicable | 2026-09-24 |
| [LokaID](https://lokaid.gilangpratama.id) | An indie live REST API (province to desa), a bilingual Indonesian and English site, pitched at address validation and forms | 8 more datasets in the same surface; an MCP interface | Not applicable on its landing page | 2026-09-24 |
| [cahyadsn/wilayah](https://github.com/cahyadsn/wilayah) | Refnusa's own upstream data source, ranking directly as a raw PHP and MySQL data table | A served, queryable API and MCP server built on this data | Not applicable, this is the raw source, not a competing product | 2026-09-24 |

**Verdict:** the top of the results is entirely API reference and documentation: a static-JSON API, an
open-source generator whose README doubles as full API docs, an indie REST wrapper, and two government
API docs pages. No blog articles or listicles appear near the top, so a Refnusa docs page already
matches the content type that ranks here. The obstacle is authority and completeness (749 GitHub stars,
polygon and population data, government mirrors of the same source), not format, so no supporting page
is indicated.

### 3. api kode pos indonesia

| Who ranks | What it covers | What Refnusa covers better | What Refnusa lacks | Checked |
|---|---|---|---|---|
| [Kodepos Indonesia](https://kodepos.posindonesia.co.id) | The state postal company's own citizen lookup site, search by province down to village, not a public API | An actual API a program can call | Not applicable | 2026-09-24 |
| [sooluh/kodepos](https://github.com/sooluh/kodepos) | Open source postal code search API by place name, Fastify, hosted on Vercel | A live MCP server alongside REST; 8 other datasets | Not applicable | 2026-09-24 |
| [CariKodePos.ID](https://carikodepos.id/api/docs) | Free forever, no registration or API key, CORS enabled, 83,000-plus postal codes; adds geo "nearby" search by coordinates, autocomplete, bulk lookup of up to 1,000 entries, a trending-queries endpoint, and its own articles for search traffic | 8 other datasets in the same MCP and REST surface | Geo/nearby search, autocomplete, bulk lookup, a trending endpoint; its postal code dataset only offers forward lookup by wilayah code and reverse lookup by postal code | 2026-09-24 |
| [Geoapify](https://www.geoapify.com/postcode-api) | A global postcode API, Indonesia is one of many countries, paid | Free, Indonesia-specific sourcing | Not applicable | 2026-09-24 |
| [codestorm-official/kodepos-api](https://github.com/asepscareer/kodepos-api) | Another open source Indonesia postal code project | A live MCP server; 8 other datasets | Not applicable | 2026-09-24 |
| [Kode Pos API](https://www.kodepos.dev) | A paid, credit-based platform built for AI agents and automation: the same postal code data over REST, GraphQL and an MCP server usable from n8n, Make and other MCP clients; 500 free credits a month, then paid per credit | Free with no credits or API key at all; 8 other datasets in the same MCP surface | GraphQL, as a second query interface next to REST and MCP | 2026-09-24 |
| `api-ninjas.com` (Indonesia Kode Pos API) | A global multi-API platform, Indonesia postal codes is one endpoint among many, paid tiers | Free, Indonesia-specific | Not applicable | 2026-09-24 |
| Pos Indonesia blog post and a Google Play app listing | A consumer how-to article and a mobile lookup app, not developer facing | Not applicable, different audience | Not applicable | 2026-09-24 |

**Verdict:** position one is the postal company's own lookup tool, a data-table page rather than an
API; the rest of the top ten alternates between open-source repos and REST APIs of increasing
sophistication, with a how-to article and a consumer app at the bottom. The docs page format is right,
since API references dominate the developer-facing results, but the strongest free competitor
(CariKodePos.ID) and a paid MCP-native one (Kode Pos API) both go beyond forward and reverse lookup
with geo search, autocomplete and bulk queries; matching that reaches further than a supporting page
would.

### 4. api jadwal sholat

| Who ranks | What it covers | What Refnusa covers better | What Refnusa lacks | Checked |
|---|---|---|---|---|
| [EQuran.id, jadwal shalat](https://equran.id/apidev/shalat) | Free, part of a wider API hub, 517 kabupaten/kota across 34 provinces, a monthly schedule endpoint plus a separate Ramadan-only imsakiyah variant, states its source as Bimas Islam Kementerian Agama RI | 8 other datasets in one MCP and REST surface | The explicit claim of ministry-sourced data (Refnusa discloses its prayer times are hisab-computed, not an official Kemenag feed); a Ramadan-specific endpoint | 2026-09-24 |
| [API Muslim v3](https://api.myquran.com/doc) | Free, comprehensive (prayer times, Quran text, Hadith, Hijri calendar conversion, qibla direction, other tools), a full OpenAPI reference with request samples in 7 languages, sourced from bimasislam.kemenag.go.id, a public Telegram channel | Prayer times sit alongside unrelated datasets (wages, tax, wilayah) this API has no reason to add | Quran, Hadith, qibla and Hijri-calendar tools; multi-language code samples; a community channel | 2026-09-24 |
| [renomureza/waktu-sholat](https://github.com/renomureza/waktu-sholat) | Open source prayer time REST API, province and city hierarchy | A live MCP server; 8 other datasets | Not applicable | 2026-09-24 |
| [AlAdhan](https://aladhan.com/prayer-times-api) | A well-known global prayer times API, by coordinates, city, address or timezone, with a choice of calculation method | An Indonesian administrative hierarchy (kabupaten/kota) rather than raw coordinates | A choice of calculation method; address-based lookup | 2026-09-24 |
| [Bimas Islam Kemenag](https://bimasislam.kemenag.go.id/jadwalshalat) and a regional office post (`agama.denpasarkota.go.id`) | The ministry's own schedule page, plus a regional Kemenag office stating a signed application letter is required for official API access | A self-service API with no application process | The claim of being the official feed itself | 2026-09-24 |
| [muava12/api-jadwal-shalat-kemenag](https://github.com/muava12/api-jadwal-shalat-kemenag) | A third party project that scrapes the ministry site to make it self-service | Not applicable | Not applicable | 2026-09-24 |
| A Facebook PHP Indonesia thread and a Python tutorial (BISA AI) | Community discussion and an educational walkthrough, not products | Not applicable | Not applicable | 2026-09-24 |

**Verdict:** most of the page is API reference and documentation, led by two mature, free,
well-documented competitors that both claim direct Kemenag sourcing, then open-source repos, a global
aggregator, and the ministry itself (self-service only by written request, per a regional office's own
post). The format is right for a docs page; the two leaders are more complete (multi-tool Islamic APIs,
professional OpenAPI docs, official-sourcing claims) than Refnusa's single hisab-computed endpoint,
which discloses it is not an official feed.

### 5. cek nik api

| Who ranks | What it covers | What Refnusa covers better | What Refnusa lacks | Checked |
|---|---|---|---|---|
| Postman, "Get NIK" (single public request) | A shared request from one person's public workspace, not a maintained product | A documented, maintained endpoint | Not applicable | 2026-09-24 |
| [api.kaltimprov.go.id, Berau Disdukcapil](https://api.kaltimprov.go.id/berau/disdukcapil) | A live East Kalimantan provincial government endpoint returning full resident detail by NIK, not a structure check | Structure and region checking only, with the NIK never logged; no resident personal data returned or stored | Not applicable, this is a different kind of product (a population lookup, which Refnusa does not attempt) | 2026-09-24 |
| `mychaelgoapi.docs.apiary.io`, KTP Collection | A third-party doc for a KTP lookup service of unclear provenance | A documented, sourced dataset | Not applicable | 2026-09-24 |
| [GitHub topics: nik](https://github.com/topics/nik) | Community Python and Flask projects that parse NIK structure: region, birth date, gender | A live MCP and REST endpoint, not a library to install | Not applicable | 2026-09-24 |
| A 7-year-old Facebook PHP Indonesia thread | Developers working out the NIK digit structure by hand, comments only, no API | A documented, maintained endpoint doing the same check | Not applicable | 2026-09-24 |
| [Glair Vision, Basic Verification](https://docs.glair.ai) | A commercial eKYC vendor: verifies NIK, name and other KTP fields against the Dukcapil database, paid, enterprise-oriented | Free, no signup, explicit that it checks structure and region only | Real identity verification against Dukcapil, a different, regulated product Refnusa does not attempt | 2026-09-24 |
| [PELITA, Kemendagri open data](https://pelita.kemendagri.go.id/dataset/api) | An aggregate national dataset on NIK ownership by age group, yearly, not a per-NIK lookup | A per-request lookup API | Not applicable, a different kind of dataset | 2026-09-24 |
| Voice of ASIA, on api.co.id | Reports that api.co.id (a 21-product Indonesian API platform, 8,000-plus users) sells real Dukcapil name, NIK and birth date matching with Privy at Rp 4,000 per check | Free; not a paid per-check product | Real Dukcapil matching, which is what this product sells and Refnusa does not attempt | 2026-09-24 |
| [GlianaAI, cek NIK](https://ai.glianalabs.com/api/cek-nik) | Was a free, no-key, structure-only checker (region, birth date, gender), the closest free equivalent to `validate_nik`; the page now returns 404 and the domain has repositioned as a general AI inference marketplace | A live, current equivalent of what this page used to offer | Not applicable | 2026-09-24, page gone |
| [apidoc.bukittinggikota.go.id](https://apidoc.bukittinggikota.go.id/sbh/public) | A city government API doc, "Cek Data Penduduk by NIK", a real resident lookup, not a structure check | Structure and region checking without exposing resident data | Not applicable, a different kind of product | 2026-09-24 |

**Verdict:** the top ten splits between two intents the phrase conflates: real identity verification
against the Dukcapil population database (several live `.go.id` endpoints exposing resident data, a
Postman request, a commercial eKYC vendor, and a paid provider's launch announcement) and structural
NIK parsing (a GitHub topic, an old Facebook thread, and one free tool whose page is now gone). No
single well-optimized, currently live page dominates the way the leaders in the other queries do;
several results are thin, local to one city or province, years old, or dead. This is reference and
raw-endpoint territory, not articles, and the weak, scattered field makes it the most approachable of
the six for Refnusa's existing `validate_nik` documentation, provided the page states plainly that it
checks structure and region, not identity, so it is not mistaken for the paid Dukcapil-matching
products.

### 6. mcp server indonesia

| Who ranks | What it covers | What Refnusa covers better | What Refnusa lacks | Checked |
|---|---|---|---|---|
| [sko.dev](https://sko.dev/mcp-model-context-protocol) | An Indonesian-language explainer of what MCP is, not a product | Not applicable | Not applicable | 2026-09-24 |
| [IBM](https://www.ibm.com/how-to-build-an-mcp-server) | A generic tutorial on building an MCP server, no Indonesia connection | Not applicable | Not applicable | 2026-09-24 |
| [mcpservers.org, "Awesome MCP Servers"](https://mcpservers.org) | A directory of MCP servers, led in the snippet by Supabase's official one | Not a competitor, a listing Task 9 targets for Refnusa's own entry | Not applicable | 2026-09-24 |
| Google, Microsoft and Cloudflare vendor pages | Official pages explaining or hosting each vendor's own MCP server or tooling, all global | Not applicable | Not applicable | 2026-09-24 |
| [Apidog, "10 Server MCP Terbaik"](https://apidog.com/blog/top-10-mcp-servers-3) | A listicle of top MCP servers (file system, GitHub, Slack, and others), Indonesian language, no Indonesia-data entries visible | Not a competitor, a listing this kind of article could add Refnusa to | Not applicable | 2026-09-24 |
| A LinkedIn explainer and a Kimi.ai showcase page | General MCP education and an AI research tool page | Not applicable | Not applicable | 2026-09-24 |

**Verdict:** the entire page is education and vendor content about MCP as a technology (what it is, how
to build one, each vendor's own global server, best-of listicles), so nothing here competes with
Refnusa's MCP server for Indonesian data directly. That is also the problem: the phrase carries little
of the integration intent the plan is targeting, since a developer who wants Indonesia data through MCP
is unlikely to search this exact generic phrase. The realistic path to being found is Task 9's listings
(Smithery, Glama, PulseMCP, mcp.so) and inclusion in articles like Apidog's, not ranking organically for
`mcp server indonesia` itself.

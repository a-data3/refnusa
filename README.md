# Refnusa

Indonesia: holidays, wages, regions, postal codes, tax, prayer, NIK/plate checks.

## What is Refnusa?

Refnusa is a free REST API and MCP server for Indonesian reference data, for developers building
AI agents and for HR, payroll and e-commerce apps: public holidays and cuti bersama, minimum
wages, region and postal codes, income tax tables, prayer times, and NIK and plate checks. Every
record names its source instrument and effective date, so freshness is verifiable, not a
marketing claim.

- Live at `https://refnusa.dev`
- REST under `/v1/`; MCP at `/mcp` (Streamable HTTP, stateless JSON-RPC)
- Also: `/health`, `/v1/datasets`, `/openapi.json`, `/changelog.json`, `/changelog.xml` (Atom), `/data/` (catalogue and downloads), `/sorotan/`, `/id/` (Indonesian summary)
- No key, no account. 60 requests a minute per client.

## How do I connect it to Claude or another MCP client?

Refnusa is a remote MCP server at `/mcp` over Streamable HTTP: stateless JSON-RPC 2.0, no session
to manage, no install and no key.

Claude Code:

```
claude mcp add --transport http refnusa https://refnusa.dev/mcp
```

Any other MCP client that reads a JSON config:

```json
{
  "mcpServers": {
    "refnusa": {
      "type": "http",
      "url": "https://refnusa.dev/mcp"
    }
  }
}
```

## How do I call it over REST?

Plain HTTPS, JSON responses, no key. Each client gets 60 requests a minute (see Limits and
errors below).

Public holidays for 2026:

```
curl "https://refnusa.dev/v1/holidays?year=2026"
```

The 2026 provincial minimum wage (UMP) for DKI Jakarta:

```
curl "https://refnusa.dev/v1/wages/ump?year=2026&province_code=31"
```

Checking a NIK (made-up example number; send it in the POST body, never as a query string):

```
curl -X POST "https://refnusa.dev/v1/validate/nik" \
  -H "content-type: application/json" \
  -d '{"nik":"3171010101900001"}'
```

## What data does it cover, and from which decree?

Twenty datasets. Each has a page at `/data/<slug>/` with its publisher, source link, licence, last
check, update cadence, a one-line caveat, the rule when data is missing, a sample, and CSV, JSON
and XLSX downloads where the data is stored. `/data/` lists them all with a status that is
recomputed in the browser from the last-checked date.

| Dataset | Publisher | Rows | Status | Page |
|---|---|---|---|---|
| Hari libur nasional dan cuti bersama | Menteri Agama, Menteri Ketenagakerjaan dan Menteri PANRB (SKB 3 Menteri) | 51 | Loaded | `/data/hari-libur-nasional/` |
| Upah minimum provinsi (UMP) | Gubernur setiap provinsi; Badan Pusat Statistik untuk tabel tahunan | 38 | Loaded | `/data/upah-minimum-provinsi/` |
| Upah minimum kabupaten/kota (UMK) | Gubernur setiap provinsi; portal data resmi pemerintah daerah; BPS provinsi | 170 | Partial | `/data/upah-minimum-kabupaten-kota/` |
| Kode wilayah administrasi | cahyadsn/wilayah (GitHub), mengikuti Kepmendagri tentang kode wilayah | 91,599 | Loaded | `/data/kode-wilayah/` |
| Kode pos per kelurahan dan desa | cahyadsn/wilayah_kodepos (GitHub), dari data Kemendagri dan Pos Indonesia | 83,762 | Loaded | `/data/kode-pos/` |
| Tarif efektif rata-rata PPh 21 (TER) | Pemerintah Republik Indonesia (PP 58/2023); Kementerian Keuangan (PMK 168/2023) | 125 | Loaded | `/data/tarif-efektif-pph21/` |
| Penghasilan tidak kena pajak (PTKP) | Kementerian Keuangan (PMK 101/PMK.010/2016) | 12 | Loaded | `/data/ptkp/` |
| Jadwal sholat, dihitung | Refnusa (hitungan sendiri); sudut Subuh merujuk Ditjen Bimas Islam, Kemenag | 514 | Loaded | `/data/jadwal-sholat/` |
| Kode wilayah plat nomor kendaraan | Kepolisian Negara Republik Indonesia (Perpol 7/2021) | 57 | Loaded | `/data/kode-plat-nomor/` |
| Sandi bank | Otoritas Jasa Keuangan (OJK) | 105 | Loaded | `/data/sandi-bank/` |
| Harga BBM bersubsidi dan penugasan | Kementerian Energi dan Sumber Daya Mineral (Kepmen ESDM 218.K/MG.01/MEM.M/2022) | 3 | Partial | `/data/harga-bbm/` |
| Tarif paspor dan visa kunjungan | Kementerian Hukum dan HAM, Direktorat Jenderal Imigrasi (PP 45/2024) | 20 | Partial | `/data/tarif-paspor-visa/` |
| Klasifikasi Baku Lapangan Usaha Indonesia (KBLI 2020) | Badan Pusat Statistik (Peraturan BPS 2/2020) | 2,710 | Loaded | `/data/kbli-2020/` |
| Tarif PPN, bea meterai dan cukai hasil tembakau | Kementerian Keuangan; Dewan Perwakilan Rakyat dan Presiden (UU 10/2020) | 24 | Partial | `/data/tarif-ppn-meterai-cukai/` |
| Tarif ojek online per zona | Kementerian Perhubungan (KP 667/2022) | 3 | Partial | `/data/tarif-ojek-online/` |
| Zakat fitrah dan nisab zakat penghasilan 2026 | Badan Amil Zakat Nasional (BAZNAS) | 6 | Partial | `/data/zakat/` |
| Harga eceran tertinggi: beras dan LPG 3 kg | Badan Pangan Nasional; Gubernur Jawa Timur | 17 | Partial | `/data/harga-eceran-tertinggi/` |
| Harga pangan pokok per provinsi (PIHPS Nasional) | Bank Indonesia (PIHPS Nasional) | 34,641 | Partial | `/data/harga-pangan/` |
| Iuran BPJS Ketenagakerjaan dan BPJS Kesehatan | Pemerintah Republik Indonesia; BPJS Ketenagakerjaan untuk batas upah JP | 20 | Loaded | `/data/iuran-bpjs/` |
| Statistik wilayah BPS | Badan Pusat Statistik (BPS) | 12,542 | Partial | `/data/statistik-wilayah-bps/` |

Rows are counted by the build (`/v1/datasets`); call that route for the current numbers. The
wage datasets also return `years`, the list of years loaded. NIK checks use the wilayah dataset
for region lookup; the digit-layout source is PP 40/2019 Pasal 31 ayat (1), cited on every response.

## What are the endpoints and MCP tools?

35 REST endpoints and 33 MCP tools, generated from one route table (`server/routes.mjs`). A
machine-readable spec is at `/openapi.json`. `resources/list`, `prompts/list` and
`resources/templates/list` answer with empty lists.

### REST endpoints

- `GET /v1/datasets` (MCP `list_datasets`): Coverage and status of every dataset: status, row count, source instrument, effective date, publisher, official source URL, last check, data period, cadence, maximum age, next expected update, and the catalogue page. The licence, caveat and fallback fields are Indonesian text.
- `GET /v1/holidays` (MCP `get_holidays`): Public holidays (libur nasional) and joint leave days (cuti bersama) for one year, from that year's SKB 3 Menteri decree.
- `GET /v1/holidays/:date` (MCP `check_holiday`): Whether one date is a public holiday or cuti bersama, with the decree it was checked against. Weekends count only when the decree names them.
- `GET /v1/wages/ump` (MCP `get_ump`): Provincial minimum wage (UMP) for one year (default: the newest loaded), all provinces or one province. For 2026, 29 provinces cite the governor decree and 9 the BPS table; 1997 to 2025 rows cite the BPS yearly table (2017 and Jawa Barat 2016: BPS Statistik Indonesia 2018, Tabel 3.2.23).
- `GET /v1/wages/ump/history` (MCP `get_ump_history`): Every loaded year of the provincial minimum wage (UMP) for one province, oldest first, each row with its source (governor decree or BPS table) and URL. 1997 to 2026. Without province_code: the same rows for all provinces in one response, ordered by province then year (for charts and bulk analysis).
- `GET /v1/wages/umk` (MCP `get_umk`): Regency or city minimum wage (UMK) for one year. With regency_code: that kabupaten/kota (default year: its newest). Without it: every kabupaten/kota with a confirmed figure for the year (default: the newest loaded), in one response, optionally limited to one province_code.
- `GET /v1/wages/umk/history` (MCP `get_umk_history`): Every loaded year of the regency or city minimum wage (UMK) for one kabupaten/kota, oldest first, each row with its source instrument and URL: a governor decree, or for some regions the open-data portal of the regional government (source_instrument then starts with Portal and notes that the dataset has no decree number). Covers Jawa Barat 2023 to 2026, Jawa Tengah 2022 to 2026, Jawa Timur 2024 to 2026, a few Riau and Bali regions for 2024, Kalimantan Barat (2019, 2022, 2025), Banten (2020 to 2024), seven Sumatera Selatan regions (2024), five Kalimantan Timur regions (Berau, Kutai Barat, Kutai Timur, Penajam Paser Utara, Samarinda), six Magelang-area regions 2014 to 2020, Kota Tegal 2021 and Rembang (2010, 2019). Where no decree or portal row exists, BPS provincial tables fill in (source_instrument then starts with BPS table, one amount per year, no decree number or effective date): Sumatera Utara 2015 to 2024, Kepulauan Riau 2016 to 2025, Jawa Tengah 2017 to 2021, Banten 2014 to 2019, Nusa Tenggara Timur 2016 to 2025 (not 2019), Lampung 2017 to 2025, DI Yogyakarta 2016 to 2025, plus UMK 2026 for Nusa Tenggara Timur and 12 Lampung regions.
- `GET /v1/wilayah` (MCP `get_wilayah`): Administrative regions: the 38 provinces, the children of one parent code, or one region by code.
- `GET /v1/wilayah/:code`: One administrative region by code.
- `GET /v1/postal-codes/reverse`: Regions that carry one postal code.
- `GET /v1/postal-codes/:wilayah_code` (MCP `get_postal_code`): Postal codes of one kelurahan or desa by its wilayah code.
- `GET /v1/tax/pph21-ter` (MCP `get_pph21_ter`): PPh 21 effective average rate (TER) bracket for a monthly gross income and TER category A, B or C, per PP 58/2023.
- `GET /v1/tax/pph21-ter/brackets`: Every PPh 21 TER bracket (lower and upper monthly income, rate) of category A, B or C, or all three when no category is given.
- `GET /v1/tax/ptkp` (MCP `get_ptkp`): Annual non-taxable income (PTKP) for a taxpayer status such as TK/0 or K/1.
- `GET /v1/prayer-times` (MCP `get_prayer_times`): Prayer times for one kabupaten/kota and date, computed by a documented hisab method; not an official Kemenag feed.
- `GET /v1/bpjs-rates` (MCP `get_bpjs_rates`): BPJS contribution rates as a percent of monthly wage, per program (JHT, JP, JKK, JKM, JKP, JKN), with the decree behind each rate. JKK serves the PP 6/2025 bands; the 2026 JP wage cap is Rp10.547.400 (the BPJS article 18913 says Rp10.547.000, see the row note).
- `GET /v1/bank-codes` (MCP `get_bank_codes`): Three-digit bank codes (Sandi Bank) of the commercial and sharia banks on the OJK head-office list of June 2026, by code or by part of the bank name; no argument lists all 105.
- `GET /v1/fuel-prices` (MCP `get_fuel_prices`): Retail price per litre of the subsidised and special-assignment fuels (Solar, minyak tanah, RON 90) from Kepmen ESDM 218.K/MG.01/MEM.M/2022. Non-subsidised fuels are not included.
- `GET /v1/food-prices/commodities` (MCP `list_food_commodities`): The 10 staple food groups and their 21 items that PIHPS Nasional (Bank Indonesia) reports per province, with code, Indonesian and English name, unit (Rp/kg), the markets (tradisional, modern) that have a price on the newest day, and for the groups the first and last month of the monthly series.
- `GET /v1/food-prices/latest` (MCP `get_food_prices_latest`): Latest PIHPS Nasional (Bank Indonesia) price of a staple food per province, in Rp/kg, on the newest observation day, plus PIHPS national averages. Covers the 10 groups and 21 items. Without market you get one row per province and commodity: the traditional-market (tradisional) price when it exists, otherwise the modern-market price; each row names its market and day. Traditional markets report for fewer provinces than modern ones. Pass market for one market only. Filter by commodity, province and market. With month (YYYY-MM): the monthly series price instead, for the 10 groups in traditional markets only.
- `GET /v1/food-prices/series` (MCP `get_food_price_series`): Monthly PIHPS Nasional (Bank Indonesia) price series, in Rp/kg, for one province and one staple food from May 2017; each point is the price on the first day of the month with data (observed_on). Optional from and to months.
- `GET /v1/passport-fees` (MCP `get_passport_fees`): Imigrasi PNBP fees from PP 45/2024: passport (biasa 5 and 10 years, electronic and non-electronic, SPLP, same-day service) and visa kunjungan (single and multiple trip). Government fee only.
- `GET /v1/kbli` (MCP `search_kbli`): Search the KBLI 2020 business-field classification (Peraturan BPS 2/2020) by part of the title or a code prefix, optionally one of its five levels (kategori, golongan_pokok, golongan, subgolongan, kelompok). Returns code, level, parent and title; fetch one code for its description.
- `GET /v1/kbli/:code` (MCP `get_kbli`): One KBLI 2020 entry by code (a letter A to U, or 2, 3, 4 or 5 digits) with its description, its ancestors up to the kategori and its children.
- `GET /v1/tax-rates` (MCP `get_tax_rates`): Tax and duty rates, each with its decree: PPN 12% and the 11/12 DPP (PMK 131/2024), Bea Meterai tariff and threshold (UU 10/2020), and the domestic cukai hasil tembakau table (PMK 97/2024 Lampiran I).
- `GET /v1/ojol-tariffs` (MCP `get_ojol_tariffs`): Ride-hailing motorbike fare limits per zone (per-km lower and upper bound, minimum fare for the first 4 km) from KP 667/2022. A 2026 decision may supersede it; see the dataset note.
- `GET /v1/zakat` (MCP `get_zakat`): BAZNAS RI 2026 zakat figures: fitrah (SK 14/2026) and the nisab and rate of zakat penghasilan dan jasa (SK 15/2026).
- `GET /v1/het-prices` (MCP `get_het_prices`): Harga eceran tertinggi: beras medium and premium by wilayah (Keputusan Kepala Bapanas 299/2025) and LPG 3 kg in Jawa Timur (Kepgub 801/2024).
- `GET /v1/stats/indicators` (MCP `list_stat_indicators`): Regional statistics from BPS tables: the indicator ids with unit, level (province or kabupaten/kota), every period available, source table and caveats. Includes unemployment (TPT), poverty and poverty lines, HDI (IPM), wages, population, GRDP per capita, life expectancy and monthly inflation and CPI (inflation_mom, inflation_yoy, inflation_ytd, cpi for provinces; inflation_yoy_regency for CPI cities; periods YYYY-MM from 2024-01, base 2022=100). Start here, then call get_stat_values or get_stat_series.
- `GET /v1/stats/values` (MCP `get_stat_values`): One BPS indicator for one period across all regions in a single call (for a map), plus the national figure. Period is YYYY or YYYY-MM as listed by list_stat_indicators; omit it for the latest. A bare year on a semester indicator resolves to the latest period in that year.
- `GET /v1/stats/series` (MCP `get_stat_series`): The time series of one BPS indicator for one region: a province (2 digits), a kabupaten/kota (5 characters like 32.73, hdi_regency and inflation_yoy_regency only) or 00 for Indonesia.
- `GET /v1/faostat/indonesia` (MCP `get_fao_indonesia`): FAOSTAT series for Indonesia: undernourishment, food insecurity, dietary energy and protein supply, and the supply of main staples. FAO methodology and population estimates, not comparable with BPS figures. Call without series for the list, then with series for the values.
- `POST /v1/validate/nik` (MCP `validate_nik`): Checks the structure of a 16-digit NIK and looks up its region digits in the wilayah table. Send the NIK in the JSON body; it is never logged.
- `GET /v1/validate/plate` (MCP `validate_plate`): Checks the format of an Indonesian vehicle plate and names the region of its prefix when the prefix table is loaded.
- `GET /v1/calc/net-salary` (MCP `calculate_net_salary`): Estimated take-home pay from a monthly gross salary: worker BPJS deductions (JHT, JP, JKN), PPh 21 by the PP 58/2023 TER table or the December annual recalculation, and the employer's own contributions, each line with its decree. Give gross, or regency_code to use that kabupaten/kota UMK. An estimate; the employer payslip decides.

### MCP tools

Thirty-two tools are named next to their REST route above. The thirty-third, `reverse_postal_code`,
answers the same lookup as `GET /v1/postal-codes/reverse`. Two more REST routes have no tool of
their own: `GET /v1/wilayah/:code` and `GET /v1/tax/pph21-ter/brackets`.

## What else is on the site?

- `/`: the English API reference. `/id/`: a short Indonesian summary with the dataset table. The
  two pages link to each other and carry reciprocal `hreflang` tags.
- `/data/`: the catalogue and source-status page, with 20 dataset pages and downloads under
  `/data/*.csv`, `.json` and `.xlsx`.
- `/changelog.xml`: Atom feed of data changes (`/changelog.json` is the same list as JSON).
- `/sorotan/`: five data stories, each with its method, caveats and sources.
- `/peta.html`: the wage and food-price map, with year, region compare and purchasing power.
- `/grafik.html`, `/kalkulator-gaji.html`, `/kalkulator-pph21.html`, `/kalkulator-bpjs.html`,
  `/widget/`: charts, calculators and embeddable widgets.
- About 2,700 static region pages: `/ump/`, `/umk/`, `/jadwal-sholat/`, `/libur-nasional/`
  and `/kode-pos/`, with purchasing power and in-province comparisons on the wage pages.

## How fresh is the data?

Every dataset's load history is at `/changelog.json`, newest first, each entry naming its source
instrument, effective date and what changed:

```
curl "https://refnusa.dev/changelog.json"
```

The same list is the Atom feed at `/changelog.xml`. Datasets are re-checked on a calendar, not only when the code changes:

- Holidays: re-ingested every September or October against that year's SKB 3 Menteri decree.
- UMP: re-ingested every December against Kemnaker guidance and the provincial governor decrees.
- Wilayah and postal codes: re-ingested on every Kemendagri wilayah reissue, with the effective date bumped.
- Tax tables (PPh 21 TER and PTKP): re-ingested on every new PMK covering either.
- Food prices (PIHPS Nasional): refreshed weekly on the server. By hand, run `node scripts/fetch-pihps.mjs <rawRoot> --latest` to write the newest-day snapshot (`data/food-prices-latest.tsv` and `data/food-prices.meta.json`), then rebuild.

## What are the limits and errors?

Each client may send 60 requests a minute; past that every route answers 429 with a
`Retry-After` header. The free tier has no monthly cap and needs no key.

| Code | Status | Meaning |
|---|---|---|
| `invalid_parameter` | 400 | A parameter is missing or fails validation. |
| `bad_json` | 400 | The request body is not valid JSON. |
| `not_found` | 404 | No record matches the request. |
| `dataset_not_loaded` | 404 | The dataset behind this route is not loaded yet. |
| `body_too_large` | 413 | The request body is over 64 KB. |
| `rate_limited` | 429 | The client has passed 60 requests in the last minute. |
| `server_error` | 500 | An unexpected error; nothing about the request caused it. |

## How do I run it locally?

Node 24 or newer, no other runtime dependency.

```
npm install
npm run build
npm test
```

`npm run build` runs `scripts/build-db.mjs`, which builds the read-only `build/refnusa.db` SQLite
file from `data/`. `npm test` rebuilds it, builds the site into `build/test-site`, and runs the full
suite (288 tests: the REST and MCP contracts, the rate limit, the freshness check, the page
families and the browser renders).

Build and serve the site:

```
node --disable-warning=ExperimentalWarning scripts/build-site.mjs http://127.0.0.1:8080
node scripts/dev-site.mjs 8080
```

`npm run site` is the same build. To screenshot pages at 375 and 1440 px in light and dark, run
`node scripts/render.mjs http://127.0.0.1:8080 <outDir> name=/path ...`.

Start the server:

```
node server/server.mjs
```

Environment variables, all optional:

- `PORT`: port to listen on. Default 8788.
- `BIND`: address to bind. Default 127.0.0.1.
- `DB_PATH`: path to the SQLite file. Default `build/refnusa.db`.
- `PUBLIC_ORIGIN`: the base URL reported in `/openapi.json`'s server list. Falls back to
  `http://<bind-address>:<port>` when unset.

## Licence and attribution

MIT. See `LICENSE`.

Administrative region codes and postal codes are read from
[cahyadsn/wilayah](https://github.com/cahyadsn/wilayah) and
[cahyadsn/wilayah_kodepos](https://github.com/cahyadsn/wilayah_kodepos), both MIT licensed. Every
other dataset is drawn from a named Indonesian government decree or regulation, cited on each
record and in `/v1/datasets`.

## AI disclosure

Built and run with AI assistance.

## Project documents

The internal document set (plan, product spec, go-to-market notes and session workbook) starts at
`WORKBOOK.md`.

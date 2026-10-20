// One table drives REST and MCP: each entry is one route and, when `tool` is set, one MCP tool.
import { ApiError, requireLoaded } from './core.mjs';
import * as holidays from './handlers/holidays.mjs';
import * as wilayah from './handlers/wilayah.mjs';
import * as postal from './handlers/postal.mjs';
import * as validators from './handlers/validate.mjs';
import * as prayer from './handlers/prayer.mjs';
import * as tax from './handlers/tax.mjs';
import * as wages from './handlers/wages.mjs';
import * as bpjs from './handlers/bpjs.mjs';
import * as banks from './handlers/banks.mjs';
import * as fuel from './handlers/fuel.mjs';
import * as food from './handlers/food.mjs';
import { FOOD_CODES, FOOD_GROUP_CODES, FOOD_MARKETS } from './handlers/food.mjs';
import * as passport from './handlers/passport.mjs';
import * as kbli from './handlers/kbli.mjs';
import * as tables from './handlers/tables.mjs';
import * as stats from './handlers/stats.mjs';
import * as faostat from './handlers/faostat.mjs';
import * as calc from './handlers/calc.mjs';
export { ApiError, requireLoaded };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isRealDate = (s) => DATE_RE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

// Validates and converts the arguments named in `params`; unknown arguments are ignored; messages never repeat a value.
export function validate(params, args) {
  const out = {};
  for (const [name, p] of Object.entries(params)) {
    let v = args[name];
    if (v === undefined || v === null || v === '') {
      if (p.required) throw new ApiError(400, 'invalid_parameter', `${name} is required`);
      continue;
    }
    if (p.type === 'integer') {
      if (!/^-?\d{1,15}$/.test(String(v))) throw new ApiError(400, 'invalid_parameter', `${name} must be an integer`);
      v = Number(v);
      if (p.min !== undefined && v < p.min) throw new ApiError(400, 'invalid_parameter', `${name} must be at least ${p.min}`);
      if (p.max !== undefined && v > p.max) throw new ApiError(400, 'invalid_parameter', `${name} must be at most ${p.max}`);
    } else {
      if (typeof v !== 'string') throw new ApiError(400, 'invalid_parameter', `${name} must be a string`);
      if (v.length > (p.maxLength ?? 64)) throw new ApiError(400, 'invalid_parameter', `${name} is too long`);
      if (p.upper) v = v.toUpperCase();
      if (p.type === 'date' && !isRealDate(v)) throw new ApiError(400, 'invalid_parameter', `${name} must be a real date in YYYY-MM-DD form`);
      if (p.pattern && !p.pattern.test(v)) throw new ApiError(400, 'invalid_parameter', `${name} is not in the expected format (${p.format})`);
      if (p.enum && !p.enum.includes(v)) throw new ApiError(400, 'invalid_parameter', `${name} must be one of ${p.enum.join(', ')}`);
    }
    out[name] = v;
  }
  return out;
}

export async function runTool(db, route, args) {
  return route.handler(db, validate(route.params, args));
}

const YEAR = { type: 'integer', required: true, min: 2000, max: 2100, description: 'Calendar year, for example 2026' };
const WAGE_YEAR = { type: 'integer', min: 1997, max: 2100, description: 'Calendar year, for example 2026; omit for the newest year loaded' };
const WCODE = { type: 'string', pattern: /^\d{2}(\.\d{2}){0,2}(\.\d{4})?$/, format: '2, 5, 8 or 13 characters like 31, 31.71, 31.71.01, 31.71.01.1001', description: 'Kemendagri wilayah code' };

const MONTH = { type: 'string', pattern: /^\d{4}-(0[1-9]|1[0-2])$/, format: 'YYYY-MM like 2026-03' };

export const ROUTES = [
  { method: 'GET', path: '/v1/datasets', tool: 'list_datasets', description: 'Coverage and status of every dataset: status, row count, source instrument, effective date, publisher, official source URL, last check, data period, cadence, maximum age, next expected update, and the catalogue page. The licence, caveat and fallback fields are Indonesian text.',
    params: {},
    handler: (db) => ({ datasets: db.prepare('SELECT dataset, status, row_count, source_instrument, effective_date, note, title, publisher, source_url, source_label, licence, cadence, cadence_note, max_age_days, next_expected, caveat, fallback, catalog_path, last_checked, period_start, period_end FROM datasets').all().map((d) => (d.dataset === 'wages_ump' || d.dataset === 'wages_umk' ? { ...d, years: db.prepare(`SELECT DISTINCT year FROM ${d.dataset} ORDER BY year`).all().map((r) => r.year) } : d)) }) },
  { method: 'GET', path: '/v1/holidays', tool: 'get_holidays', description: 'Public holidays (libur nasional) and joint leave days (cuti bersama) for one year, from that year\'s SKB 3 Menteri decree.',
    params: { year: YEAR },
    handler: holidays.list },
  { method: 'GET', path: '/v1/holidays/:date', tool: 'check_holiday', description: 'Whether one date is a public holiday or cuti bersama, with the decree it was checked against. Weekends count only when the decree names them.',
    params: { date: { type: 'date', required: true, description: 'Date in YYYY-MM-DD form' } },
    handler: holidays.check },
  { method: 'GET', path: '/v1/wages/ump', tool: 'get_ump', description: 'Provincial minimum wage (UMP) for one year (default: the newest loaded), all provinces or one province. For 2026, 29 provinces cite the governor decree and 9 the BPS table; 1997 to 2025 rows cite the BPS yearly table (2017 and Jawa Barat 2016: BPS Statistik Indonesia 2018, Tabel 3.2.23).',
    params: { year: WAGE_YEAR, province_code: { type: 'string', pattern: /^\d{2}$/, format: 'two digits like 31', description: 'Kemendagri province code, optional' } },
    handler: wages.ump },
  { method: 'GET', path: '/v1/wages/ump/history', tool: 'get_ump_history', description: 'Every loaded year of the provincial minimum wage (UMP) for one province, oldest first, each row with its source (governor decree or BPS table) and URL. 1997 to 2026. Without province_code: the same rows for all provinces in one response, ordered by province then year (for charts and bulk analysis).',
    params: { province_code: { type: 'string', pattern: /^\d{2}$/, format: 'two digits like 31', description: 'Kemendagri province code; omit for all provinces' } },
    handler: wages.umpHistory },
  { method: 'GET', path: '/v1/wages/umk', tool: 'get_umk', description: 'Regency or city minimum wage (UMK) for one year. With regency_code: that kabupaten/kota (default year: its newest). Without it: every kabupaten/kota with a confirmed figure for the year (default: the newest loaded), in one response, optionally limited to one province_code.',
    params: { year: WAGE_YEAR, regency_code: { type: 'string', pattern: /^\d{2}\.\d{2}$/, format: 'like 32.73', description: 'Kemendagri kabupaten/kota code; omit to list all' },
      province_code: { type: 'string', pattern: /^\d{2}$/, format: 'two digits like 32', description: 'Kemendagri province code; used only when regency_code is omitted' } },
    handler: wages.umk },
  { method: 'GET', path: '/v1/wages/umk/history', tool: 'get_umk_history', description: 'Every loaded year of the regency or city minimum wage (UMK) for one kabupaten/kota, oldest first, each row with its source instrument and URL: a governor decree, or for some regions the open-data portal of the regional government (source_instrument then starts with Portal and notes that the dataset has no decree number). Covers Jawa Barat 2023 to 2026, Jawa Tengah 2022 to 2026, Jawa Timur 2024 to 2026, a few Riau and Bali regions for 2024, Kalimantan Barat (2019, 2022, 2025), Banten (2020 to 2024), seven Sumatera Selatan regions (2024), five Kalimantan Timur regions (Berau, Kutai Barat, Kutai Timur, Penajam Paser Utara, Samarinda), six Magelang-area regions 2014 to 2020, Kota Tegal 2021 and Rembang (2010, 2019). Where no decree or portal row exists, BPS provincial tables fill in (source_instrument then starts with BPS table, one amount per year, no decree number or effective date): Sumatera Utara 2015 to 2024, Kepulauan Riau 2016 to 2025, Jawa Tengah 2017 to 2021, Banten 2014 to 2019, Nusa Tenggara Timur 2016 to 2025 (not 2019), Lampung 2017 to 2025, DI Yogyakarta 2016 to 2025, plus UMK 2026 for Nusa Tenggara Timur and 12 Lampung regions.',
    params: { regency_code: { type: 'string', required: true, pattern: /^\d{2}\.\d{2}$/, format: 'like 32.73', description: 'Kemendagri kabupaten/kota code' } },
    handler: wages.umkHistory },
  { method: 'GET', path: '/v1/wilayah', tool: 'get_wilayah', description: 'Administrative regions: the 38 provinces, the children of one parent code, or one region by code.',
    params: { level: { type: 'string', enum: ['provinsi', 'kabupaten', 'kecamatan', 'kelurahan'], description: 'Level to list; anything below provinsi needs parent_code' },
      parent_code: { ...WCODE, description: 'List the children of this code' }, code: { ...WCODE, description: 'Return this one region' } },
    handler: wilayah.list },
  { method: 'GET', path: '/v1/wilayah/:code', tool: null, description: 'One administrative region by code.',
    params: { code: { ...WCODE, required: true } },
    handler: wilayah.one },
  { method: 'GET', path: '/v1/postal-codes/reverse', tool: null, description: 'Regions that carry one postal code.',
    params: { code: { type: 'string', pattern: /^\d{5}$/, format: 'five digits', required: true, description: 'Postal code' } },
    handler: postal.reverse },
  { method: 'GET', path: '/v1/postal-codes/:wilayah_code', tool: 'get_postal_code', description: 'Postal codes of one kelurahan or desa by its wilayah code.',
    params: { wilayah_code: { ...WCODE, required: true } },
    handler: postal.forRegion },
  { method: null, path: null, tool: 'reverse_postal_code', description: 'Regions (kelurahan or desa) that carry one postal code.',
    params: { postal_code: { type: 'string', required: true, pattern: /^\d{5}$/, format: 'five digits', description: 'Postal code' } },
    handler: postal.reverse },
  { method: 'GET', path: '/v1/tax/pph21-ter', tool: 'get_pph21_ter', description: 'PPh 21 effective average rate (TER) bracket for a monthly gross income and TER category A, B or C, per PP 58/2023.',
    params: { category: { type: 'string', required: true, upper: true, enum: ['A', 'B', 'C'], description: 'TER category A, B or C' },
      income_idr: { type: 'integer', required: true, min: 0, description: 'Monthly gross income in rupiah' } },
    handler: tax.ter },
  { method: 'GET', path: '/v1/tax/pph21-ter/brackets', tool: null, description: 'Every PPh 21 TER bracket (lower and upper monthly income, rate) of category A, B or C, or all three when no category is given.',
    params: { category: { type: 'string', upper: true, enum: ['A', 'B', 'C'], description: 'TER category A, B or C; omit for all' } },
    handler: tax.terBrackets },
  { method: 'GET', path: '/v1/tax/ptkp', tool: 'get_ptkp', description: 'Annual non-taxable income (PTKP) for a taxpayer status such as TK/0 or K/1.',
    params: { status: { type: 'string', required: true, upper: true, pattern: /^(TK|K|K\/I)\/[0-3]$/, format: 'TK/0 to TK/3, K/0 to K/3, K/I/0 to K/I/3', description: 'PTKP status code' } },
    handler: tax.ptkp },
  { method: 'GET', path: '/v1/prayer-times', tool: 'get_prayer_times', description: 'Prayer times for one kabupaten/kota and date, computed by a documented hisab method; not an official Kemenag feed.',
    params: { city_code: { ...WCODE, required: true, description: 'Kemendagri kabupaten/kota code; a kecamatan or kelurahan code falls back to its parent' },
      date: { type: 'date', required: true, description: 'Date in YYYY-MM-DD form' } },
    handler: prayer.times },
  { method: 'GET', path: '/v1/bpjs-rates', tool: 'get_bpjs_rates', description: 'BPJS contribution rates as a percent of monthly wage, per program (JHT, JP, JKK, JKM, JKP, JKN), with the decree behind each rate. JKK serves the PP 6/2025 bands; the 2026 JP wage cap is Rp10.547.400 (the BPJS article 18913 says Rp10.547.000, see the row note).',
    params: { program: { type: 'string', upper: true, enum: ['JHT', 'JP', 'JKK', 'JKM', 'JKP', 'JKN'], description: 'Program; omit for all' },
      status: { type: 'string', enum: ['current', 'superseded', 'all'], description: 'current (default) or superseded rows, or all' } },
    handler: bpjs.rates },
  { method: 'GET', path: '/v1/bank-codes', tool: 'get_bank_codes', description: 'Three-digit bank codes (Sandi Bank) of the commercial and sharia banks on the OJK head-office list of June 2026, by code or by part of the bank name; no argument lists all 105.',
    params: { code: { type: 'string', pattern: /^\d{3}$/, format: 'three digits like 014', description: 'Sandi Bank, optional' },
      name: { type: 'string', description: 'Part of the bank name, optional' } },
    handler: banks.codes },
  { method: 'GET', path: '/v1/fuel-prices', tool: 'get_fuel_prices', description: 'Retail price per litre of the subsidised and special-assignment fuels (Solar, minyak tanah, RON 90) from Kepmen ESDM 218.K/MG.01/MEM.M/2022. Non-subsidised fuels are not included.',
    params: { fuel: { type: 'string', enum: ['kerosene', 'gas_oil', 'ron90'], description: 'kerosene, gas_oil (Solar) or ron90; omit for all three' } },
    handler: fuel.prices },
  { method: 'GET', path: '/v1/food-prices/commodities', tool: 'list_food_commodities', description: 'The 10 staple food groups and their 21 items that PIHPS Nasional (Bank Indonesia) reports per province, with code, Indonesian and English name, unit (Rp/kg), the markets (tradisional, modern) that have a price on the newest day, and for the groups the first and last month of the monthly series.',
    params: {},
    handler: food.commodities },
  { method: 'GET', path: '/v1/food-prices/latest', tool: 'get_food_prices_latest', description: 'Latest PIHPS Nasional (Bank Indonesia) price of a staple food per province, in Rp/kg, on the newest observation day, plus PIHPS national averages. Covers the 10 groups and 21 items. Without market you get one row per province and commodity: the traditional-market (tradisional) price when it exists, otherwise the modern-market price; each row names its market and day. Traditional markets report for fewer provinces than modern ones. Pass market for one market only. Filter by commodity, province and market. With month (YYYY-MM): the monthly series price instead, for the 10 groups in traditional markets only.',
    params: { commodity: { type: 'string', enum: FOOD_CODES, description: 'Commodity code from list_food_commodities (a group or an item), optional; with month, groups only' },
      market: { type: 'string', enum: FOOD_MARKETS, description: 'tradisional or modern; omit for one row per province and commodity, tradisional first then modern (with month: tradisional only)' },
      province_code: { type: 'string', pattern: /^\d{2}$/, format: 'two digits like 31', description: 'Kemendagri province code, optional (Papua and Papua Barat only: 91, 92)' },
      month: { ...MONTH, description: 'Return this month instead of the newest on file, optional' } },
    handler: food.latest },
  { method: 'GET', path: '/v1/food-prices/series', tool: 'get_food_price_series', description: 'Monthly PIHPS Nasional (Bank Indonesia) price series, in Rp/kg, for one province and one staple food from May 2017; each point is the price on the first day of the month with data (observed_on). Optional from and to months.',
    params: { commodity: { type: 'string', required: true, enum: FOOD_GROUP_CODES, description: 'Commodity code from list_food_commodities' },
      province_code: { type: 'string', required: true, pattern: /^\d{2}$/, format: 'two digits like 31', description: 'Kemendagri province code' },
      from: { ...MONTH, description: 'First month, optional' }, to: { ...MONTH, description: 'Last month, optional' } },
    handler: food.series },
  { method: 'GET', path: '/v1/passport-fees', tool: 'get_passport_fees', description: 'Imigrasi PNBP fees from PP 45/2024: passport (biasa 5 and 10 years, electronic and non-electronic, SPLP, same-day service) and visa kunjungan (single and multiple trip). Government fee only.',
    params: { category: { type: 'string', enum: ['passport', 'visa'], description: 'passport or visa; omit for all' },
      fee_code: { type: 'string', pattern: /^[a-z0-9_]+$/, format: 'lowercase code like passport_biasa_elektronik_10y', description: 'One fee by code, optional' } },
    handler: passport.fees },
  { method: 'GET', path: '/v1/kbli', tool: 'search_kbli', description: 'Search the KBLI 2020 business-field classification (Peraturan BPS 2/2020) by part of the title or a code prefix, optionally one of its five levels (kategori, golongan_pokok, golongan, subgolongan, kelompok). Returns code, level, parent and title; fetch one code for its description.',
    params: { q: { type: 'string', description: 'Part of the title, or the start of a code, optional' },
      level: { type: 'string', enum: ['kategori', 'golongan_pokok', 'golongan', 'subgolongan', 'kelompok'], description: 'Restrict to one level, optional' },
      limit: { type: 'integer', min: 1, max: 200, description: 'Maximum items returned, default 50' } },
    handler: kbli.search },
  { method: 'GET', path: '/v1/kbli/:code', tool: 'get_kbli', description: 'One KBLI 2020 entry by code (a letter A to U, or 2, 3, 4 or 5 digits) with its description, its ancestors up to the kategori and its children.',
    params: { code: { type: 'string', required: true, upper: true, pattern: /^([A-U]|\d{2,5})$/, format: 'a letter A-U or 2 to 5 digits like 62019', description: 'KBLI code' } },
    handler: kbli.one },
  { method: 'GET', path: '/v1/tax-rates', tool: 'get_tax_rates', description: 'Tax and duty rates, each with its decree: PPN 12% and the 11/12 DPP (PMK 131/2024), Bea Meterai tariff and threshold (UU 10/2020), and the domestic cukai hasil tembakau table (PMK 97/2024 Lampiran I).',
    params: { category: { type: 'string', enum: ['ppn', 'bea_meterai', 'cukai_hasil_tembakau'], description: 'ppn, bea_meterai or cukai_hasil_tembakau; omit for all' },
      rate_code: { type: 'string', pattern: /^[a-z0-9_]+$/, format: 'lowercase code like ppn_rate', description: 'One rate by code, optional' } },
    handler: tables.taxRates },
  { method: 'GET', path: '/v1/ojol-tariffs', tool: 'get_ojol_tariffs', description: 'Ride-hailing motorbike fare limits per zone (per-km lower and upper bound, minimum fare for the first 4 km) from KP 667/2022. A 2026 decision may supersede it; see the dataset note.',
    params: { zone_code: { type: 'string', enum: ['zona_1', 'zona_2', 'zona_3'], description: 'zona_1, zona_2 or zona_3; omit for all' } },
    handler: tables.ojolTariffs },
  { method: 'GET', path: '/v1/zakat', tool: 'get_zakat', description: 'BAZNAS RI 2026 zakat figures: fitrah (SK 14/2026) and the nisab and rate of zakat penghasilan dan jasa (SK 15/2026).',
    params: { category: { type: 'string', enum: ['fitrah', 'penghasilan'], description: 'fitrah or penghasilan; omit for all' },
      zakat_code: { type: 'string', pattern: /^[a-z0-9_]+$/, format: 'lowercase code like fitrah_uang', description: 'One figure by code, optional' } },
    handler: tables.zakat },
  { method: 'GET', path: '/v1/het-prices', tool: 'get_het_prices', description: 'Harga eceran tertinggi: beras medium and premium by wilayah (Keputusan Kepala Bapanas 299/2025, 22 Aug 2025) and LPG 3 kg in Jawa Timur (Kepgub 801/2024).',
    params: { commodity: { type: 'string', enum: ['beras_medium', 'beras_premium', 'lpg_3kg'], description: 'Commodity; omit for all' },
      region: { type: 'string', description: 'Part of the region name, for example Kalimantan, optional' } },
    handler: tables.hetPrices },
  { method: 'GET', path: '/v1/stats/indicators', tool: 'list_stat_indicators', description: 'Regional statistics from BPS tables: the indicator ids with unit, level (province or kabupaten/kota), every period available, source table and caveats. Includes unemployment (TPT), poverty and poverty lines, HDI (IPM), wages, population, GRDP per capita, life expectancy and monthly inflation and CPI (inflation_mom, inflation_yoy, inflation_ytd, cpi for provinces; inflation_yoy_regency for CPI cities; periods YYYY-MM from 2024-01, base 2022=100). Start here, then call get_stat_values or get_stat_series.',
    params: {},
    handler: stats.indicators },
  { method: 'GET', path: '/v1/stats/values', tool: 'get_stat_values', description: 'One BPS indicator for one period across all regions in a single call (for a map), plus the national figure. Period is YYYY or YYYY-MM as listed by list_stat_indicators; omit it for the latest. A bare year on a semester indicator resolves to the latest period in that year.',
    params: { indicator: { type: 'string', required: true, pattern: /^[a-z0-9_]+$/, format: 'an id from list_stat_indicators, like unemployment_rate', description: 'Indicator id' },
      period: { type: 'string', pattern: /^\d{4}(-\d{2})?$/, format: 'YYYY or YYYY-MM', description: 'Period, optional (default: latest)' } },
    handler: stats.values },
  { method: 'GET', path: '/v1/stats/series', tool: 'get_stat_series', description: 'The time series of one BPS indicator for one region: a province (2 digits), a kabupaten/kota (5 characters like 32.73, hdi_regency and inflation_yoy_regency only) or 00 for Indonesia.',
    params: { indicator: { type: 'string', required: true, pattern: /^[a-z0-9_]+$/, format: 'an id from list_stat_indicators, like unemployment_rate', description: 'Indicator id' },
      region_code: { type: 'string', required: true, pattern: /^(00|\d{2}(\.\d{2})?)$/, format: '00, a two-digit province code like 31, or a kabupaten/kota code like 32.73', description: 'Kemendagri region code, or 00 for Indonesia' } },
    handler: stats.series },
  { method: 'GET', path: '/v1/faostat/indonesia', tool: 'get_fao_indonesia', description: 'FAOSTAT series for Indonesia: undernourishment, food insecurity, dietary energy and protein supply, and the supply of main staples (rice, wheat, maize, cassava, sugar, vegetable oils, soyabeans, poultry, eggs, fish). FAO methodology and population estimates, not comparable with BPS figures. Call without series for the list, then with series for the values.',
    params: { series: { type: 'string', pattern: /^[a-z0-9_]+$/, format: 'a series id from the list, like undernourishment_pct or rice_supply_kg_cap_yr', description: 'Series id; omit for the list of series' } },
    handler: faostat.indonesia },
  { method: 'POST', path: '/v1/validate/nik', tool: 'validate_nik', description: 'Checks the structure of a 16-digit NIK and looks up its region digits in the wilayah table. Send the NIK in the JSON body; it is never logged.',
    params: { nik: { type: 'string', required: true, maxLength: 32, description: 'The 16-digit NIK' } },
    handler: validators.nik },
  { method: 'GET', path: '/v1/validate/plate', tool: 'validate_plate', description: 'Checks the format of an Indonesian vehicle plate and names the region of its prefix when the prefix table is loaded.',
    params: { plate: { type: 'string', required: true, maxLength: 16, description: 'Plate such as B 1234 XYZ' } },
    handler: validators.plate },
  { method: 'GET', path: '/v1/calc/net-salary', tool: 'calculate_net_salary', description: 'Estimated take-home pay from a monthly gross salary: worker BPJS deductions (JHT, JP, JKN), PPh 21 by the PP 58/2023 TER table or the December annual recalculation, and the employer\'s own contributions, each line with its decree. Give gross, or regency_code to use that kabupaten/kota UMK. An estimate; the employer payslip decides.',
    params: { gross: { type: 'integer', min: 0, max: 1000000000, description: 'Monthly gross salary in rupiah; omit when regency_code is given' },
      regency_code: { type: 'string', pattern: /^\d{2}\.\d{2}$/, format: 'like 32.73', description: 'Use this kabupaten/kota newest UMK as the gross, optional' },
      ptkp: { type: 'string', required: true, upper: true, enum: ['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'], description: 'PTKP status' },
      jkk_band: { type: 'string', enum: ['sangat_rendah', 'rendah', 'sedang', 'tinggi', 'sangat_tinggi'], description: 'JKK risk band of the employer; default sangat_rendah (the lowest band, 0,24%)' },
      jp: { type: 'string', enum: ['true', 'false'], description: 'Whether Jaminan Pensiun applies, default true' },
      jkn: { type: 'string', enum: ['true', 'false'], description: 'Whether BPJS Kesehatan applies, default true' },
      jp_cap: { type: 'integer', min: 1, max: 1000000000, description: 'JP wage cap in rupiah; default is the stored 2026 cap (Rp10.547.400), give it to use another' },
      month: { type: 'string', enum: ['monthly', 'december'], description: 'monthly (TER, January to November) or december (annual recalculation), default monthly' },
      jkn_employer_taxable: { type: 'string', enum: ['true', 'false'], description: 'Count the employer JKN premium as taxable income, default true' } },
    handler: calc.netSalary }
];

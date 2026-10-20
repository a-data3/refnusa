// node scripts/gen-bps-econ.mjs [dir] -> merges the economy, employment and food indicators into
// data/bps-stats.tsv and data/bps-indicators.json (developer tool, no network, no key).
// dir = saved BPS WebAPI responses (default _local_state/sources/bps-2026-10-20): v<var>.json from
// list/model/data/.../th/<ids>, st<id>.json from view/model/statictable.
// Run it AFTER gen-bps-stats.mjs (that script rewrites both data files from its own indicator set and would drop
// these ids). Re-running this one is safe: it removes its own ids first.
// Values are exactly as BPS publishes them; a BPS "-" or blank cell is skipped; rows outside a plausible range stop the run.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIR = (process.argv[2] ?? 'D:/!! Claude/MONEY MAKING/06 - Refnusa/_local_state/sources/bps-2026-10-20').replace(/\\/g, '/') + '/';
const RETRIEVED = '2026-10-20';
const API = 'https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/0000/var/';
const VIEW = 'https://webapi.bps.go.id/v1/api/view/model/statictable/lang/ind/domain/0000/id/';

// ---- region names -> province codes (same rule as gen-bps-stats.mjs)
const wil = readFileSync(`${ROOT}data/wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).filter(([c]) => /^\d{2}$/.test(c));
const letters = (s) => s.toUpperCase().replace(/&#8209;/g, '').replace(/[^A-Z]/g, '').replace(/^KEP(?!ULAUAN)/, 'KEPULAUAN');
const provKey = new Map(wil.map(([c, n]) => [letters(n), c]));
for (const [k, c] of [['DKIJAKARTA', '31'], ['DIYOGYAKARTA', '34'], ['INDONESIA', '00']]) provKey.set(k, c);
const provCode = (name) => provKey.get(letters(name.replace(/\s*\d+\)\s*$/, ''))) ?? null;

// ---- readers
const api = (file) => JSON.parse(readFileSync(DIR + file, 'utf8'));
const unHtml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
const tableRows = (file) => {
  const h = unHtml(api(file).data.table).replace(/<style[\s\S]*?<\/style>/gi, '');
  return [...h.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((m) => [...m[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => c[1].replace(/<[^>]+>/g, '').replace(/&#8209;/g, '-').replace(/\s+/g, ' ').trim()));
};
const idNum = (s) => { // Indonesian table cell: "2 210.02" (space groups, dot decimal) or "17,03" (comma decimal)
  if (s === '' || /^[-.\u2013]+$/.test(s)) return null;
  const t = s.replace(/\s/g, '');
  const v = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  if (!Number.isFinite(v)) throw new Error(`not a number: ${s}`);
  return v;
};

// ---- indicator definitions
const rows = [];   // [indicator, code, period, value]
const IND = [];
const def = (id, title, unit, source, note, how) => IND.push({ id, title, unit, level: 'provinsi', source_instrument: source, source_url: how.url, source_files: how.files, note });
const add = (id, code, period, value, lo, hi) => {
  if (value < lo || value > hi) throw new Error(`${id} ${code} ${period}: ${value} outside ${lo}..${hi}`);
  rows.push([id, code, period, value]);
};
const varPeriods = (j, id, code, y, turvar, ttMap) => { // semester suffixes; the annual figure only where no semester exists
  const get = (tt) => j.datacontent[`${code}${id}${turvar}${y}${tt}`];
  const out = [];
  for (const [tt, suf] of Object.entries(ttMap)) { const v = get(tt); if (v !== undefined && v !== null && v !== '') out.push([suf, Number(v)]); }
  return out;
};
const SEM = { 61: '-03', 62: '-09' };
const SEM_ANNUAL = { 61: '-03', 62: '-09', 63: '' };
const FEB_AUG = { 254: '-02', 255: '-08' };
const WAGE = { 189: '-02', 190: '-08' };

// province x year (x turvar) variable from a list/model/data response
function provVar(ind, file, turvar, ttMap, range, { annualFallback = false, zeroIsMissing = false } = {}) {
  const j = api(file); const id = j.var[0].val; let skipped = 0;
  for (const vv of j.vervar) {
    const code = vv.val === 9999 ? '00' : provCode(vv.label);
    if (!code) throw new Error(`${file}: region ${vv.label} does not map`);
    for (const y of j.tahun) {
      let got = varPeriods(j, id, vv.val, y.val, turvar, annualFallback ? SEM : ttMap);
      if (annualFallback && !got.length) got = varPeriods(j, id, vv.val, y.val, turvar, { 63: '' });
      for (const [suf, v] of got) if (!(zeroIsMissing && v === 0)) add(ind, code, `${y.label}${suf}`, v, ...range);
    }
  }
  return { id, label: j.var[0].label, unit: j.var[0].unit };
}


provVar('poverty_depth_p1', 'v503.json', 191, SEM, [0, 100], { annualFallback: true });
def('poverty_depth_p1', 'Poverty depth index P1 (urban and rural)', 'percent', `Badan Pusat Statistik, WebAPI variable 503 "Indeks Kedalaman Kemiskinan (P1) Menurut Provinsi dan Daerah", urban + rural`, 'Mean distance of the poor below the poverty line, as a share of the line (BPS unit: percent). Period is YYYY-03 (March survey) or YYYY-09 (September); a year with no semester figure carries the annual figure as YYYY. Papua Selatan, Papua Tengah, Papua Pegunungan and Papua Barat Daya start with their creation, and the Papua and Papua Barat figures change territory in 2022/2023.', { url: API + 503, files: 'bps-2026-10-20/v503.json (BPS WebAPI var 503, turvar 191 Perkotaan+Perdesaan)' });
provVar('poverty_severity_p2', 'v504.json', 191, SEM, [0, 100], { annualFallback: true });
def('poverty_severity_p2', 'Poverty severity index P2 (urban and rural)', 'percent', `Badan Pusat Statistik, WebAPI variable 504 "Indeks Keparahan Kemiskinan (P2) Menurut Provinsi dan Daerah", urban + rural`, 'Squared-gap measure of inequality among the poor (BPS unit: percent). Period is YYYY-03 (March survey) or YYYY-09 (September); a year with no semester figure carries the annual figure as YYYY. Same Papua territory caveats as poverty_depth_p1.', { url: API + 504, files: 'bps-2026-10-20/v504.json (BPS WebAPI var 504, turvar 191 Perkotaan+Perdesaan)' });
provVar('gini_ratio', 'v98.json', 191, SEM, [0, 1], { annualFallback: true, zeroIsMissing: true }); // BPS lists 0 for Sulawesi Barat 2005 (province not yet created): a missing value, not a Gini of 0
def('gini_ratio', 'Gini ratio (urban and rural)', 'ratio, 0 to 1', `Badan Pusat Statistik, WebAPI variable 98 "Gini Ratio Menurut Provinsi dan Daerah", urban + rural`, 'Expenditure inequality from Susenas; 0 is equal, 1 is one household holding everything. Period is YYYY-03 or YYYY-09; a year with no semester figure carries the annual figure as YYYY. Same Papua territory caveats as poverty_depth_p1.', { url: API + 98, files: 'bps-2026-10-20/v98.json (BPS WebAPI var 98, turvar 191 Perkotaan+Perdesaan)' });
provVar('grdp_growth', 'v291.json', '0', { 0: '' }, [-60, 80]);
def('grdp_growth', 'GRDP growth rate, constant 2010 prices', 'percent', `Badan Pusat Statistik, WebAPI variable 291 "[Seri 2010] Laju Pertumbuhan Produk Domestik Regional Bruto Atas Dasar Harga Konstan 2010 Menurut Provinsi"`, 'Year-on-year growth of gross regional domestic product, series 2010. Annual, 2011 to 2025. Provinces created in 2022 start in their first reported year.', { url: API + 291, files: 'bps-2026-10-20/v291.json (BPS WebAPI var 291)' });
provVar('grdp_current', 'v286.json', 530, { 0: '' }, [1, 1e8]);
def('grdp_current', 'GRDP at current prices', 'billion rupiah', `Badan Pusat Statistik, WebAPI variable 286 "[Seri 2010] Produk Domestik Regional Bruto", turvar 530 Harga Berlaku`, 'Gross regional domestic product at current prices, series 2010, in billion rupiah (BPS unit "Milyar Rupiah"). Annual, 2010 to 2025. The national row is the sum BPS publishes for Indonesia.', { url: API + 286, files: 'bps-2026-10-20/v286.json (BPS WebAPI var 286, turvar 530)' });
provVar('grdp_constant', 'v286.json', 531, { 0: '' }, [1, 1e8]);
def('grdp_constant', 'GRDP at constant 2010 prices', 'billion rupiah', `Badan Pusat Statistik, WebAPI variable 286 "[Seri 2010] Produk Domestik Regional Bruto", turvar 531 Harga Konstan 2010`, 'Gross regional domestic product at constant 2010 prices, series 2010, in billion rupiah (BPS unit "Milyar Rupiah"). Annual, 2010 to 2025.', { url: API + 286, files: 'bps-2026-10-20/v286.json (BPS WebAPI var 286, turvar 531)' });

// national inflation, statictable 915: month rows x year columns, comma decimals
{
  const t = tableRows('st915.json'); const head = t.find((r) => r[0] === 'Bulan'); const years = head.slice(1);
  const MON = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  for (const r of t) { const mi = MON.indexOf(r[0]); if (mi < 0) continue;
    years.forEach((y, i) => { const v = idNum(r[i + 1] ?? ''); if (v !== null) add('inflation_yoy_national', '00', `${y}-${String(mi + 1).padStart(2, '0')}`, v, -5, 30); }); }
  def('inflation_yoy_national', 'Consumer price inflation, year on year (national)', 'percent', 'Badan Pusat Statistik, tabel "Tingkat Inflasi Harga Konsumen Nasional Tahunan (Y-on-Y) (2022=100)"', 'National figure only (region code 00), one value per month, January 2006 to September 2026. BPS changed the basket and the number of cities several times (66, 82, 90 and 150 cities; the table footnote lists the dates), so the series is not on one basis throughout.', { url: VIEW + 915, files: 'bps-2026-10-20/st915.json (BPS WebAPI statictable 915)' });
}

// employment
provVar('labour_force_participation', 'v2396.json', '0', FEB_AUG, [20, 100]);
def('labour_force_participation', 'Labour force participation rate (TPAK)', 'percent', `Badan Pusat Statistik, WebAPI variable 2396 "Persentase Angkatan Kerja Terhadap Penduduk Usia Kerja (TPAK) menurut Provinsi"`, 'Labour force as a share of the working-age population (15 and over), from Sakernas. Period is YYYY-02 (February) or YYYY-08 (August). BPS offers this province table from 2021 only.', { url: API + 2396, files: 'bps-2026-10-20/v2396.json (BPS WebAPI var 2396)' });
provVar('underemployment_rate', 'v1181.json', '0', { 0: '' }, [0, 60]);
def('underemployment_rate', 'Underemployment rate', 'percent', `Badan Pusat Statistik, WebAPI variable 1181 "Tingkat Setengah Pengangguran Menurut Provinsi"`, 'Share of the employed who work under 35 hours a week and want or look for more, from Sakernas (BPS: tingkat setengah pengangguran). Annual, 2015 to 2025.', { url: API + 1181, files: 'bps-2026-10-20/v1181.json (BPS WebAPI var 1181)' });
provVar('informal_employment_share', 'v2153.json', '0', { 0: '' }, [0, 100]);
def('informal_employment_share', 'Share of employment that is informal', 'percent', `Badan Pusat Statistik, WebAPI variable 2153 "Proporsi Lapangan Kerja Informal Menurut Provinsi"`, 'Informal employment as a share of all employment (SDG indicator 8.3.1), from Sakernas. BPS lists no unit; the values are percentages. Annual, 2018 to 2025.', { url: API + 2153, files: 'bps-2026-10-20/v2153.json (BPS WebAPI var 2153)' });

// average net wage of employees (buruh/karyawan/pegawai), national, split by education, occupation group and age group
const WAGE_RANGE = [100000, 2e7];
const wageNote = 'National figure only (region code 00), rupiah per month, from Sakernas. Period is YYYY-02 (February) or YYYY-08 (August); BPS offers 2016, 2024, 2025 and 2026 in this table.';
{
  const j = api('v575.json');
  const EDU = [[1, 'none', 'No schooling'], [2, 'primary_incomplete', 'Primary school not finished'], [3, 'primary', 'Primary school'], [4, 'junior_high', 'Junior high school'], [5, 'senior_general', 'Senior high school (general)'], [6, 'senior_vocational', 'Senior high school (vocational)'], [7, 'diploma', 'Diploma I/II/III'], [8, 'university', 'University']];
  for (const [v, slug, name] of EDU) {
    const id = `wage_net_edu_${slug}`;
    for (const y of j.tahun) for (const [suf, val] of varPeriods(j, 575, v, y.val, 752, WAGE)) add(id, '00', `${y.label}${suf}`, val, ...WAGE_RANGE);
    def(id, `Average net wage of employees, education: ${name}`, 'rupiah per month', `Badan Pusat Statistik, WebAPI variable 575 "Rata-rata Upah/Gaji Bersih Sebulan Buruh/Karyawan/Pegawai Menurut Pendidikan Tertinggi yang Ditamatkan dan Jenis Pekerjaan Utama", all occupations, row "${j.vervar.find((x) => x.val === v).label.trim()}"`, wageNote, { url: API + 575, files: 'bps-2026-10-20/v575.json (BPS WebAPI var 575, turvar 752 Jumlah)' });
  }
  const OCC = [[744, 'professional', 'Professional, technical and related'], [745, 'managerial', 'Leadership and management'], [746, 'clerical', 'Clerical and related'], [747, 'sales', 'Sales'], [748, 'services', 'Services'], [749, 'agriculture', 'Agriculture, forestry, hunting and fishing'], [750, 'production', 'Production, transport operators and manual labour'], [751, 'other', 'Other']];
  for (const [tv, slug, name] of OCC) {
    const id = `wage_net_job_${slug}`;
    for (const y of j.tahun) for (const [suf, val] of varPeriods(j, 575, 9, y.val, tv, WAGE)) add(id, '00', `${y.label}${suf}`, val, ...WAGE_RANGE);
    def(id, `Average net wage of employees, occupation group: ${name}`, 'rupiah per month', `Badan Pusat Statistik, WebAPI variable 575 "Rata-rata Upah/Gaji Bersih Sebulan Buruh/Karyawan/Pegawai Menurut Pendidikan Tertinggi yang Ditamatkan dan Jenis Pekerjaan Utama", all education levels (Rata-Rata), main occupation "${j.turvar.find((x) => +x.val === tv).label}"`, wageNote + ' BPS classifies the occupation groups by the older KBJI 1982 headings.', { url: API + 575, files: `bps-2026-10-20/v575.json (BPS WebAPI var 575, vervar 9 Rata-Rata, turvar ${tv})` });
  }
  const k = api('v2470.json');
  for (const v of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const lab = k.vervar.find((x) => x.val === v).label; const slug = lab === '60 keatas' ? '60_plus' : lab.replace('-', '_');
    const id = `wage_net_age_${slug}`;
    for (const y of k.tahun) for (const [suf, val] of varPeriods(k, 2470, v, y.val, 752, WAGE)) add(id, '00', `${y.label}${suf}`, val, ...WAGE_RANGE);
    def(id, `Average net wage of employees, age group: ${lab === '60 keatas' ? '60 and over' : lab}`, 'rupiah per month', `Badan Pusat Statistik, WebAPI variable 2470 "Rata-Rata Upah/Gaji Bersih Sebulan Buruh/Karyawan/Pegawai menurut Kelompok Umur dan Jenis Pekerjaan Utama", all occupations, age "${lab}"`, 'National figure only (region code 00), rupiah per month, from Sakernas. Period is YYYY-02 (February) or YYYY-08 (August); BPS offers 2024, 2025 and 2026 in this table. Age is a proxy for experience, not a measure of it.', { url: API + 2470, files: 'bps-2026-10-20/v2470.json (BPS WebAPI var 2470, turvar 752 Jumlah)' });
  }
}

// food
{
  const t = tableRows('st951.json'); const yrs = t[3]; const n = yrs.length / 2; // 19 calorie columns, then 19 protein columns
  for (const r of t.slice(4)) {
    if (r.length !== yrs.length + 1 || !r[0] || !r[1]) continue;
    const code = provCode(r[0]); if (!code) throw new Error(`st951: ${r[0]} does not map`);
    for (let i = 0; i < yrs.length; i++) { const v = idNum(r[i + 1]); if (v === null) continue; add(i < n ? 'calorie_intake_per_capita' : 'protein_intake_per_capita', code, yrs[i], v, i < n ? 1000 : 30, i < n ? 3500 : 100); }
  }
  const F951 = { url: VIEW + 951, files: 'bps-2026-10-20/st951.json (BPS WebAPI statictable 951)' };
  def('calorie_intake_per_capita', 'Calorie consumption per person per day', 'kilocalories per person per day', 'Badan Pusat Statistik, tabel "Rata-Rata Konsumsi Kalori dan Protein per Kapita per Hari Menurut Provinsi, 2007-2025", column Kalori (kkal)', 'Susenas consumption survey, annual, 2007 to 2025. The figure is intake as consumed, not as supplied. Provinces created in 2022 start with their first reported year.', F951);
  def('protein_intake_per_capita', 'Protein consumption per person per day', 'grams per person per day', 'Badan Pusat Statistik, tabel "Rata-Rata Konsumsi Kalori dan Protein per Kapita per Hari Menurut Provinsi, 2007-2025", column Protein (gram)', 'Susenas consumption survey, annual, 2007 to 2025. Provinces created in 2022 start with their first reported year.', F951);
}
{
  const j = api('v1498.json');
  const RICE = [[1191, 'rice_harvested_area', 'Rice harvested area', 'hectares', [0, 2e7]], [1192, 'rice_yield', 'Rice yield', 'quintals per hectare', [10, 100]], [1193, 'rice_production', 'Rice production', 'tonnes', [0, 1e8]]];
  for (const [tv, id, title, unit, rg] of RICE) {
    provVar(id, 'v1498.json', tv, { 0: '' }, rg);
    def(id, title, unit, `Badan Pusat Statistik, WebAPI variable 1498 "Luas Panen, Produksi, dan Produktivitas Padi Menurut Provinsi", ${j.turvar.find((x) => x.val === tv).label}`, 'Paddy (padi, unhusked rice), annual, 2018 to 2024, from the BPS area-sampling survey (KSA). Area in hectares, production in tonnes of dry unhusked paddy, yield in quintals per hectare as BPS lists them. Provinces created in 2022 start with their first reported year.', { url: API + 1498, files: `bps-2026-10-20/v1498.json (BPS WebAPI var 1498, turvar ${tv})` });
  }
}
{
  const t = tableRows('st945.json'); const yrs = t[3]; const n = yrs.length / 3;
  const SP = [['spending_food_per_capita', 'Food spending per person per month', 'Makanan'], ['spending_nonfood_per_capita', 'Non-food spending per person per month', 'Bukan makanan'], ['spending_total_per_capita', 'Total spending per person per month', 'Jumlah']];
  for (const r of t.slice(4)) {
    if (r.length !== yrs.length + 1 || !r[0] || !r[1]) continue;
    const code = provCode(r[0]); if (!code) throw new Error(`st945: ${r[0]} does not map`);
    for (let i = 0; i < yrs.length; i++) { const v = idNum(r[i + 1]); if (v === null) continue; add(SP[Math.floor(i / n)][0], code, yrs[i], v, 50000, 5e6); }
  }
  for (const [id, title, col] of SP) def(id, title, 'rupiah per person per month', `Badan Pusat Statistik, tabel "Rata-Rata Pengeluaran per Kapita Sebulan Untuk Makanan dan Bukan Makanan di Daerah Perkotaan dan Perdesaan Menurut Provinsi (rupiah), 2011-2025", column ${col}`, 'Susenas, urban and rural together, annual, 2011 to 2025 (the 2012 to 2014 figures come from the first quarter, as the table notes say). Provinces created in 2022 start with their first reported year; the national row is BPS "Indonesia".', { url: VIEW + 945, files: 'bps-2026-10-20/st945.json (BPS WebAPI statictable 945)' });
}

// ---- merge into the data files
const ids = new Set(IND.map((i) => i.id));
for (const i of IND) if (!rows.some((r) => r[0] === i.id)) throw new Error(`no rows for ${i.id}`);
for (const r of rows) if (!ids.has(r[0])) throw new Error(`row for undefined indicator ${r[0]}`);
const seen = new Set(); for (const r of rows) { const k = r.slice(0, 3).join('|'); if (seen.has(k)) throw new Error(`duplicate ${k}`); seen.add(k); }
const tsvPath = `${ROOT}data/bps-stats.tsv`; const jsonPath = `${ROOT}data/bps-indicators.json`;
const old = readFileSync(tsvPath, 'utf8').split('\n').filter(Boolean);
const keep = old.slice(1).filter((l) => !ids.has(l.split('\t')[0]));
const all = keep.map((l) => l.split('\t')).concat(rows.map((r) => r.map(String)));
all.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[1] < b[1] ? -1 : 1));
writeFileSync(tsvPath, 'indicator\tregion_code\tperiod\tvalue\n' + all.map((r) => r.join('\t')).join('\n') + '\n');
const doc = JSON.parse(readFileSync(jsonPath, 'utf8'));
doc.indicators = doc.indicators.filter((i) => !ids.has(i.id)).concat(IND);
doc.retrieved = RETRIEVED;
doc.source = 'Badan Pusat Statistik (BPS), statistics tables at bps.go.id, read in a browser on 2026-10-12 and saved as CSV; values as shown on the page. Newer periods, where listed per indicator, come from the BPS WebAPI (read 2026-10-14). The economy, employment and food indicators from poverty_depth_p1 on were read from the BPS WebAPI on 2026-10-20 (list/model/data and view/model/statictable) and are loaded as published.';
writeFileSync(jsonPath, JSON.stringify(doc, null, 1) + '\n');
const per = {}; for (const r of rows) { const p = (per[r[0]] ??= { rows: 0, first: r[2], last: r[2], regions: new Set() }); p.rows++; p.regions.add(r[1]); if (r[2] < p.first) p.first = r[2]; if (r[2] > p.last) p.last = r[2]; }
for (const [k, v] of Object.entries(per)) console.log(k.padEnd(40), String(v.rows).padStart(5), v.first, v.last, `${v.regions.size} regions`);
console.log('indicators added', IND.length, 'rows added', rows.length);

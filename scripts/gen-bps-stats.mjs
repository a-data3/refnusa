// node scripts/gen-bps-stats.mjs [sourcesDir] -> data/bps-stats.tsv, data/bps-indicators.json, build/bps-stats-report.json
// Developer tool, not part of the build: reads the saved BPS table files (no network) and writes the
// compact data the server loads. Every shipped figure comes from one file under <sourcesDir>/bps/;
// rows that fail a check are dropped and counted in the report (reason -> count, with examples).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = (process.argv[2] ?? 'D:/!! Claude/MONEY MAKING/06 - Refnusa/_local_state/sources').replace(/\\/g, '/') + '/bps/';

const wil = readFileSync(`${ROOT}data/wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).filter(([c]) => /^\d{2}(\.\d{2})?$/.test(c));
const provKey = new Map(); // letters-only key -> province code
const kabByProv = new Map(); // province code -> Map(key -> code)
const fixProv = (k) => k.replace(/^KEP(?!ULAUAN)/, 'KEPULAUAN');
const letters = (s) => fixProv(s.toUpperCase().replace(/[^A-Z]/g, ''));
for (const [c, n] of wil) {
  if (c.length === 2) provKey.set(letters(n), c);
  else {
    const m = kabByProv.get(c.slice(0, 2)) ?? kabByProv.set(c.slice(0, 2), new Map()).get(c.slice(0, 2));
    m.set(n.toLowerCase().replace(/^kabupaten /, '').replace(/administrasi/g, '').replace(/[^a-z]/g, ''), c);
  }
}
provKey.set('DKIJAKARTA', '31'); provKey.set('DIYOGYAKARTA', '34'); provKey.set('INDONESIA', '00'); provKey.set('RATARATA', '00'); // the wage table labels its national row RATA-RATA
const provCode = (name) => provKey.get(letters(name)) ?? null;
const KAB_ALIAS = { tobasamosirtoba: 'toba', kepseribu: 'kepulauanseribu', siautagulandangbiaro: 'kepsiautagulandangbiaro', kotamakasar: 'kotamakassar', mamujuutarapasangkayu: 'pasangkayu', malukutenggarabaratkepulauantanimbar: 'kepulauantanimbar' };
// BPS lists the Papua regions under Papua and Papua Barat until 2021; today's codes sit under the four newer provinces.
const PAPUA_FAMILY = ['91', '92', '93', '94', '95', '96'];

const report = { dropped: {}, notes: [] };
const drop = (ind, why, ex) => {
  const k = `${ind}: ${why}`;
  const d = report.dropped[k] ?? (report.dropped[k] = { count: 0, examples: [] });
  d.count++;
  if (d.examples.length < 3) d.examples.push(ex);
};

function csv(path) {
  const text = readFileSync(SRC + path, 'utf8').replace(/^\uFEFF/, '').replace(/\r/g, '');
  return text.split('\n').filter((l) => l.length).map((line) => {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out;
  });
}

// Indonesian number: dots are thousands marks, comma is the decimal. Anything else is malformed.
function num(s) {
  const t = s.trim();
  if (/^(-|–|—|\.\.\.|)$/.test(t)) return { nodata: true };
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(t)) return { bad: true };
  return { v: Number(t.replace(/\./g, '').replace(',', '.')) };
}

const rows = []; // [indicator, region_code, period, value]
const seen = new Map();
const range = {};
function add(ind, code, period, raw, ex) {
  const n = num(raw);
  if (n.nodata) return drop(ind, 'no data shown by BPS ("-", "..." or blank)', ex);
  if (n.bad) return drop(ind, 'malformed number', `${ex} = ${JSON.stringify(raw)}`);
  const [lo, hi] = range[ind];
  if (n.v < lo || n.v > hi) return drop(ind, `value outside plausible range ${lo}..${hi}`, `${ex} = ${raw}`);
  const key = `${ind}|${code}|${period}`;
  if (seen.has(key)) return drop(ind, seen.get(key) === n.v ? 'repeat of an identical value (old and new province blocks list the same region)' : 'CONFLICT: same key, different value', ex);
  seen.set(key, n.v);
  rows.push([ind, code, period, n.v]);
}

const IND = {};
function def(id, title, unit, level, subject, tableTitle, files, note, rng, url) {
  IND[id] = { id, title, unit, level, source_instrument: `Badan Pusat Statistik, tabel "${tableTitle}"`, source_url: url ?? `https://www.bps.go.id/id/statistics-table?subject=${subject}`, source_files: files, note };
  range[id] = rng;
}
const PAPUA = 'Province splits: Papua Selatan (93), Papua Tengah (94), Papua Pegunungan (95) and Papua Barat Daya (96) have no values before they were created, and after the split the figures for Papua (91) and Papua Barat (92) cover the smaller territory, so a Papua or Papua Barat series is not like for like across 2021/2022/2023. Kalimantan Utara (65) starts with the 2013 data.';

def('unemployment_rate', 'Open unemployment rate (TPT)', 'percent', 'provinsi', 520, 'Tingkat Pengangguran Terbuka Menurut Provinsi (Persen)', 'bps/tpt/tpt_<year>.csv',
  'One figure per region and year: the August survey where BPS offers it, otherwise the annual figure (1986-2004), otherwise February (2026 has February only). Period is YYYY for annual, YYYY-08 for August, YYYY-02 for February. 1995 is not offered by the BPS table. ' + PAPUA, [0, 60]);
def('poverty_rate', 'Share of population below the poverty line', 'percent', 'provinsi', 519, 'Jumlah dan Persentase Penduduk Miskin Menurut Provinsi', 'bps/penduduk_miskin/penduduk_miskin_<year>.csv; 2025-09 from bps/penduduk_miskin_provinsi_2025.csv',
  'March survey (period YYYY-03) 2015-2025, plus September 2025. The other September surveys were not saved. National 2018-03 is dropped: the saved cell holds a wrong value (see the verification note). ' + PAPUA, [0, 60]);
def('poverty_count', 'Number of people below the poverty line', 'thousand persons', 'provinsi', 519, 'Jumlah dan Persentase Penduduk Miskin Menurut Provinsi', 'bps/penduduk_miskin/penduduk_miskin_<year>.csv; 2025-09 from bps/penduduk_miskin_provinsi_2025.csv',
  'March survey (period YYYY-03) 2015-2025, plus September 2025. ' + PAPUA, [1, 40000]);
def('poverty_line_total', 'Poverty line, urban and rural combined', 'rupiah per person per month', 'provinsi', 519, 'Jumlah dan Persentase Penduduk Miskin Menurut Provinsi', 'bps/penduduk_miskin_provinsi_2025.csv',
  'Only 2025-03 and 2025-09 are saved (the combined line comes from the single 2025 file).', [100000, 5000000]);
for (const a of ['urban', 'rural']) {
  def(`poverty_line_${a}`, `Poverty line, ${a} areas`, 'rupiah per person per month', 'provinsi', 523, 'Garis Kemiskinan (Rupiah/Kapita/Bulan) Menurut Provinsi dan Daerah', 'bps/garis_kemiskinan/garis_kemiskinan_<year>.csv',
    'One semester per year as saved from the BPS table: September for 2013-2022, 2024 and 2025; March for 2023 and 2026 (the semester the BPS year selector showed). Period is YYYY-09 or YYYY-03. DKI Jakarta has no rural line. ' + PAPUA, [50000, 5000000]);
}
const IPM_NOTE = 'Human Development Index, new method, annual. ';
def('hdi_province', 'Human Development Index (IPM), provinces', 'index points', 'provinsi', 521, 'Indeks Pembangunan Manusia Menurut Provinsi', 'bps/ipm_provinsi/ipm_prov_<year>.csv (2012-2020), bps/ipm_provinsi/ipm_provinsi_<year>.csv (2021-2025)',
  IPM_NOTE + 'Series break at 2020: from 2020 the BPS province table gives higher values than the 2012-2019 trend and than the kabupaten/kota table (Aceh 2020: 73.29 here, 71.99 in the kab/kota table; 2012-2019 agree with it exactly). Both are as BPS shows them; the saved files do not say why, so do not chain 2019 to 2020 as one trend. Do not compare hdi_province with hdi_regency from 2020. ' + PAPUA, [30, 95]);
def('hdi_regency', 'Human Development Index (IPM), kabupaten and kota, new method', 'index points', 'kabupaten', 521, '[Metode Baru] Indeks Pembangunan Manusia (IPM)', 'bps/ipm_kabkota/ipm_kabkota_<year>.csv (2014-2024)',
  IPM_NOTE + 'On the older basis: from 2020 its values are lower than the hdi_province series (see that indicator). Names in the BPS table are matched to Kemendagri codes inside their province block; a row that does not match exactly one code is dropped. The old-method 2013 file is not used. 2025 is not offered by this BPS table. Regions created after the BPS block layout (new Papua provinces) have values only where BPS shows them.', [20, 95],
  'https://www.bps.go.id/id/statistics-table/2/NDEzIzI=/-metode-baru--indeks-pembangunan-manusia--ipm-.html');
def('wage_employee_net', 'Average net monthly wage of employees', 'rupiah per month', 'provinsi', 520, 'Rata-rata Upah/Gaji Bersih Sebulan Buruh/Karyawan/Pegawai Menurut Provinsi dan Jenis Pekerjaan Utama', 'bps/upah_bersih_buruh_provinsi/upah_bersih_buruh_provinsi_<year>.csv',
  'Total ("Jumlah") column across occupations, Sakernas. Saved years: 2016, 2024, 2025, 2026 only. Period YYYY-02 (February) or YYYY-08 (August); the annual column is empty in every saved file. ' + PAPUA, [300000, 20000000]);
def('income_informal_net', 'Average net monthly income of informal workers', 'rupiah per month', 'provinsi', 520, 'Rata-Rata Pendapatan Bersih Sebulan Pekerja Informal Menurut Provinsi dan Lapangan Pekerjaan Utama', 'bps/upah_bersih_informal_provinsi/upah_bersih_informal_provinsi_<year>.csv',
  'Total ("Jumlah") column across sectors, 2018-2025, annual (period YYYY). ' + PAPUA, [300000, 20000000]);
def('population_census', 'Population, census and intercensal survey', 'thousand persons', 'provinsi', 519, 'Hasil SP dan SUPAS Menurut Provinsi 1971-2015', 'bps/penduduk_provinsi/penduduk_provinsi_<year>.csv (1971, 1980, 1990, 1995, 2000, 2010)',
  'Persons in the BPS table, shown here in thousands (exact). Years 1971, 1980, 1990, 1995, 2000 and 2010. Provinces that did not yet exist show no value in the BPS table (26 provinces in 1971 to 1995, 30 in 2000, 33 in 2010). Period YYYY.', [1, 400000]);
def('population_projection', 'Population, BPS projection', 'thousand persons', 'provinsi', 519, 'Jumlah Penduduk Hasil Proyeksi Menurut Provinsi dan Jenis Kelamin', 'bps/penduduk_provinsi/penduduk_provinsi_<year>.csv (2015-2020)',
  'Both sexes ("Jumlah"), projection series, 2015-2020. Period YYYY. ' + PAPUA, [1, 400000]);
const PDRB = 'Gross regional domestic product per capita, 2010 series. ';
def('grdp_per_capita_current', 'GRDP per capita, current prices', 'thousand rupiah per person per year', 'provinsi', 531, '[Seri 2010] Produk Domestik Regional Bruto Per Kapita', 'bps/pdrb_per_kapita_provinsi/pdrb_per_kapita_provinsi_<year>.csv',
  PDRB + 'Harga Berlaku column, 2010-2025. Period YYYY. ' + PAPUA, [1000, 2000000]);
def('grdp_per_capita_constant', 'GRDP per capita, constant 2010 prices', 'thousand rupiah per person per year', 'provinsi', 531, '[Seri 2010] Produk Domestik Regional Bruto Per Kapita', 'bps/pdrb_per_kapita_provinsi/pdrb_per_kapita_provinsi_<year>.csv',
  PDRB + 'Harga Konstan 2010 column, 2010-2025. Period YYYY. ' + PAPUA, [1000, 2000000]);
for (const [s, id] of [['male', 'Laki-laki'], ['female', 'Perempuan']]) {
  def(`life_expectancy_${s}`, `Life expectancy at birth, ${s}`, 'years', 'provinsi', 522, 'Angka Harapan Hidup (AHH) Menurut Provinsi dan Jenis Kelamin (Tahun)', 'bps/angka_harapan_hidup_provinsi/angka_harapan_hidup_provinsi_<year>.csv',
    `${id} column, 2010-2024. Period YYYY. Kalimantan Utara is empty for 2010-2012. ` + PAPUA, [40, 90]);
}

const yearOf = (p) => Number(/(\d{4})/.exec(p)[1]);
const range_ = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// ---- TPT
const TPT_PERIOD = { Tahunan: '', Agustus: '-08', Februari: '-02' };
for (let y = 1986; y <= 2026; y++) {
  if (y === 1995) continue;
  const f = `tpt/tpt_${y}.csv`;
  for (const [reg, yr, per, val] of csv(f).slice(1)) {
    const code = provCode(reg);
    if (!code) { drop('unemployment_rate', 'region name not recognised', `${f} ${reg}`); continue; }
    if (Number(yr) !== y) { drop('unemployment_rate', 'year column differs from file name', `${f} ${reg}`); continue; }
    if (!(per in TPT_PERIOD)) { drop('unemployment_rate', 'no data shown by BPS ("-", "..." or blank)', `${f} ${reg} period=${per}`); continue; }
    add('unemployment_rate', code, `${y}${TPT_PERIOD[per]}`, val, `${f} ${reg}`);
  }
}

// ---- poverty (March) + 2025 file
for (let y = 2015; y <= 2025; y++) {
  const f = `penduduk_miskin/penduduk_miskin_${y}.csv`;
  for (const [reg, yr, per, val] of csv(f).slice(1)) {
    const code = provCode(reg);
    if (!code) { drop('poverty_rate', 'region name not recognised', `${f} ${reg}`); continue; }
    const ind = per === 'Maret (persen)' ? 'poverty_rate' : per === 'Maret (jumlah ribu)' ? 'poverty_count' : null;
    if (!ind || Number(yr) !== y) { drop('poverty_rate', 'unexpected period or year', `${f} ${reg} ${per}`); continue; }
    add(ind, code, `${y}-03`, val, `${f} ${reg}`);
  }
}
{
  const f = 'penduduk_miskin_provinsi_2025.csv';
  const [h, ...body] = csv(f);
  const col = (n) => h.indexOf(n);
  for (const r of body) {
    const code = provCode(r[0]);
    if (!code) { drop('poverty_rate', 'region name not recognised', `${f} ${r[0]}`); continue; }
    add('poverty_rate', code, '2025-09', r[col('persentase_september')], `${f} ${r[0]}`);
    add('poverty_count', code, '2025-09', r[col('penduduk_miskin_september_ribu')], `${f} ${r[0]}`);
    add('poverty_line_total', code, '2025-03', r[col('garis_kemiskinan_maret_rp')], `${f} ${r[0]}`);
    add('poverty_line_total', code, '2025-09', r[col('garis_kemiskinan_september_rp')], `${f} ${r[0]}`);
  }
}
// the combined 2025 file also repeats March; it is only used for the cross-check below
const xcheck = { lines: [] };

// ---- poverty line urban / rural
for (let y = 2013; y <= 2026; y++) {
  const f = `garis_kemiskinan/garis_kemiskinan_${y}.csv`;
  const body = csv(f).slice(1);
  const urban = new Map();
  for (const [reg, yr, per, val] of body) if (per.startsWith('Perkotaan')) urban.set(reg, val);
  for (const [reg, yr, per, val] of body) {
    const code = provCode(reg);
    if (!code) { drop('poverty_line_urban', 'region name not recognised', `${f} ${reg}`); continue; }
    const m = /^(Perkotaan|Perdesaan)( Maret| September)?$/.exec(per);
    const ind = m[1] === 'Perkotaan' ? 'poverty_line_urban' : 'poverty_line_rural';
    if (!m[2]) { if (val.trim() !== '-') drop(ind, 'bare period with a value (unexpected)', `${f} ${reg}`); else drop(ind, 'no data shown by BPS ("-", "..." or blank)', `${f} ${reg}`); continue; }
    if (ind === 'poverty_line_rural' && urban.get(reg) === val) { drop(ind, 'rural value identical to urban (BPS table repeats the urban cell)', `${f} ${reg}`); continue; }
    add(ind, code, `${y}-${m[2].trim() === 'Maret' ? '03' : '09'}`, val, `${f} ${reg}`);
  }
}

// ---- IPM provinces
for (let y = 2012; y <= 2025; y++) {
  const f = y <= 2020 ? `ipm_provinsi/ipm_prov_${y}.csv` : `ipm_provinsi/ipm_provinsi_${y}.csv`;
  for (const [reg, val] of csv(f).slice(1)) {
    const code = provCode(reg);
    if (!code) { drop('hdi_province', 'region name not recognised', `${f} ${reg}`); continue; }
    add('hdi_province', code, String(y), val, `${f} ${reg}`);
  }
}

// ---- IPM kabupaten/kota (new method)
const kabHeaderRows = []; // province header rows of the kab file, for the cross-check
for (let y = 2014; y <= 2024; y++) {
  const f = `ipm_kabkota/ipm_kabkota_${y}.csv`;
  let prov = null;
  for (const [reg, yr, val] of csv(f).slice(1)) {
    if (Number(yr) !== y) { drop('hdi_regency', 'year column differs from file name', `${f} ${reg}`); continue; }
    if (reg === reg.toUpperCase()) {
      prov = provCode(reg);
      if (!prov) { drop('hdi_regency', 'province header not recognised', `${f} ${reg}`); continue; }
      kabHeaderRows.push([y, prov, val]);
      continue;
    }
    if (!prov || prov === '00') { drop('hdi_regency', 'row outside a province block', `${f} ${reg}`); continue; }
    const key = reg.toLowerCase().replace(/[^a-z]/g, '');
    const k2 = KAB_ALIAS[key] ?? key;
    let code = kabByProv.get(prov)?.get(k2);
    if (!code && PAPUA_FAMILY.includes(prov)) for (const p of PAPUA_FAMILY) code ??= kabByProv.get(p)?.get(k2);
    if (!code) {
      if (num(val).nodata) drop('hdi_regency', 'no data shown by BPS ("-", "..." or blank)', `${f} ${reg}`);
      else drop('hdi_regency', 'kabupaten/kota name not found under its province code', `${f} ${prov} ${reg}`);
      continue;
    }
    add('hdi_regency', code, String(y), val, `${f} ${reg}`);
  }
}

// ---- wage, informal income
for (const y of [2016, 2024, 2025, 2026]) {
  const f = `upah_bersih_buruh_provinsi/upah_bersih_buruh_provinsi_${y}.csv`;
  const [h, ...body] = csv(f);
  const cols = { '02': h.indexOf('Jumlah - Februari'), '08': h.indexOf('Jumlah - Agustus'), '': h.indexOf('Jumlah - Tahunan') };
  if (Object.values(cols).some((c) => c < 0)) throw new Error(`${f}: Jumlah columns not found`);
  for (const r of body) {
    const code = provCode(r[0]);
    if (!code) { drop('wage_employee_net', 'region name not recognised', `${f} ${r[0]}`); continue; }
    for (const [p, c] of Object.entries(cols)) add('wage_employee_net', code, p ? `${y}-${p}` : String(y), r[c], `${f} ${r[0]} (${p || 'Tahunan'})`);
  }
}
for (let y = 2018; y <= 2025; y++) {
  const f = `upah_bersih_informal_provinsi/upah_bersih_informal_provinsi_${y}.csv`;
  const [h, ...body] = csv(f);
  const c = h.indexOf('Jumlah (Rp)');
  if (c < 0) throw new Error(`${f}: Jumlah column not found`);
  for (const r of body) {
    const code = provCode(r[0]);
    if (!code) { drop('income_informal_net', 'region name not recognised', `${f} ${r[0]}`); continue; }
    add('income_informal_net', code, String(y), r[c], `${f} ${r[0]}`);
  }
}

// ---- population
for (const y of [1971, 1980, 1990, 1995, 2000, 2010]) {
  const f = `penduduk_provinsi/penduduk_provinsi_${y}.csv`;
  for (const [reg, val] of csv(f).slice(1)) {
    const code = provCode(reg);
    if (!code) { drop('population_census', 'region name not recognised', `${f} ${reg}`); continue; }
    const n = num(val);
    if (n.v !== undefined && !/^\d+$/.test(val.trim())) { drop('population_census', 'census count not a plain integer', `${f} ${reg}`); continue; }
    add('population_census', code, String(y), n.v !== undefined ? String(n.v / 1000).replace('.', ',') : val, `${f} ${reg}`);
  }
}
for (let y = 2015; y <= 2020; y++) {
  const f = `penduduk_provinsi/penduduk_provinsi_${y}.csv`;
  const [h, ...body] = csv(f);
  const c = h.indexOf('Jumlah (ribu)');
  if (c < 0) throw new Error(`${f}: Jumlah column not found`);
  for (const r of body) {
    const code = provCode(r[0]);
    if (!code) { drop('population_projection', 'region name not recognised', `${f} ${r[0]}`); continue; }
    add('population_projection', code, String(y), r[c], `${f} ${r[0]}`);
  }
}

// ---- GRDP per capita, life expectancy
for (let y = 2010; y <= 2025; y++) {
  const f = `pdrb_per_kapita_provinsi/pdrb_per_kapita_provinsi_${y}.csv`;
  const [h, ...body] = csv(f);
  const a = h.indexOf('Harga Berlaku (Ribu Rupiah)'); const b = h.indexOf('Harga Konstan 2010 (Ribu Rupiah)');
  if (a < 0 || b < 0) throw new Error(`${f}: columns not found`);
  for (const r of body) {
    const code = provCode(r[0]);
    if (!code) { drop('grdp_per_capita_current', 'region name not recognised', `${f} ${r[0]}`); continue; }
    add('grdp_per_capita_current', code, String(y), r[a], `${f} ${r[0]}`);
    add('grdp_per_capita_constant', code, String(y), r[b], `${f} ${r[0]}`);
  }
}
for (let y = 2010; y <= 2024; y++) {
  const f = `angka_harapan_hidup_provinsi/angka_harapan_hidup_provinsi_${y}.csv`;
  const [h, ...body] = csv(f);
  const a = h.indexOf('Laki-laki (Tahun)'); const b = h.indexOf('Perempuan (Tahun)');
  if (a < 0 || b < 0) throw new Error(`${f}: columns not found`);
  for (const r of body) {
    const code = provCode(r[0]);
    if (!code) { drop('life_expectancy_male', 'region name not recognised', `${f} ${r[0]}`); continue; }
    add('life_expectancy_male', code, String(y), r[a], `${f} ${r[0]}`);
    add('life_expectancy_female', code, String(y), r[b], `${f} ${r[0]}`);
  }
}

// ---- checks that need the whole set
const get = (ind, code, p) => rows.find((r) => r[0] === ind && r[1] === code && r[2] === p)?.[3];
const idx = new Map(rows.map((r) => [`${r[0]}|${r[1]}|${r[2]}`, r[3]]));
const g = (ind, code, p) => idx.get(`${ind}|${code}|${p}`);

// 1. IPM province series vs the province header rows of the kab/kota file (two different saved tables)
let ipmChecked = 0; const ipmDiff = [];
for (const [y, prov, val] of kabHeaderRows) {
  const n = num(val); if (n.v === undefined) continue;
  const other = g('hdi_province', prov, String(y));
  if (other === undefined) continue;
  ipmChecked++;
  if (Math.abs(other - n.v) > 0.005) ipmDiff.push(`${y} ${prov}: province file ${other} vs kab file ${n.v}`);
}
xcheck.lines.push(`IPM province table vs province header rows of the kab/kota table, 2014-2024: ${ipmChecked} pairs compared, ${ipmDiff.length} differ${ipmDiff.length ? ': ' + ipmDiff.slice(0, 12).join('; ') : ''}`);

// 2. single-year duplicates of tables already in the series folders
{
  const cmp = (name, pairs) => {
    let ok = 0; const bad = [];
    for (const [a, b, label] of pairs) { if (a === undefined || b === undefined) continue; if (Math.abs(a - b) < 1e-9) ok++; else bad.push(`${label}: ${a} vs ${b}`); }
    xcheck.lines.push(`${name}: ${ok} equal, ${bad.length} different${bad.length ? ': ' + bad.slice(0, 8).join('; ') : ''}`);
  };
  const pairs = [];
  for (const [reg, y, per, val] of csv('tpt/tpt_2026.csv').slice(1)) { const c = provCode(reg); const o = csv('tpt_provinsi_2026.csv').slice(1).find((r) => r[0] === reg); if (o && c) pairs.push([num(val).v, num(o[2]).v, `TPT 2026 ${reg}`]); }
  cmp('TPT 2026-02: per-year file vs single-year file', pairs);
  const p2 = []; const old = csv('penduduk_miskin_provinsi_2025.csv'); const oh = old[0];
  for (const r of old.slice(1)) { const c = provCode(r[0]); if (!c) continue;
    p2.push([g('poverty_rate', c, '2025-03'), num(r[oh.indexOf('persentase_maret')]).v, `rate ${r[0]}`]);
    p2.push([g('poverty_count', c, '2025-03'), num(r[oh.indexOf('penduduk_miskin_maret_ribu')]).v, `count ${r[0]}`]); }
  cmp('Poverty 2025-03: per-year file vs combined 2025 file (rate and count)', p2);
  const p3 = []; const og = csv('garis_kemiskinan_provinsi_2026.csv'); const gh = og[0];
  for (const r of og.slice(1)) { const c = provCode(r[0]); if (!c) continue;
    p3.push([g('poverty_line_urban', c, '2026-03'), num(r[gh.indexOf('perkotaan_semester1_maret')]).v, `urban ${r[0]}`]);
    p3.push([g('poverty_line_rural', c, '2026-03'), num(r[gh.indexOf('perdesaan_semester1_maret')]).v, `rural ${r[0]}`]); }
  cmp('Poverty line 2026-03: per-year file vs single-year file', p3);
}

// 3. provinces sum to the national row (counts only): tolerance 0.5 percent of the national figure
for (const ind of ['population_census', 'population_projection', 'poverty_count']) {
  const periods = [...new Set(rows.filter((r) => r[0] === ind).map((r) => r[2]))].sort();
  const bad = []; let ok = 0;
  for (const p of periods) {
    const nat = g(ind, '00', p); if (nat === undefined) { bad.push(`${p}: no national row`); continue; }
    const sum = rows.filter((r) => r[0] === ind && r[2] === p && r[1] !== '00').reduce((s, r) => s + r[3], 0);
    if (Math.abs(sum - nat) / nat > 0.005) bad.push(`${p}: provinces ${sum.toFixed(1)} vs national ${nat}`); else ok++;
  }
  xcheck.lines.push(`${ind}: provinces sum to the national row within 0.5 percent for ${ok} of ${periods.length} periods${bad.length ? '; off: ' + bad.join('; ') : ''}`);
}

// 4. year-to-year jumps in province series (index/percent series): flag steps beyond a ceiling
const JUMP = { hdi_province: 3, life_expectancy_male: 3, life_expectancy_female: 3, unemployment_rate: 6, poverty_rate: 6 };
const jumps = [];
for (const [ind, lim] of Object.entries(JUMP)) {
  const by = new Map();
  for (const r of rows) if (r[0] === ind && r[1] !== '00') (by.get(r[1]) ?? by.set(r[1], []).get(r[1])).push(r);
  for (const [code, rs] of by) {
    rs.sort((a, b) => a[2].localeCompare(b[2]));
    for (let i = 1; i < rs.length; i++) {
      if (yearOf(rs[i][2]) - yearOf(rs[i - 1][2]) > 1) continue;
      if (Math.abs(rs[i][3] - rs[i - 1][3]) > lim) jumps.push(`${ind} ${code} ${rs[i - 1][2]}->${rs[i][2]}: ${rs[i - 1][3]} -> ${rs[i][3]}`);
    }
  }
}
xcheck.lines.push(`Year-to-year jumps beyond the ceiling (HDI/life expectancy 3, TPT/poverty rate 6): ${jumps.length}${jumps.length ? ': ' + jumps.join('; ') : ''}`);

// 5. province count per indicator and period
const counts = {};
for (const r of rows) {
  if (IND[r[0]].level !== 'provinsi') continue;
  const k = r[0];
  counts[k] ??= {};
  const c = counts[k][r[2]] ??= { prov: 0, national: 0 };
  if (r[1] === '00') c.national++; else c.prov++;
}
report.counts = counts;
report.crossChecks = xcheck.lines;

// ---- write
rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[1] < b[1] ? -1 : 1));
const used = new Set(rows.map((r) => r[0]));
for (const id of Object.keys(IND)) if (!used.has(id)) throw new Error(`no rows for ${id}`);
writeFileSync(`${ROOT}data/bps-stats.tsv`, 'indicator\tregion_code\tperiod\tvalue\n' + rows.map((r) => r.join('\t')).join('\n') + '\n');
writeFileSync(`${ROOT}data/bps-indicators.json`, JSON.stringify({
  retrieved: '2026-10-12',
  source: 'Badan Pusat Statistik (BPS), statistics tables at bps.go.id, read in a browser on 2026-10-12 and saved as CSV; values as shown on the page',
  indicators: Object.values(IND)
}, null, 1) + '\n');
mkdirSync(`${ROOT}build`, { recursive: true });
report.rows = rows.length;
report.rowsPerIndicator = Object.fromEntries([...used].map((i) => [i, rows.filter((r) => r[0] === i).length]));
writeFileSync(`${ROOT}build/bps-stats-report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ rows: rows.length, perIndicator: report.rowsPerIndicator, crossChecks: report.crossChecks }, null, 1));
for (const [k, v] of Object.entries(report.dropped)) console.log(`DROP ${v.count}  ${k}  e.g. ${v.examples.join(' | ')}`);

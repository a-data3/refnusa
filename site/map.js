// Map page. No library, no inline script (CSP script-src 'self'). Geometry comes from /map/*.json
// (built by scripts/build-map.mjs); values come from the same-origin REST API.
import { parseHash, formatHash } from './map-state.js';
import { unitsFor, pickRice, PP_METHOD, PP_CAVEAT, COMPARE_CAVEAT } from './purchasing.js';
const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const idr = new Intl.NumberFormat('id-ID');
const rupiah = (v) => `Rp${idr.format(v)}`;
const juta = (v) => `Rp${(v / 1e6).toFixed(2).replace('.', ',')} jt`;
const dateId = (d) => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthId = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const FINE_POINTER = window.matchMedia('(hover: hover)').matches;
const PHONE = window.matchMedia('(max-width: 899px)');
const REDUCED = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAC = /Mac|iPhone|iPad/.test(navigator.platform ?? '');

const state = { dataset: 'ump', stat: null, period: null, year: 2026, prov: null, view: 'map', sel: null, sortBy: 'nilai', sortDir: 'desc', commodity: 'beras', month: null, market: 'tradisional', cmp: null, rank: 'top' };
const geoCache = new Map();
const sets = new Map();       // "ump|2026", "umk|2026", "pangan|beras|2026-10", "stat|id|period" -> Map(code -> row)
const metas = new Map();      // same keys -> { national }
const inflight = new Map();
let years = { ump: [2026], umk: [2026] };
let commodities = [];         // the 10 groups from /v1/food-prices/commodities, each with items
let foodMarkets = ['tradisional']; // markets that have data today
let datasets = new Map();     // /v1/datasets rows by id; caveat, source_url and source_label when the API gives them
let statList = [];            // from /v1/stats/indicators
let regions = [];             // regions on screen: {c, n, d, x, y}
let bboxes = [];              // user-space bounding box of each region, same order
let curSet = null;            // Map of the dataset on screen
let ranks = new Map();        // code -> rank (1 = highest)
let summary = null;           // { n, min, max, median, minR, maxR }
let valueOf = () => undefined; // code -> row | undefined
let runId = 0;
let notice = '';
let renderedGeo = null;
let provList = [];
let shownVal = null;          // number on screen in the detail panel, for the count-up

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else e.setAttribute(k, v); }
  for (const k of kids) e.append(k);
  return e;
}
function sv(tag, props = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  for (const k of kids) e.append(k);
  return e;
}

/* ---------- icons: one 16px grid, one 1.6 stroke ---------- */
const ICONS = {
  plus: 'M8 3v10M3 8h10', minus: 'M3 8h10',
  fit: 'M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10',
  expand: 'M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9',
  download: 'M8 2.5v7.5M4.8 7.2L8 10.4l3.2-3.2M3 13h10',
  link: 'M6.5 9.5l3-3M7 4.5l.9-.9a2.5 2.5 0 013.5 3.5l-.9.9M9 11.5l-.9.9a2.5 2.5 0 01-3.5-3.5l.9-.9',
  play: 'M5 3.5v9l7-4.5z', pause: 'M5.5 3.5v9M10.5 3.5v9',
  search: 'M7 2.8a4.2 4.2 0 100 8.4 4.2 4.2 0 000-8.4zM10.2 10.2l3.3 3.3',
  chevron: 'M4 6l4 4 4-4', close: 'M4 4l8 8M12 4l-8 8', back: 'M9.5 3.5L5 8l4.5 4.5'
};
const icon = (n) => sv('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false' }, sv('path', { d: ICONS[n] }));
for (const e of document.querySelectorAll('[data-icon]')) e.replaceChildren(icon(e.dataset.icon));

/* ---------- dataset helpers ---------- */
const isFood = () => state.dataset === 'pangan';
const isStat = () => state.dataset === 'stat';
const statMeta = () => statList.find((s) => s.id === state.stat);
const statSpec = () => STATS[state.stat] ?? { label: state.stat, kind: 'num2', unit: '' };
const kabStat = () => isStat() && statMeta()?.level === 'kabupaten';
const kabLevel = () => state.dataset === 'umk' || kabStat();   // drawn on kabupaten/kota geometry
const warm = () => isStat() && !!statSpec().bad;               // higher is worse: its own warm scale
const allComm = () => commodities.flatMap((c) => [c, ...(c.items ?? []).map((i) => ({ ...i, group: c }))]);
const comm = () => allComm().find((c) => c.code === state.commodity);
const MARKET = { tradisional: 'pasar tradisional', modern: 'pasar modern' };
const dsName = () => (isStat() ? statSpec().label : isFood() ? `Harga ${comm()?.name_id?.toLowerCase() ?? state.commodity}` : state.dataset.toUpperCase());
const dsLabel = () => (isStat() ? statSpec().label : isFood() ? `Harga ${comm()?.name_id?.toLowerCase() ?? state.commodity}${state.market === 'modern' ? ' (pasar modern)' : ''}` : state.dataset === 'umk' ? 'UMK kabupaten/kota' : 'UMP provinsi');
const dsValue = () => (isStat() ? `stat:${state.stat}` : state.dataset);
const keyOf = (s) => (s.dataset === 'stat' ? `stat|${s.stat}|${s.period}` : s.dataset === 'pangan' ? `pangan|${s.commodity}|${s.month}|${s.market}` : `${s.dataset}|${s.year}`);
const cur = () => ({ dataset: state.dataset, stat: state.stat, period: state.period, year: state.year, commodity: state.commodity, month: state.month, market: state.market });
const dsKey = () => keyOf(cur());
const unitText = () => (isStat() ? statSpec().unit : isFood() ? 'per kg' : 'per bulan');
const money = (v) => (isStat() ? statFmt(v) : isFood() ? `${rupiah(v)}/kg` : rupiah(v));
const shortMoney = (v) => (isStat() ? statFmt(v) : isFood() ? rupiah(v) : juta(v));
const periodId = (p) => (/^\d{4}-\d{2}$/.test(p ?? '') ? monthId(p) : p === 'terbaru' ? 'Terbaru' : String(p ?? ''));
const periodText = () => periodId(curPeriod());
const whenText = (row) => row.when ?? dateId(row.effective_date);
const valueText = (v) => (isStat() ? statFmt(v) : rupiah(v));
const noun = () => (kabLevel() || state.prov ? 'kabupaten/kota' : 'provinsi');
const periodsAsc = () => (isStat() ? [...(statMeta()?.periods ?? [])] : isFood() ? [...(state.market === 'modern' ? [] : monthsOf(comm()).reverse()), 'terbaru'] : [...years[state.dataset === 'umk' ? 'umk' : 'ump']].sort((a, b) => a - b).map(String));
const curPeriod = () => (isStat() ? state.period : isFood() ? state.month : String(state.year));
function setPeriodState(p) { if (isStat()) state.period = p; else if (isFood()) state.month = p; else state.year = Number(p); }
function specFor(p) { const s = cur(); if (isStat()) s.period = p; else if (isFood()) s.month = p; else s.year = Number(p); return s; }
// Provinces are the national geometry for UMP, food prices and province indicators; UMK and kabupaten/kota indicators are national at kabupaten/kota level.
const geoFile = () => {
  if (kabLevel()) return state.prov ? `kab-${state.prov}` : 'kab-all';
  if (state.dataset === 'ump') return state.prov ? `kab-${state.prov}` : 'provinsi';
  return 'provinsi';
};
const canDrill = () => state.dataset === 'ump' && !state.prov;
function mode() { return state.dataset === 'ump' && state.prov ? 'idle' : 'values'; }
const regionName = (code) => provList.find((r) => r.c === code)?.n ?? code;
const SHORT = { 'Daerah Khusus Ibukota Jakarta': 'DKI Jakarta', 'Daerah Istimewa Yogyakarta': 'DI Yogyakarta', 'Kepulauan Bangka Belitung': 'Kep. Bangka Belitung', 'Kepulauan Riau': 'Kep. Riau', 'Nusa Tenggara Barat': 'NTB', 'Nusa Tenggara Timur': 'NTT', 'Papua Barat Daya': 'Papua Barat Daya' };
const shortName = (n) => SHORT[n] ?? n.replace(/^Kabupaten\s+/i, 'Kab. ').replace(/^Provinsi\s+/i, '').replace(/^Kepulauan\s+/i, 'Kep. ');
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const nfc = (d) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: d });
// Short labels for the legend bar: no "Rp", compact units.
const compactRp = (v) => (v >= 1e6 ? `${nfc(2).format(v / 1e6)} jt` : `${nfc(0).format(v / 1e3)} rb`);
function rampLabel(v) {
  if (!isStat()) return isFood() ? `${nfc(1).format(v / 1000)} rb` : `${nfc(2).format(v / 1e6)} jt`;
  const k = statSpec().kind;
  return k === 'pct' ? `${nfc(1).format(v)}%` : k === 'idr' ? compactRp(v) : Math.abs(v) >= 100 ? nfc(0).format(v) : nfc(1).format(v);
}
function changeText(now, before) {
  const d = now - before;
  const sign = d > 0 ? '+' : d < 0 ? '-' : '';
  const ab = Math.abs(d);
  const bad = !!(isStat() && statSpec().bad);
  const cls = d === 0 ? '' : (d > 0) === bad ? 'down' : 'up';
  if (isStat() && statSpec().kind === 'pct') { const t = `${sign}${nfc(2).format(ab)} poin`; return { t, short: t, amt: '', cls }; }
  const pct = before ? `${sign}${nfc(1).format((ab / Math.abs(before)) * 100)}%` : '';
  const amt = `${sign}${isStat() ? (statSpec().kind === 'idr' ? rupiah(Math.round(ab)) : nfc(2).format(ab)) : rupiah(Math.round(ab))}`;
  return { t: `${amt}${pct ? ` (${pct})` : ''}`, short: pct || amt, amt, cls };
}


/* ---------- data ---------- */
async function getJSON(url) {
  try {
    const r = await fetch(url, { headers: { accept: 'application/json' } });
    let body = null;
    try { body = await r.json(); } catch { /* not JSON */ }
    return { status: r.status, body };
  } catch { return { status: 0, body: null }; }
}
async function geo(file) {
  if (!geoCache.has(file)) geoCache.set(file, fetch(`/map/${file}.json`).then((r) => { if (!r.ok) throw new Error(file); return r.json(); }).catch((e) => { geoCache.delete(file); throw e; }));
  return geoCache.get(file);
}
// The set of years comes from the API, never from a constant: /v1/datasets lists them per wage dataset.
let datasetsReq;
const getDatasets = () => (datasetsReq ??= getJSON('/v1/datasets'));
async function loadYears(ds) {
  const { body } = await getDatasets();
  const list = body?.datasets?.find((d) => d.dataset === 'wages_' + ds)?.years;
  years[ds] = list?.length ? list.map(Number).sort((a, b) => b - a) : [2026];
}
async function loadCommodities() {
  const { body } = await getJSON('/v1/food-prices/commodities');
  commodities = body?.commodities ?? [];
  foodMarkets = body?.markets?.length ? body.markets : ['tradisional'];
}
// Caveat and source link per dataset come from /v1/datasets when it carries them; nothing is shown otherwise.
async function loadDatasets() {
  const { body } = await getJSON('/v1/datasets');
  datasets = new Map((body?.datasets ?? []).map((d) => [d.dataset ?? d.id, d]));
}
const DS_ID = { ump: 'wages_ump', umk: 'wages_umk', pangan: 'food_prices', stat: 'stats' };
async function loadStats() {
  const { body } = await getJSON('/v1/stats/indicators');
  statList = (body?.indicators ?? []).filter((s) => STATS[s.id] && s.periods?.length);
}
function monthsOf(c) {
  if (!c?.first_month || !c?.last_month) return [];
  const out = [];
  let [y, m] = c.first_month.split('-').map(Number);
  const [ly, lm] = c.last_month.split('-').map(Number);
  while (y < ly || (y === ly && m <= lm)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m += 1; if (m > 12) { m = 1; y += 1; } }
  return out.reverse();
}
function failNotice(status) {
  if (status === 429) notice = 'Terlalu banyak permintaan, coba lagi sebentar lagi.';
  else if (status !== 404) notice = 'Data tidak dapat dimuat saat ini.';
}
// One call per dataset and period: UMP and UMK answer all regions at once, food prices all provinces.
function fillSet(s) {
  const key = keyOf(s);
  if (sets.has(key)) return Promise.resolve(sets.get(key));
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    let url, shape;
    if (s.dataset === 'stat') {
      url = `/v1/stats/values?indicator=${s.stat}&period=${s.period}`;
      shape = (b) => b.values.map((v) => ({ code: v.region_code, row: { value: v.value, source_instrument: b.indicator.source_instrument, source_url: b.indicator.source_url, when: periodId(b.period) } }));
    } else if (s.dataset === 'pangan') {
      url = `/v1/food-prices/latest?commodity=${s.commodity}&market=${s.market}${s.month === 'terbaru' ? '' : `&month=${s.month}`}`;
      shape = (b) => b.prices.map((p) => ({ code: p.province_code, row: { value: p.price_idr_per_kg, source_instrument: b.source_instrument, effective_date: p.observed_on, source_url: b.source_url, note: b.price_type, market: p.market ?? s.market } }));
    } else if (s.dataset === 'umk') {
      url = `/v1/wages/umk?year=${s.year}`;
      shape = (b) => b.umk.map((r) => ({ code: r.regency_code, row: { ...r, value: r.amount_idr } }));
    } else {
      url = `/v1/wages/ump?year=${s.year}`;
      shape = (b) => b.ump.map((r) => ({ code: r.province_code, row: { ...r, value: r.amount_idr } }));
    }
    const { status, body } = await getJSON(url);
    inflight.delete(key);
    if (status === 200 && body) {
      try {
        const m = new Map();
        for (const { code, row } of shape(body)) m.set(code, row);
        metas.set(key, { national: s.dataset === 'stat' ? body.national : null, observed: body.observed_on_max ?? null, source_url: body.source_url ?? body.indicator?.source_url ?? null });
        sets.set(key, m);
        return m;
      } catch { failNotice(0); return null; }
    }
    if (status === 404) { const m = new Map(); sets.set(key, m); return m; }
    failNotice(status);
    return null;
  })();
  inflight.set(key, p);
  return p;
}

/* ---------- BPS indicators ---------- */
// Labels, units and colour direction are display choices; periods and caveats follow
// data/bps-indicators.json. bad = a higher value is worse (warm scale, the others use the blue one).
const nf = (d) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: d });
const STATS = {
  unemployment_rate: { label: 'Pengangguran terbuka (TPT)', unit: 'persen', kind: 'pct', bad: true },
  poverty_rate: { label: 'Penduduk miskin', unit: 'persen dari penduduk', kind: 'pct', bad: true },
  poverty_count: { label: 'Jumlah penduduk miskin', unit: 'ribu jiwa', kind: 'ribu', bad: true },
  poverty_line_total: { label: 'Garis kemiskinan', unit: 'rupiah per orang per bulan', kind: 'idr' },
  poverty_line_urban: { label: 'Garis kemiskinan perkotaan', unit: 'rupiah per orang per bulan', kind: 'idr' },
  poverty_line_rural: { label: 'Garis kemiskinan perdesaan', unit: 'rupiah per orang per bulan', kind: 'idr' },
  hdi_province: { label: 'IPM provinsi', unit: 'poin indeks', kind: 'num2' },
  hdi_regency: { label: 'IPM kabupaten/kota', unit: 'poin indeks', kind: 'num2' },
  life_expectancy_male: { label: 'Harapan hidup laki-laki', unit: 'tahun', kind: 'num2' },
  life_expectancy_female: { label: 'Harapan hidup perempuan', unit: 'tahun', kind: 'num2' },
  wage_employee_net: { label: 'Upah bersih buruh/karyawan', unit: 'rupiah per bulan', kind: 'idr' },
  income_informal_net: { label: 'Pendapatan bersih pekerja informal', unit: 'rupiah per bulan', kind: 'idr' },
  population_census: { label: 'Penduduk (sensus dan SUPAS)', unit: 'ribu jiwa', kind: 'ribu' },
  population_projection: { label: 'Penduduk (proyeksi BPS)', unit: 'ribu jiwa', kind: 'ribu' },
  grdp_per_capita_current: { label: 'PDRB per kapita, harga berlaku', unit: 'ribu rupiah per orang per tahun', kind: 'ribu' },
  grdp_per_capita_constant: { label: 'PDRB per kapita, harga konstan 2010', unit: 'ribu rupiah per orang per tahun', kind: 'ribu' },
  inflation_yoy: { label: 'Inflasi (YoY)', unit: 'persen, dibanding bulan yang sama tahun lalu', kind: 'pct', bad: true },
  cpi: { label: 'IHK (2022=100)', unit: 'poin indeks, 2022=100', kind: 'num2' },
  inflation_yoy_regency: { label: 'Inflasi (YoY) kabupaten/kota', unit: 'persen, dibanding bulan yang sama tahun lalu', kind: 'pct', bad: true },
  poverty_depth_p1: { label: 'Indeks kedalaman kemiskinan (P1)', unit: 'persen', kind: 'pct', bad: true },
  poverty_severity_p2: { label: 'Indeks keparahan kemiskinan (P2)', unit: 'persen', kind: 'pct', bad: true },
  gini_ratio: { label: 'Rasio Gini', unit: 'rasio, 0 sampai 1', kind: 'num3', bad: true },
  grdp_growth: { label: 'Pertumbuhan PDRB (harga konstan 2010)', unit: 'persen per tahun', kind: 'pct' },
  grdp_current: { label: 'PDRB harga berlaku', unit: 'miliar rupiah', kind: 'ribu' },
  grdp_constant: { label: 'PDRB harga konstan 2010', unit: 'miliar rupiah', kind: 'ribu' },
  labour_force_participation: { label: 'Partisipasi angkatan kerja (TPAK)', unit: 'persen', kind: 'pct' },
  underemployment_rate: { label: 'Setengah pengangguran', unit: 'persen', kind: 'pct', bad: true },
  informal_employment_share: { label: 'Pekerja informal', unit: 'persen dari yang bekerja', kind: 'pct', bad: true },
  calorie_intake_per_capita: { label: 'Konsumsi kalori per hari', unit: 'kkal per orang per hari', kind: 'ribu' },
  protein_intake_per_capita: { label: 'Konsumsi protein per hari', unit: 'gram per orang per hari', kind: 'num2' },
  rice_harvested_area: { label: 'Luas panen padi', unit: 'hektare', kind: 'ribu' },
  rice_yield: { label: 'Produktivitas padi', unit: 'kuintal per hektare', kind: 'num2' },
  rice_production: { label: 'Produksi padi', unit: 'ton', kind: 'ribu' },
  spending_food_per_capita: { label: 'Pengeluaran makanan per kapita', unit: 'rupiah per orang per bulan', kind: 'idr' },
  spending_nonfood_per_capita: { label: 'Pengeluaran bukan makanan per kapita', unit: 'rupiah per orang per bulan', kind: 'idr' },
  spending_total_per_capita: { label: 'Pengeluaran total per kapita', unit: 'rupiah per orang per bulan', kind: 'idr' }
};
const statFmt = (v) => {
  const k = statSpec().kind;
  return k === 'pct' ? `${nf(2).format(v)}%` : k === 'idr' ? rupiah(v) : k === 'ribu' ? nf(0).format(v) : k === 'num3' ? nf(3).format(v) : nf(2).format(v);
};
const PAPUA = 'Papua Selatan (93), Papua Tengah (94), Papua Pegunungan (95) dan Papua Barat Daya (96) tidak punya nilai sebelum provinsinya terbentuk. Setelah pemekaran, angka Papua (91) dan Papua Barat (92) hanya mencakup wilayah yang lebih kecil, sehingga deret keduanya tidak sebanding antara 2021, 2022 dan 2023. Kalimantan Utara (65) mulai antara 2012 dan 2015 menurut indikator, atau pada tahun pertama indikator itu bila lebih baru.';
const CAVEAT = {
  unemployment_rate: 'Satu angka per wilayah per tahun: survei Agustus bila ada, selain itu angka tahunan (1986 sampai 2004) atau Februari (2026 hanya Februari). 1995 tidak ditawarkan tabel BPS.',
  poverty_rate: 'Survei Maret (2015 sampai 2025) dan September 2025; survei September lainnya tidak tersimpan.',
  poverty_count: 'Survei Maret (2015 sampai 2025) dan September 2025; survei September lainnya tidak tersimpan.',
  poverty_line_total: 'Hanya Maret dan September 2025 yang tersimpan.',
  poverty_line_urban: 'Satu semester per tahun: September untuk 2013 sampai 2022, 2024 dan 2025; Maret untuk 2023 dan 2026. DKI Jakarta tidak punya garis perdesaan.',
  poverty_line_rural: 'Satu semester per tahun: September untuk 2013 sampai 2022, 2024 dan 2025; Maret untuk 2023 dan 2026. DKI Jakarta tidak punya garis perdesaan.',
  hdi_province: 'Ada patahan deret pada 2020: sejak 2020 tabel provinsi BPS memberi nilai lebih tinggi daripada tren 2012 sampai 2019 dan daripada tabel kabupaten/kota (Aceh 2020: 73,29 di tabel provinsi, 71,99 di tabel kabupaten/kota). Jangan menyambung 2019 ke 2020 sebagai satu tren, dan jangan membandingkan IPM provinsi dengan IPM kabupaten/kota sejak 2020.',
  hdi_regency: 'Sejak 2020 nilai kabupaten/kota lebih rendah daripada deret IPM provinsi, jadi keduanya jangan dibandingkan langsung (Aceh 2020: 71,99 di sini, 73,29 di tabel provinsi). Tahun 2025 tidak ditawarkan tabel BPS. Nama di tabel BPS dicocokkan ke kode Kemendagri; baris yang tidak cocok dengan tepat satu kode dibuang. Wilayah di provinsi Papua yang baru hanya berdata bila BPS menampilkannya.',
  life_expectancy_male: 'Kalimantan Utara kosong untuk 2010 sampai 2012.',
  life_expectancy_female: 'Kalimantan Utara kosong untuk 2010 sampai 2012.',
  wage_employee_net: 'Hanya 2016, 2024, 2025 dan 2026 yang tersimpan, dari survei Februari atau Agustus (Sakernas).',
  income_informal_net: 'Tahunan, 2018 sampai 2025.',
  population_census: 'Hanya tahun sensus dan SUPAS: 1971, 1980, 1990, 1995, 2000 dan 2010. Provinsi yang belum ada tidak punya nilai.',
  population_projection: 'Proyeksi BPS untuk 2015 sampai 2020, laki-laki dan perempuan.',
  grdp_per_capita_current: 'Seri 2010, 2010 sampai 2025.',
  grdp_per_capita_constant: 'Seri 2010, 2010 sampai 2025.',
  inflation_yoy: 'Bulanan, Januari 2024 sampai bulan terbaru, tahun dasar 2022=100. Angka nasional memakai baris INDONESIA BPS. Diperbarui manual setiap bulan.',
  cpi: 'Bulanan, Januari 2024 sampai bulan terbaru, tahun dasar 2022=100. Setiap provinsi punya indeks sendiri dengan 2022=100, jadi nilainya menunjukkan kenaikan harga sejak 2022, bukan perbandingan tingkat harga antarprovinsi.',
  inflation_yoy_regency: 'BPS mengukur 150 kota IHK; 149 dicocokkan ke kode kabupaten/kota (Kota Jakarta mencakup seluruh DKI Jakarta dan tidak punya satu kode). Wilayah di luar kota IHK tidak berdata.',
  poverty_depth_p1: 'Survei Maret dan September (tahun tanpa angka semester memakai angka tahunan, 2007 sampai 2009). Ukuran seberapa jauh rata-rata pengeluaran penduduk miskin di bawah garis kemiskinan. Perkotaan dan perdesaan digabung.',
  poverty_severity_p2: 'Survei Maret dan September (tahun tanpa angka semester memakai angka tahunan). Ukuran ketimpangan di antara penduduk miskin. Perkotaan dan perdesaan digabung.',
  gini_ratio: 'Survei Maret dan September; tahun tanpa angka semester memakai angka tahunan (2002 sampai 2009). Perkotaan dan perdesaan digabung. Nol berarti sama rata, satu berarti satu rumah tangga menguasai semuanya.',
  grdp_growth: 'Tahunan, 2011 sampai 2025, seri 2010.',
  grdp_current: 'Tahunan, 2010 sampai 2025, seri 2010. Satuan miliar rupiah seperti dalam tabel BPS.',
  grdp_constant: 'Tahunan, 2010 sampai 2025, seri 2010. Satuan miliar rupiah seperti dalam tabel BPS.',
  labour_force_participation: 'Februari dan Agustus, 2021 sampai 2026 (BPS hanya menyediakan tabel provinsi ini sejak 2021).',
  underemployment_rate: 'Tahunan, 2015 sampai 2025 (Sakernas).',
  informal_employment_share: 'Tahunan, 2018 sampai 2025 (Sakernas, indikator TPB 8.3.1). BPS tidak mencantumkan satuan; nilainya persentase.',
  calorie_intake_per_capita: 'Tahunan, 2007 sampai 2025 (Susenas). Angka konsumsi, bukan ketersediaan.',
  protein_intake_per_capita: 'Tahunan, 2007 sampai 2025 (Susenas).',
  rice_harvested_area: 'Tahunan, 2018 sampai 2024 (padi gabah, survei kerangka sampel area).',
  rice_yield: 'Tahunan, 2018 sampai 2024, kuintal per hektare seperti dalam tabel BPS.',
  rice_production: 'Tahunan, 2018 sampai 2024, ton gabah kering giling seperti dalam tabel BPS.',
  spending_food_per_capita: 'Tahunan, 2011 sampai 2025 (Susenas), perkotaan dan perdesaan digabung.',
  spending_nonfood_per_capita: 'Tahunan, 2011 sampai 2025 (Susenas), perkotaan dan perdesaan digabung.',
  spending_total_per_capita: 'Tahunan, 2011 sampai 2025 (Susenas), perkotaan dan perdesaan digabung.'
};
const PAPUA_OK = new Set(Object.keys(STATS).filter((k) => !['hdi_regency', 'population_census', 'inflation_yoy', 'cpi', 'inflation_yoy_regency'].includes(k)));
const caveats = (id) => [CAVEAT[id], PAPUA_OK.has(id) ? PAPUA : ''].filter(Boolean).join(' ');

/* ---------- colour classes ---------- */
function classify(rows) {
  const vals = rows.map((r) => r.value).sort((a, b) => a - b);
  if (!vals.length) return { cls: () => 'nd', legend: [] };
  const k = Math.min(5, new Set(vals).size);
  const edges = [];
  for (let i = 1; i < k; i++) edges.push(vals[Math.floor((vals.length * i) / k)]);
  const P = warm() ? 'b' : 'c';
  const cls = (v) => { let i = 0; while (i < edges.length && v >= edges[i]) i++; return `${P}${i}`; };
  const legend = Array.from({ length: k }, (_, i) => {
    const inClass = vals.filter((v) => cls(v) === `${P}${i}`);
    return inClass.length ? { cls: `${P}${i}`, min: inClass[0], max: inClass.at(-1) } : null;
  }).filter(Boolean);
  return { cls, legend };
}

/* ---------- state -> screen ---------- */
function setStatus(t) { $('status').textContent = t; }
function setLoading(on) { $('stage').classList.toggle('loading', on); }
function showState(msg, act, fn) {
  $('state-msg').textContent = msg;
  const b = $('state-act');
  b.textContent = act;
  b.onclick = fn;
  $('state').hidden = false;
}
const clearState = () => { $('state').hidden = true; };
let toastT = 0;
function toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 1900); }

function label(r) {
  const row = valueOf(r.c);
  const more = canDrill() ? '. Tekan Enter untuk membuka peta kabupaten/kota' : '';
  if (mode() === 'idle') return state.prov ? r.n : `${r.n}${more}`;
  if (row) return `${r.n}: ${dsName()} ${money(row.value)}${rankText(r.c)}${more}`;
  return `${r.n}: belum ada data${more}`;
}
const rankText = (c) => (ranks.has(c) ? `, peringkat ${ranks.get(c)} dari ${summary.n}` : '');

let classer = classify([]);
function paint() {
  const svg = $('map');
  curSet = sets.get(dsKey()) ?? null;
  valueOf = (c) => (mode() === 'idle' ? undefined : curSet?.get(c));
  const rows = regions.map((r) => ({ r, row: valueOf(r.c) })).filter((x) => x.row);
  classer = classify(rows.map((x) => x.row));
  const desc = [...rows].sort((a, b) => b.row.value - a.row.value || a.r.n.localeCompare(b.r.n, 'id'));
  ranks = new Map();
  desc.forEach((x, i) => ranks.set(x.r.c, i > 0 && x.row.value === desc[i - 1].row.value ? ranks.get(desc[i - 1].r.c) : i + 1));
  summary = rows.length ? { n: rows.length, min: desc.at(-1).row.value, max: desc[0].row.value, median: median(rows.map((x) => x.row.value)), minR: desc.at(-1).r, maxR: desc[0].r, desc } : { n: 0, desc: [] };
  for (const p of svg.querySelectorAll('path[data-i]')) {
    const r = regions[Number(p.dataset.i)];
    const row = valueOf(r.c);
    p.setAttribute('class', mode() === 'idle' ? 'idle' : row ? classer.cls(row.value) : 'nd');
    p.setAttribute('aria-label', label(r));
  }
  renderLegend();
  renderHeadline();
  renderKpis();
  renderRank();
  renderCmp();
  if (state.view === 'table') renderTable();
}

function renderLegend() {
  const ul = $('legend');
  ul.replaceChildren();
  const idle = mode() === 'idle';
  $('legend-row').hidden = idle;
  if (idle) {
    const u = sets.get(`ump|${state.year}`)?.get(state.prov);
    setNote(`UMP ${regionName(state.prov)} ${state.year}: ${u ? rupiah(u.value) : 'belum ada data'}. Pilih "UMK kabupaten/kota" untuk nilai tiap wilayah.`);
    return;
  }
  classer.legend.forEach((l, i) => {
    const li = h('li', { title: `${shortMoney(l.min)} sampai ${shortMoney(l.max)}` }, h('i', { class: l.cls }), h('span', { class: 'lb' }, rampLabel(l.min)));
    if (i === classer.legend.length - 1 && l.max !== l.min) li.append(h('span', { class: 'lb end' }, rampLabel(l.max)));
    ul.append(li);
  });
  const dir = 'Makin ke kanan di legenda, makin tinggi nilainya';
  if (isStat()) {
    const nat = metas.get(dsKey())?.national;
    setNote(`${dsName()}, ${periodText()}, satuan: ${statSpec().unit}${nat != null ? `. Nasional: ${statFmt(nat)}` : ''}. Lima kelas dengan jumlah wilayah yang sama (kuantil); abu-abu berarti belum ada data bersumber. ${dir}${warm() ? ', dan nilai lebih tinggi lebih buruk' : ''}. Sumber: BPS. Catatan: ${caveats(state.stat)}`);
    return;
  }
  setNote(isFood()
    ? `${dsName()} per kg, ${MARKET[state.market]}, ${foodWhen()}: harga provinsi pada satu hari, bukan rata-rata bulanan. Sumber: PIHPS Nasional, Bank Indonesia. Lima kelas dengan jumlah provinsi yang sama (kuantil).`
    : `${state.dataset.toUpperCase()} per bulan, ${state.year}. Lima kelas dengan jumlah wilayah yang sama (kuantil) di antara wilayah yang berdata; abu-abu berarti belum ada data bersumber.`);
}
// The observation day for the food period on screen.
function foodWhen() {
  if (state.month !== 'terbaru') return `${periodText()}, hari pertama berdata di bulan itu`;
  const obs = metas.get(dsKey())?.observed;
  return obs ? `hari pengamatan ${dateId(obs)}` : 'hari pengamatan terbaru';
}
// The note under the legend ends with the dataset caveat and a source link, both from /v1/datasets when it has them.
function setNote(text) {
  const d = datasets.get(DS_ID[state.dataset]);
  const url = d?.source_url ?? metas.get(dsKey())?.source_url;
  const kids = [text];
  if (d?.caveat) kids.push(` ${d.caveat}`);
  if (/^https:\/\//.test(url ?? '')) kids.push(' ', h('a', { href: url, rel: 'noopener' }, d?.source_label ?? 'Sumber resmi'));
  $('legend-note').replaceChildren(...kids);
}

function renderHeadline() {
  const idle = mode() === 'idle';
  $('back').hidden = !state.prov;
  $('where').textContent = state.prov ? shortName(regionName(state.prov)) : 'Seluruh Indonesia';
  const bt = idle ? `Upah minimum ${shortName(regionName(state.prov))}` : state.dataset === 'ump' ? 'Upah minimum provinsi' : state.dataset === 'umk' ? 'Upah minimum kabupaten/kota' : dsLabel();
  $('band-title').textContent = `${bt}, ${periodText()}`;
  $('band-desc').textContent = idle ? 'Pilih UMK kabupaten/kota untuk nilai tiap wilayah.' : summary.n ? `Bandingkan ${summary.n} ${noun()}. Arahkan kursor untuk melihat nilainya.` : 'Belum ada data untuk periode ini.';
  $('hl-label').textContent = idle ? `UMP ${shortName(regionName(state.prov))}, ${periodText()}` : `${dsLabel()}, ${periodText()}`;
  const fig = $('hl-fig'), sub = $('hl-sub');
  if (idle) {
    const u = sets.get(`ump|${state.year}`)?.get(state.prov);
    fig.textContent = u ? rupiah(u.value) : 'Belum ada data';
    sub.textContent = 'per bulan';
  } else if (!summary.n) {
    fig.textContent = 'Belum ada data';
    sub.textContent = '';
  } else {
    const nat = isStat() ? metas.get(dsKey())?.national : null;
    fig.textContent = nat != null ? statFmt(nat) : shortMoney(summary.median);
    sub.textContent = nat != null ? `Angka nasional, ${statSpec().unit}` : `Median ${summary.n} ${noun()}, ${unitText()}`;
  }
}

function renderKpis() {
  const box = $('kpis');
  box.replaceChildren();
  if (mode() === 'idle' || !summary.n) return;
  const k = (key, v, s, extra) => h('div', { class: 'kpi' }, h('p', { class: 'k' }, key), h('p', { class: 'v' }, v), h('p', { class: 's' }, s), ...(extra ? [extra] : []));
  box.append(
    k('Tertinggi', shortMoney(summary.max), shortName(summary.maxR.n)),
    k('Terendah', shortMoney(summary.min), shortName(summary.minR.n)),
    Object.assign(k('Perubahan', '...', 'median wilayah'), { id: 'kpi-change' }),
    k('Cakupan', `${summary.n} dari ${regions.length}`, noun())
  );
  box.children[2].dataset.pending = '1';
}

// The previous period and a short history for the sparkline, filled in after the map is on screen.
async function loadInsights(myRun) {
  if (mode() === 'idle' || !summary?.n) return;
  const list = periodsAsc(), i = list.indexOf(curPeriod());
  if (i < 0) return;
  const picks = list.slice(Math.max(0, i - 7), i + 1);
  const got = await Promise.all(picks.map((p) => fillSet(specFor(p))));
  if (myRun !== runId) return;
  const meds = got.map((m) => (m?.size ? median([...m.values()].map((r) => r.value)) : null));
  const el = $('kpi-change');
  if (!el) return;
  const prevMed = i > 0 ? meds[meds.length - 2] : null, now = meds.at(-1);
  const v = el.querySelector('.v'), s = el.querySelector('.s');
  if (prevMed != null && now != null) {
    const c = changeText(now, prevMed);
    v.textContent = c.short; v.className = `v ${c.cls}`;
    s.textContent = `median, dari ${periodId(picks.at(-2))}`; el.title = c.t;
  } else { v.textContent = 'Belum ada'; s.textContent = 'periode sebelumnya tanpa data'; }
  const pts = meds.map((m, j) => (m == null ? null : [j, m])).filter(Boolean);
  if (pts.length > 1) {
    const lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])), span = hi - lo || 1;
    const x = (j) => (j / Math.max(1, meds.length - 1)) * 100;
    el.append(sv('svg', { class: 'spark', viewBox: '0 0 100 24', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, sv('polyline', { points: pts.map(([j, m]) => `${x(j).toFixed(1)},${(22 - ((m - lo) / span) * 20).toFixed(1)}`).join(' ') })));
  }
}

function renderRank() {
  const list = $('rank-list');
  list.replaceChildren();
  const idle = mode() === 'idle';
  document.querySelector('#rank .ui-seg').hidden = idle || !summary.n;
  $('rank-title').textContent = idle ? `Kabupaten/kota di ${regionName(state.prov)}` : 'Peringkat wilayah';
  $('rank-top').setAttribute('aria-pressed', String(state.rank === 'top'));
  $('rank-low').setAttribute('aria-pressed', String(state.rank === 'low'));
  if (idle || !summary.n) {
    list.append(h('li', { class: 'empty' }, h('p', { class: 'rank-empty' }, idle ? 'Pilih "UMK kabupaten/kota" untuk nilai tiap wilayah.' : 'Belum ada data untuk periode ini.')));
    return;
  }
  const items = (state.rank === 'top' ? summary.desc.slice(0, 5) : summary.desc.slice(-5).reverse());
  const vs = items.map((x) => x.row.value), lo = Math.min(...vs), hi = Math.max(...vs);
  for (const x of items) {
    const li = h('li', {}, h('span', { class: 'no' }, String(ranks.get(x.r.c))), h('button', { type: 'button', 'data-c': x.r.c, title: x.r.n }, shortName(x.r.n)), h('span', { class: 'val' }, shortMoney(x.row.value)));
    const fill = h('i', { class: classer.cls(x.row.value) });
    fill.style.width = `${(14 + (hi > lo ? ((x.row.value - lo) / (hi - lo)) * 86 : 86)).toFixed(1)}%`;
    li.append(h('div', { class: 'bar-t' }, fill));
    list.append(li);
  }
}

async function render() {
  const myRun = ++runId;
  notice = '';
  hideTip();
  syncControls();
  setLoading(true); clearState(); setStatus('');
  const file = geoFile();
  const fresh = file !== renderedGeo;
  if (fresh) { $('skeleton').hidden = false; closeSheet(); }
  let g;
  try { g = await geo(file); } catch {
    if (myRun !== runId) return;
    setLoading(false); $('skeleton').hidden = true;
    showState('Peta tidak dapat dimuat.', 'Coba lagi', () => render());
    return;
  }
  if (myRun !== runId) return;
  if (file === 'provinsi') provList = g.regions;
  regions = g.regions;
  const svg = $('map');
  svg.setAttribute('aria-label', state.prov ? `Peta kabupaten dan kota di ${regionName(state.prov)}` : kabLevel() ? 'Peta kabupaten dan kota Indonesia' : 'Peta provinsi Indonesia');
  if (fresh) {
    const land = sv('g', { class: 'land' });
    regions.forEach((r, i) => {
      const p = sv('path', { d: r.d, class: 'idle', role: 'button', tabindex: i === 0 ? '0' : '-1' });
      p.dataset.i = i; p.dataset.c = r.c;
      land.append(p);
    });
    svg.replaceChildren(land, sv('path', { class: 'ol selected', id: 'ol-sel' }), sv('path', { class: 'ol selected b', id: 'ol-b' }), sv('path', { class: 'ol hover', id: 'ol-hover' }));
    bboxes = [...land.children].map((p) => p.getBBox());
    renderedGeo = file;
    setBase(g.viewBox);
    $('skeleton').hidden = true;
  }
  if (!isFood() || state.month) await fillSet(cur());
  if (myRun !== runId) return;
  setLoading(false);
  paint();
  syncHash();
  const have = summary.n;
  setStatus(notice || (mode() === 'idle' ? '' : have === 0 ? '' : `${have} dari ${regions.length} ${noun()} punya data.`));
  if (notice && !have) showState(notice, 'Coba lagi', () => render());
  else if (mode() !== 'idle' && have === 0 && (!isFood() || state.month)) showState(`Belum ada data ${dsName()} ${periodText()}.`, 'Pilih data lain', openPicker);
  if (state.sel && !state.cmp) { const r = regions.find((x) => x.c === state.sel); if (r) openSheet(r, { keep: true }); else closeSheet(); }
  loadInsights(myRun);
}

/* ---------- pan and zoom (viewBox, pointer events) ---------- */
// The viewBox always has the map area's aspect ratio, so the map fills it.
const mapEl = $('map');
const vp = { cx: 0, cy: 0, w: 1 };
let base = [0, 0, 1, 1];
const MAX_ZOOM = 24;
const aspect = () => { const r = mapEl.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r.width / r.height : 1.5; };
const fitW = () => Math.max(base[2], base[3] * aspect());
// The home view: the whole map on desktop; on a phone, zoomed so the archipelago fills the width (far west Sumatra is cropped).
const home = () => (PHONE.matches && !state.prov && base[2] / base[3] > 2 ? { cx: base[0] + base[2] * 0.5, cy: base[1] + base[3] / 2, w: fitW() * 0.92 } : { cx: base[0] + base[2] / 2, cy: base[1] + base[3] / 2, w: fitW() });
function applyVp() {
  const a = aspect(), fw = fitW();
  vp.w = Math.min(fw, Math.max(fw / MAX_ZOOM, vp.w));
  const hh = vp.w / a;
  vp.cx = Math.min(base[0] + base[2], Math.max(base[0], vp.cx));
  vp.cy = Math.min(base[1] + base[3], Math.max(base[1], vp.cy));
  mapEl.setAttribute('viewBox', `${(vp.cx - vp.w / 2).toFixed(1)} ${(vp.cy - hh / 2).toFixed(1)} ${vp.w.toFixed(1)} ${hh.toFixed(1)}`);
  $('zoom-in').disabled = vp.w <= fw / MAX_ZOOM + 0.01;
  $('zoom-out').disabled = vp.w >= fw - 0.01;
  const ht = home();
  $('zoom-reset').disabled = Math.abs(vp.w - ht.w) < 0.5 && Math.abs(vp.cx - ht.cx) < 0.5 && Math.abs(vp.cy - ht.cy) < 0.5;
}
// A new geometry: show all of it.
function setBase(vb) {
  const pad = Math.max(vb[2], vb[3]) * 0.03;
  base = [vb[0] - pad, vb[1] - pad, vb[2] + 2 * pad, vb[3] + 2 * pad];
  Object.assign(vp, home());
  applyVp();
}
function toUser(cx, cy) {
  const m = mapEl.getScreenCTM();
  return m ? new DOMPoint(cx, cy).matrixTransform(m.inverse()) : { x: vp.cx, y: vp.cy };
}
function zoomBy(k, cx, cy) {
  cancelAnimationFrame(flyRaf);
  const r = mapEl.getBoundingClientRect();
  const px = cx ?? r.left + r.width / 2, py = cy ?? r.top + r.height / 2;
  const before = toUser(px, py);
  vp.w /= k; applyVp();
  const after = toUser(px, py);
  vp.cx += before.x - after.x; vp.cy += before.y - after.y; applyVp();
}
let flyRaf = 0;
function flyTo(cx, cy, w) {
  cancelAnimationFrame(flyRaf);
  const a = { cx: vp.cx, cy: vp.cy, w: vp.w }, fw = fitW();
  const b = { cx, cy, w: Math.min(fw, Math.max(fw / MAX_ZOOM, w)) };
  if (REDUCED()) { Object.assign(vp, b); applyVp(); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 460), e = 1 - (1 - k) ** 3;
    vp.cx = a.cx + (b.cx - a.cx) * e; vp.cy = a.cy + (b.cy - a.cy) * e; vp.w = a.w * (b.w / a.w) ** e; applyVp();
    if (k < 1) flyRaf = requestAnimationFrame(step);
  };
  flyRaf = requestAnimationFrame(step);
}
function flyToBox(bb) { flyTo(bb.x + bb.width / 2, bb.y + bb.height / 2, Math.max(fitW() / 9, bb.width * 2.6, bb.height * aspect() * 2.6)); }
function resetView() { const t = home(); flyTo(t.cx, t.cy, t.w); }

let hintT = 0;
function gestureHint(kind) {
  const e = $('gesture-hint');
  e.replaceChildren(kind === 'touch' ? document.createTextNode('Pakai dua jari untuk menggeser dan memperbesar peta') : h('span', {}, 'Tahan ', h('kbd', {}, MAC ? 'Cmd' : 'Ctrl'), ' lalu gulir untuk memperbesar peta'));
  e.hidden = false;
  clearTimeout(hintT); hintT = setTimeout(() => { e.hidden = true; }, 1400);
}
const pointers = new Map();
let drag = null, pinch = null, moved = false, lastTouchY = 0;
mapEl.addEventListener('pointerdown', (e) => {
  cancelAnimationFrame(flyRaf);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { drag = { x: e.clientX, y: e.clientY, cx: vp.cx, cy: vp.cy }; moved = false; lastTouchY = e.clientY; }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    drag = null; moved = true; hideTip();
  }
});
mapEl.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (pinch.d > 0 && d > 0) zoomBy(d / pinch.d, mx, my);
    const sc = mapEl.getScreenCTM()?.a || 1;
    vp.cx -= (mx - pinch.mx) / sc; vp.cy -= (my - pinch.my) / sc; applyVp();
    pinch = { d, mx, my };
    return;
  }
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!moved && Math.hypot(dx, dy) < 6) return;
  if (!moved) { moved = true; hideTip(); if (e.pointerType !== 'touch' || !PHONE.matches) { try { mapEl.setPointerCapture(e.pointerId); } catch { /* ignore */ } } }
  // Cooperative gesture on a phone: one finger scrolls the page, two fingers move the map.
  if (e.pointerType === 'touch' && PHONE.matches) {
    $('stage').scrollTop -= e.clientY - lastTouchY; lastTouchY = e.clientY;
    if ($('gesture-hint').hidden) gestureHint('touch');
    return;
  }
  const sc = mapEl.getScreenCTM()?.a || 1;
  vp.cx = drag.cx - dx / sc; vp.cy = drag.cy - dy / sc; applyVp();
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 0) drag = null;
  if (pointers.size === 1) { const [p] = [...pointers.values()]; drag = { x: p.x, y: p.y, cx: vp.cx, cy: vp.cy }; }
  setTimeout(() => { if (!pointers.size) moved = false; }, 0);
};
mapEl.addEventListener('pointerup', endPointer);
mapEl.addEventListener('pointercancel', endPointer);
// Cooperative wheel: the map zooms only with Ctrl or Cmd (a trackpad pinch counts); a plain wheel leaves the page alone and says so.
mapEl.addEventListener('wheel', (e) => {
  if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY); } else gestureHint('wheel');
}, { passive: false });
$('zoom-in').addEventListener('click', () => zoomBy(1.6));
$('zoom-out').addEventListener('click', () => zoomBy(1 / 1.6));
$('zoom-reset').addEventListener('click', resetView);
new ResizeObserver(() => applyVp()).observe($('mapview'));

/* ---------- hover card, outlines and the detail panel ---------- */
const olHover = () => $('ol-hover'), olSel = () => $('ol-sel');
function setOutline(el, r) { if (!el) return; if (r) el.setAttribute('d', r.d); else el.removeAttribute('d'); }
function tipText(r) {
  const row = valueOf(r.c);
  const box = h('div', {}, h('span', { class: 'n' }, shortName(r.n)));
  if (mode() === 'idle') box.append(h('span', { class: 'm' }, state.prov ? '' : 'Klik untuk membuka kabupaten/kota'));
  else if (row) box.append(h('span', { class: 'v' }, money(row.value)), h('span', { class: 'm' }, `${dsName()}, ${periodText()}`), h('span', { class: 'm' }, `Peringkat ${ranks.get(r.c)} dari ${summary.n}`));
  else box.append(h('span', { class: 'm' }, 'Belum ada data'));
  return box;
}
function showTip(r, x, y) {
  const tip = $('tip'), st = $('mapview').getBoundingClientRect();
  tip.replaceChildren(tipText(r));
  tip.hidden = false;
  const w = tip.offsetWidth, hh = tip.offsetHeight;
  const below = y - st.top - hh - 20 < 4;
  tip.classList.toggle('below', below);
  const tx = Math.max(4, Math.min(x - st.left - 19, st.width - w - 4));
  const ty = below ? y - st.top + 20 : y - st.top - hh - 16;
  tip.style.transform = `translate(${tx}px, ${Math.max(4, ty)}px)`;
  setOutline(olHover(), r);
}
function hideTip() { $('tip').hidden = true; setOutline(olHover(), null); }
function setExpanded(on) {
  $('sheet').classList.toggle('expanded', on);
  $('sheet-more').setAttribute('aria-expanded', String(on));
  $('sheet-more').textContent = on ? 'Ringkas' : 'Rincian';
}
function closeSheet() {
  $('sheet').hidden = true; state.sel = null; shownVal = null; setExpanded(false);
  document.body.classList.remove('sheet-open');
  setOutline(olSel(), null);
}
function countUp(el, from, to) {
  const done = () => { el.textContent = valueText(to); shownVal = to; };
  if (REDUCED() || from == null || from === to) return done();
  const t0 = performance.now(), dur = 520;
  const step = (t) => {
    if (!el.isConnected || shownVal === null) return;
    const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3;
    const v = from + (to - from) * e;
    el.textContent = valueText(k < 1 ? (Number.isInteger(to) ? Math.round(v) : Number(v.toFixed(2))) : to);
    if (k < 1) requestAnimationFrame(step); else shownVal = to;
  };
  requestAnimationFrame(step);
}
function prevPeriod() { const list = periodsAsc(), i = list.indexOf(curPeriod()); return i > 0 ? list[i - 1] : null; }
const grp = (title, ...kids) => h('div', { class: 'grp' }, h('p', { class: 'lab2' }, title), ...kids);

function openSheet(r, opts = {}) {
  const wasOpen = !$('sheet').hidden && state.sel === r.c;
  const from = wasOpen && opts.keep ? shownVal : null;
  state.sel = r.c;
  setOutline(olSel(), r);
  const row = valueOf(r.c);
  const prov = state.prov || r.c.includes('.') ? regionName(r.c.slice(0, 2)) : '';
  $('sheet-eyebrow').textContent = [r.c.includes('.') ? prov : 'Provinsi', `${dsLabel()}, ${periodText()}`].filter(Boolean).join(' - ');
  $('sheet-title').textContent = r.n;
  const body = $('sheet-body');
  body.replaceChildren();
  if (mode() === 'idle') {
    if (!state.prov) body.append(h('p', {}, 'Buka peta kabupaten/kota untuk melihat nilainya.'));
  } else if (row) {
    const val = h('p', { class: 'val' }, valueText(row.value));
    const chg = h('p', { class: 'num' }, '...');
    body.append(grp('Nilai', val, h('p', { class: 'unit' }, unitText())));
    body.append(h('div', { class: 'grp two' }, h('div', {}, h('p', { class: 'lab2' }, 'Peringkat'), h('p', { class: 'num' }, `${ranks.get(r.c)} dari ${summary.n}`)), h('div', {}, h('p', { class: 'lab2' }, 'Dibanding periode lalu'), chg)));
    const more = h('div', { class: 'more' });
    more.append(grp(isFood() || isStat() ? 'Sumber' : 'Dasar hukum', h('p', { class: 'txt' }, row.source_instrument ?? '')));
    more.append(grp(isStat() ? 'Periode' : isFood() ? 'Hari data' : 'Berlaku sejak', h('p', { class: 'txt' }, whenText(row))));
    if (isStat()) more.append(grp('Catatan', h('p', { class: 'txt dim' }, caveats(state.stat))));
    if (row.note) more.append(grp('Catatan', h('p', { class: 'txt dim' }, row.note)));
    if (/^https:\/\//.test(row.source_url ?? '')) more.append(grp('Dokumen', h('a', { href: row.source_url, rel: 'noopener' }, datasets.get(DS_ID[state.dataset])?.source_label ?? 'Sumber resmi')));
    body.append(more);
    const cb = h('button', { type: 'button', class: 'ui-btn ui-btn-secondary go', id: 'sheet-compare' }, 'Bandingkan');
    cb.addEventListener('click', () => startCompare(r.c));
    body.append(cb);
    countUp(val, from, row.value);
    const pp = prevPeriod();
    if (pp == null) chg.textContent = 'Belum ada pembanding';
    else fillSet(specFor(pp)).then((m) => {
      if (!chg.isConnected) return;
      const before = m?.get(r.c)?.value;
      if (before == null) chg.textContent = `Belum ada data ${periodId(pp)}`;
      else { const c = changeText(row.value, before); chg.textContent = c.t; chg.className = `num ${c.cls}`; chg.title = `Dibanding ${periodId(pp)}`; }
    });
  } else {
    shownVal = null;
    body.append(h('p', {}, `Belum ada data ${dsName()} ${periodText()} untuk wilayah ini.`));
  }
  const provOf = kabLevel() && !state.prov ? r.c.slice(0, 2) : null;
  if (canDrill() || provOf) {
    const go = h('button', { type: 'button', class: 'ui-btn go' }, provOf ? 'Perbesar ke provinsinya' : 'Buka kabupaten/kota');
    go.addEventListener('click', () => drill(provOf ?? r.c));
    body.append(go);
  }
  $('sheet').hidden = false;
  document.body.classList.add('sheet-open');
  $('sheet-more').hidden = !body.querySelector('.more');
  if (!opts.keep && !PHONE.matches) $('sheet-close').focus({ preventScroll: true });
}

/* ---------- compare two regions ---------- */
const olB = () => $('ol-b');
const regionLabel = (c) => { const r = regions.find((x) => x.c === c); return r ? shortName(r.n) : c; };
const wageSet = () => (state.dataset === 'ump' || state.dataset === 'umk') && state.year === years[state.dataset][0];
let ppRun = 0;
async function startCompare(code) {
  stopPlay();
  const drilled = !!state.prov;
  state.cmp = { a: code, b: null };
  state.prov = null; state.sel = null;
  closeSheet();
  if (drilled) await render(); else { renderCmp(); syncHash(); }
  $('cmp-title').focus({ preventScroll: true });
}
function pickB(code) {
  if (!state.cmp || code === state.cmp.a || !regions.some((r) => r.c === code)) return;
  state.cmp.b = code;
  renderCmp(); syncHash();
  if (!PHONE.matches) $('cmp-title').focus({ preventScroll: true });
}
function endCompare() {
  const a = state.cmp?.a;
  state.cmp = null;
  renderCmp(); syncHash();
  const r = regions.find((x) => x.c === a);
  if (!r) return;
  openSheet(r, { keep: true });
  $('sheet-compare')?.focus({ preventScroll: true });
}
function renderCmp() {
  const box = $('cmp'), c = state.cmp;
  const ra = c && regions.find((r) => r.c === c.a);
  if (c && !ra && regions.length) state.cmp = null;
  const on = !!state.cmp && mode() === 'values';
  box.hidden = !on;
  document.body.classList.toggle('cmp-open', on);
  const b = on && state.cmp.b ? regions.find((r) => r.c === state.cmp.b) : null;
  if (on && !b) state.cmp.b = null;
  setOutline(olB(), b ?? null);
  if (!on) { if ($('sheet').hidden) setOutline(olSel(), null); return; }
  setOutline(olSel(), ra);
  const A = state.cmp.a, B = b?.c ?? null;
  const body = $('cmp-body');
  body.replaceChildren();
  $('cmp-eyebrow').textContent = `Bandingkan - ${dsLabel()}, ${periodText()}`;
  $('cmp-title').textContent = `${regionLabel(A)} dan ${B ? regionLabel(B) : 'wilayah lain'}`;
  if (!B) {
    $('cmp-result').textContent = `Pilih wilayah kedua: klik di peta atau cari di kolom pencarian. Esc untuk keluar.`;
    return;
  }
  const rows = [A, B].map((code) => ({ code, row: valueOf(code) }));
  const [ra1, rb1] = rows;
  $('cmp-result').textContent = ra1.row && rb1.row
    ? `Selisih ${regionLabel(A)} terhadap ${regionLabel(B)}: ${changeText(ra1.row.value, rb1.row.value).t}.`
    : `Belum ada data ${dsName()} ${periodText()} untuk ${rows.filter((x) => !x.row).map((x) => regionLabel(x.code)).join(' dan ')}.`;
  const tr = (label, cell) => h('tr', {}, h('th', { scope: 'row' }, label), ...rows.map((x) => h('td', {}, x.row ? cell(x) : '-')));
  const d = datasets.get(DS_ID[state.dataset]);
  const ppCells = [];
  const table = h('table', { class: 'cmp-t' }, h('caption', { class: 'vh' }, `Perbandingan ${regionLabel(A)} dan ${regionLabel(B)}, ${dsLabel()}, ${periodText()}`),
    h('thead', {}, h('tr', {}, h('td', {}), ...rows.map((x) => h('th', { scope: 'col' }, regionLabel(x.code))))),
    h('tbody', {},
      tr(`Nilai, ${unitText()}`, (x) => h('strong', {}, valueText(x.row.value))),
      tr('Peringkat', (x) => `${ranks.get(x.code)} dari ${summary.n}`),
      tr(isStat() ? 'Periode' : isFood() ? 'Hari data' : 'Berlaku sejak', (x) => whenText(x.row)),
      ...(wageSet() ? [tr('Beras dari upah ini', (x) => { const p = h('span', { class: 'pp' }, '...'); ppCells.push({ x, p }); return p; })] : []),
      tr('Sumber', (x) => (/^https:\/\//.test(x.row.source_url ?? '') ? h('a', { href: x.row.source_url, rel: 'noopener' }, d?.source_label ?? 'Sumber resmi') : '-'))));
  body.append(table);
  if (wageSet()) {
    body.append(h('details', { class: 'cmp-m' }, h('summary', {}, 'Cara menghitung beras'), h('p', {}, PP_METHOD), h('p', {}, PP_CAVEAT)), h('p', { class: 'cmp-cav' }, COMPARE_CAVEAT));
    fillPP(ppCells);
  }
}
// Kilograms of beras the wage buys: the wage over the province's PIHPS traditional-market price on its observation day.
async function fillPP(cells) {
  const my = ++ppRun;
  const spec = (market) => ({ dataset: 'pangan', commodity: 'beras', month: 'terbaru', market });
  const [trad, mod] = await Promise.all([fillSet(spec('tradisional')), fillSet(spec('modern'))]);
  const m = trad ?? mod;
  if (my !== ppRun) return;
  for (const { x, p } of cells) {
    const pr = pickRice(trad, mod, x.code.slice(0, 2));
    const kg = pr ? unitsFor(x.row.value, pr.value) : null;
    p.replaceChildren(...(kg == null
      ? [m ? 'Tidak ada data PIHPS untuk provinsinya' : 'Harga belum dapat dimuat']
      : [h('strong', {}, `${idr.format(kg)} kg`), h('span', { class: 'sm' }, `harga ${rupiah(pr.value)}/kg, pasar ${pr.market === 'modern' ? 'modern' : 'tradisional'}, ${dateId(pr.effective_date)}`)]));
  }
}
$('cmp-close').addEventListener('click', endCompare);

/* ---------- navigation ---------- */
function drill(code) { state.cmp = null; state.prov = code; syncView(); render(); }
function undrill() {
  const was = state.prov;
  state.prov = null;
  render().then(() => document.querySelector(`.map path[data-c="${was}"]`)?.focus({ preventScroll: true }));
}
function syncView() {
  const t = state.view === 'table';
  document.body.classList.toggle('view-table', t);
  $('view-map').setAttribute('aria-pressed', String(!t));
  $('view-table').setAttribute('aria-pressed', String(t));
  $('map').hidden = t;
  $('table-wrap').hidden = !t;
  if (t) renderTable();
  hideTip();
}
function syncControls() {
  $('f-commodity').hidden = !isFood();
  $('f-market').hidden = !isFood() || !foodMarkets.includes('modern');
  for (const b of $('f-market').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.m === state.market));
  $('ds-label').textContent = dsLabel();
  syncTimeline();
}
function syncHash() {
  try { history.replaceState(null, '', formatHash(state)); } catch { /* ignore */ }
}
function readHash() { Object.assign(state, { cmp: null }, parseHash(location.hash)); }

/* ---------- table ---------- */
function renderTable() {
  const wrap = $('table-wrap');
  const withVal = mode() === 'values';
  const list = regions.map((r) => ({ r, row: withVal ? valueOf(r.c) : undefined }));
  const dir = state.sortDir === 'asc' ? 1 : -1;
  list.sort((a, b) => {
    if (withVal && state.sortBy === 'nilai') {
      if (!a.row !== !b.row) return a.row ? -1 : 1;
      if (a.row && b.row) return (a.row.value - b.row.value) * dir || a.r.n.localeCompare(b.r.n, 'id');
    }
    return a.r.n.localeCompare(b.r.n, 'id') * (state.sortBy === 'nama' ? dir : 1);
  });
  const sortBtn = (key, text) => {
    const b = h('button', { type: 'button' }, text);
    b.addEventListener('click', () => { if (state.sortBy === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc'; else { state.sortBy = key; state.sortDir = key === 'nama' ? 'asc' : 'desc'; } renderTable(); wrap.querySelector('th[data-k="' + key + '"] button').focus(); });
    return b;
  };
  const th = (key, text, cls) => { const e = h('th', { scope: 'col', 'data-k': key, class: cls ?? '' }, sortBtn(key, text)); e.setAttribute('aria-sort', state.sortBy === key ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none'); return e; };
  const head = h('tr', {}, th('nama', 'Wilayah'));
  if (withVal) head.append(th('nilai', isStat() ? `${dsName()}, ${periodText()}` : isFood() ? `Rp/kg, ${MARKET[state.market]}, ${periodText()}` : `${state.dataset.toUpperCase()} ${state.year}`, 'num'), h('th', { scope: 'col' }, isStat() ? 'Periode' : isFood() ? 'Hari data' : 'Berlaku sejak'));
  const body = h('tbody');
  for (const { r, row } of list) {
    const name = canDrill() ? (() => { const b = h('button', { type: 'button' }, r.n); b.className = 'linklike'; b.addEventListener('click', () => drill(r.c)); return b; })() : r.n;
    const tr = h('tr', {}, h('th', { scope: 'row' }, name));
    if (withVal) tr.append(row ? h('td', { class: 'num' }, valueText(row.value)) : h('td', { class: 'num none' }, 'belum ada data'), h('td', { class: 'nowrap' }, row ? whenText(row) : ''));
    body.append(tr);
  }
  const caption = h('caption', { class: 'muted' }, withVal ? (isStat() ? `${dsName()}, ${periodText()}, satuan: ${statSpec().unit}. Sumber: BPS. Catatan: ${caveats(state.stat)}` : isFood() ? `${dsName()} per kg, ${MARKET[state.market]}, ${foodWhen()}, dalam rupiah. Sumber: PIHPS Nasional, Bank Indonesia.` : `${state.dataset.toUpperCase()} ${state.year}, per bulan, dalam rupiah.`) : `UMP ${regionName(state.prov)} ${state.year}: pilih UMK untuk nilai per wilayah.`);
  wrap.replaceChildren(h('table', {}, caption, h('thead', {}, head), body));
}

/* ---------- map events ---------- */
const regionOf = (t) => { const p = t.closest?.('path[data-i]'); return p ? regions[Number(p.dataset.i)] : null; };
mapEl.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || pointers.size) return; const r = regionOf(e.target); if (r) showTip(r, e.clientX, e.clientY); else hideTip(); });
mapEl.addEventListener('pointerleave', hideTip);
mapEl.addEventListener('click', (e) => {
  if (moved) return;
  const r = regionOf(e.target);
  if (!r) return state.cmp ? undefined : closeSheet();
  if (state.cmp) return pickB(r.c);
  if (canDrill() && FINE_POINTER) return drill(r.c);
  openSheet(r);
});
mapEl.addEventListener('focusin', (e) => {
  const r = regionOf(e.target); if (!r) return;
  mapEl.querySelectorAll('path[data-i]').forEach((p) => p.setAttribute('tabindex', p === e.target ? '0' : '-1'));
  if (e.target.matches(':focus-visible')) { const b = e.target.getBoundingClientRect(); showTip(r, b.left + b.width / 2, b.top + b.height / 2); }
});
mapEl.addEventListener('focusout', hideTip);
mapEl.addEventListener('keydown', (e) => {
  if (e.key === '+' || e.key === '=') { zoomBy(1.6); return; }
  if (e.key === '-') { zoomBy(1 / 1.6); return; }
  if (e.key === '0') { resetView(); return; }
  const cur = e.target.closest?.('path[data-i]'); if (!cur) return;
  const r = regions[Number(cur.dataset.i)];
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (state.cmp) pickB(r.c); else if (e.key === 'Enter' && canDrill()) drill(r.c); else openSheet(r);
    return;
  }
  if (e.key === 'Escape') { hideTip(); closeSheet(); return; }
  const dirs = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
  if (!dirs) return;
  e.preventDefault();
  let best = null, bs = Infinity;
  for (const o of regions) {
    if (o === r) continue;
    const dx = o.x - r.x, dy = o.y - r.y, along = dx * dirs[0] + dy * dirs[1], perp = Math.abs(dx * dirs[1] - dy * dirs[0]);
    if (along <= 0) continue;
    const s = along + 2 * perp;
    if (s < bs) { bs = s; best = o; }
  }
  if (best) mapEl.querySelector(`path[data-c="${best.c}"]`).focus();
});

$('sheet-close').addEventListener('click', () => { const c = state.sel; closeSheet(); if (c) mapEl.querySelector(`path[data-c="${c}"]`)?.focus({ preventScroll: true }); });
$('sheet-more').addEventListener('click', () => setExpanded(!$('sheet').classList.contains('expanded')));
$('back').addEventListener('click', undrill);
$('view-map').addEventListener('click', () => { state.view = 'map'; syncView(); syncHash(); });
$('view-table').addEventListener('click', () => { state.view = 'table'; syncView(); syncHash(); });
$('rank-top').addEventListener('click', () => { state.rank = 'top'; renderRank(); });
$('rank-low').addEventListener('click', () => { state.rank = 'low'; renderRank(); });
$('rank-list').addEventListener('click', (e) => { const b = e.target.closest('button[data-c]'); if (b) goRegion(b.dataset.c); });

/* ---------- period: slider, play, menu ---------- */
let playT = 0;
function stopPlay() { clearInterval(playT); playT = 0; $('play').setAttribute('aria-pressed', 'false'); $('play').setAttribute('aria-label', 'Putar periode'); $('play').replaceChildren(icon('play')); }
function syncTimeline() {
  const list = periodsAsc(), i = Math.max(0, list.indexOf(curPeriod()));
  const sl = $('slider');
  sl.max = String(Math.max(0, list.length - 1)); sl.value = String(i);
  sl.setAttribute('aria-valuetext', periodId(list[i] ?? ''));
  $('t-first').textContent = periodId(list[0] ?? ''); $('t-last').textContent = periodId(list.at(-1) ?? '');
  $('timeline').classList.toggle('single', list.length < 2);
  const sel = $('period');
  sel.replaceChildren(...[...list].reverse().map((p) => h('option', { value: p }, periodId(p))));
  sel.value = curPeriod() ?? '';
}
function ensurePeriod() { const list = periodsAsc(); if (list.length && !list.includes(curPeriod())) setPeriodState(list.at(-1)); }
$('slider').addEventListener('input', (e) => { const list = periodsAsc(); const p = list[Number(e.target.value)]; if (p != null) { setPeriodState(p); $('period').value = p; $('slider').setAttribute('aria-valuetext', periodId(p)); render(); } });
$('period').addEventListener('change', (e) => { stopPlay(); setPeriodState(e.target.value); render(); });
$('play').addEventListener('click', () => {
  if (playT) return stopPlay();
  const list = periodsAsc();
  if (list.length < 2) return;
  if (list.indexOf(curPeriod()) >= list.length - 1) { setPeriodState(list[0]); render(); }
  $('play').setAttribute('aria-pressed', 'true'); $('play').setAttribute('aria-label', 'Hentikan'); $('play').replaceChildren(icon('pause'));
  playT = setInterval(() => {
    const l = periodsAsc(), i = l.indexOf(curPeriod());
    if (i >= l.length - 1) return stopPlay();
    setPeriodState(l[i + 1]); render();
  }, 1100);
});
$('slider').addEventListener('pointerdown', stopPlay);

function fillFood() {
  const cs = $('commodity');
  if (!allComm().some((c) => c.code === state.commodity)) state.commodity = commodities[0]?.code ?? 'beras';
  if (state.market === 'modern' && !(foodMarkets.includes('modern') && (comm()?.markets ?? foodMarkets).includes('modern'))) state.market = 'tradisional';
  cs.replaceChildren(...commodities.map((g) => h('optgroup', { label: g.name_id }, h('option', { value: g.code }, `${g.name_id} (kelompok)`), ...(g.items ?? []).map((i) => h('option', { value: i.code }, i.name_id)))));
  cs.value = state.commodity;
  // Items and modern markets have only the newest day; the groups in traditional markets also have the months.
  const ms = state.market === 'modern' || comm()?.group ? [] : monthsOf(comm());
  if (state.month !== 'terbaru' && !ms.includes(state.month)) state.month = 'terbaru';
}
for (const b of $('f-market').querySelectorAll('button')) b.addEventListener('click', () => { if (state.market === b.dataset.m) return; state.market = b.dataset.m; stopPlay(); fillFood(); render(); });
$('commodity').addEventListener('change', (e) => { state.commodity = e.target.value; stopPlay(); fillFood(); render(); });

/* ---------- dataset picker (command-menu style) ---------- */
function dsItems() {
  const items = [
    { v: 'ump', g: 'Upah dan harga', t: 'UMP provinsi', d: 'Upah minimum provinsi, rupiah per bulan' },
    { v: 'umk', g: 'Upah dan harga', t: 'UMK kabupaten/kota', d: 'Upah minimum kabupaten/kota, rupiah per bulan' },
    { v: 'pangan', g: 'Upah dan harga', t: 'Harga pangan', d: 'Harga pasar tradisional per provinsi, rupiah per kg' }
  ];
  for (const s of [...statList].sort((a, b) => STATS[a.id].label.localeCompare(STATS[b.id].label, 'id'))) items.push({ v: `stat:${s.id}`, g: 'Statistik BPS', t: STATS[s.id].label, d: `${STATS[s.id].unit}, ${s.level === 'kabupaten' ? 'kabupaten/kota' : 'provinsi'}` });
  return items;
}
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
let dsShown = [], dsActive = 0;
function renderDs() {
  const q = fold($('ds-q').value.trim());
  const list = $('ds-list');
  list.replaceChildren();
  dsShown = dsItems().filter((it) => !q || fold(`${it.t} ${it.d} ${it.g}`).includes(q));
  let g = '';
  dsShown.forEach((it, i) => {
    if (it.g !== g) { g = it.g; list.append(h('li', { role: 'presentation' }, g)); }
    const li = h('li', { role: 'option', id: `ds-o${i}`, 'aria-selected': String(it.v === dsValue()), 'data-i': String(i) }, h('span', {}, it.t), h('small', {}, it.d));
    list.append(li);
  });
  $('ds-empty').hidden = dsShown.length > 0;
  dsActive = Math.max(0, dsShown.findIndex((it) => it.v === dsValue()));
  if (q) dsActive = 0;
  markDs();
}
function markDs() {
  for (const li of $('ds-list').querySelectorAll('[role="option"]')) li.classList.toggle('on', Number(li.dataset.i) === dsActive);
  const on = $(`ds-o${dsActive}`);
  $('ds-q').setAttribute('aria-activedescendant', on ? on.id : '');
  on?.scrollIntoView({ block: 'nearest' });
}
function openPicker() {
  closeSearch(); closeMenu();
  $('ds-pop').hidden = false; $('ds-btn').setAttribute('aria-expanded', 'true');
  $('ds-q').value = ''; renderDs(); $('ds-q').focus();
}
function closePicker(refocus) { if ($('ds-pop').hidden) return; $('ds-pop').hidden = true; $('ds-btn').setAttribute('aria-expanded', 'false'); if (refocus) $('ds-btn').focus(); }
async function chooseDataset(v) {
  closePicker(true); stopPlay();
  state.dataset = v.startsWith('stat:') ? 'stat' : v;
  state.stat = v.startsWith('stat:') ? v.slice(5) : state.stat;
  state.prov = null;
  state.sel = null;
  state.cmp = null;
  if (isFood()) fillFood(); else if (!isStat()) await loadYears(state.dataset === 'umk' ? 'umk' : 'ump');
  ensurePeriod();
  syncView(); render();
}
$('ds-btn').addEventListener('click', () => ($('ds-pop').hidden ? openPicker() : closePicker(true)));
$('ds-q').addEventListener('input', renderDs);
$('ds-q').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); dsActive = Math.min(dsShown.length - 1, dsActive + 1); markDs(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); dsActive = Math.max(0, dsActive - 1); markDs(); }
  else if (e.key === 'Enter') { e.preventDefault(); if (dsShown[dsActive]) chooseDataset(dsShown[dsActive].v); }
  else if (e.key === 'Escape') { e.preventDefault(); closePicker(true); }
  else if (e.key === 'Tab') closePicker(false);
});
$('ds-list').addEventListener('click', (e) => { const li = e.target.closest('[role="option"]'); if (li) chooseDataset(dsShown[Number(li.dataset.i)].v); });
$('ds-list').addEventListener('mousemove', (e) => { const li = e.target.closest('[role="option"]'); if (li && Number(li.dataset.i) !== dsActive) { dsActive = Number(li.dataset.i); markDs(); } });

/* ---------- region search ---------- */
let kabIdx = null, qShown = [], qActive = 0;
const canSearchKab = () => state.dataset === 'ump' || kabLevel();
async function ensureKab() { if (!kabIdx && canSearchKab()) kabIdx = (await geo('kab-all').catch(() => ({ regions: [] }))).regions; }
function renderSearch() {
  const q = fold($('q').value.trim());
  const ul = $('q-list');
  ul.replaceChildren();
  if (q.length < 2) { closeSearch(); return; }
  const pool = [...provList.map((r) => ({ c: r.c, n: r.n, sub: 'Provinsi' })), ...(canSearchKab() ? (kabIdx ?? []).map((r) => ({ c: r.c, n: r.n, sub: regionName(r.c.slice(0, 2)) })) : [])];
  qShown = pool.filter((r) => fold(r.n).includes(q) && (!state.cmp || r.c.includes('.') === kabLevel())).sort((a, b) => (fold(a.n).startsWith(q) ? 0 : 1) - (fold(b.n).startsWith(q) ? 0 : 1) || a.n.localeCompare(b.n, 'id')).slice(0, 8);
  qActive = 0;
  if (!qShown.length) ul.append(h('li', { role: 'presentation' }, 'Tidak ada wilayah yang cocok'));
  qShown.forEach((r, i) => ul.append(h('li', { role: 'option', id: `q-o${i}`, 'data-i': String(i) }, h('span', {}, r.n), h('small', {}, r.sub))));
  ul.hidden = false; $('q').setAttribute('aria-expanded', 'true');
  markSearch();
}
function markSearch() {
  for (const li of $('q-list').querySelectorAll('[role="option"]')) li.classList.toggle('on', Number(li.dataset.i) === qActive);
  $('q').setAttribute('aria-activedescendant', qShown.length ? `q-o${qActive}` : '');
}
function closeSearch() { $('q-list').hidden = true; $('q').setAttribute('aria-expanded', 'false'); }
$('q').addEventListener('focus', () => { ensureKab().then(() => { if (document.activeElement === $('q')) renderSearch(); }); });
$('q').addEventListener('input', () => { ensureKab().then(renderSearch); renderSearch(); });
$('q').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); qActive = Math.min(qShown.length - 1, qActive + 1); markSearch(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); qActive = Math.max(0, qActive - 1); markSearch(); }
  else if (e.key === 'Enter') { e.preventDefault(); if (qShown[qActive]) goRegion(qShown[qActive].c); }
  else if (e.key === 'Escape') { if ($('q-list').hidden) $('q').blur(); else { e.preventDefault(); closeSearch(); } }
});
$('q-list').addEventListener('mousedown', (e) => { e.preventDefault(); const li = e.target.closest('[role="option"]'); if (li) goRegion(qShown[Number(li.dataset.i)].c); });
function selectRegion(c) {
  const i = regions.findIndex((r) => r.c === c);
  if (i < 0) return;
  flyToBox(bboxes[i]);
  openSheet(regions[i], { fly: true });
  if (PHONE.matches) $('mapview').scrollIntoView({ block: 'nearest', behavior: REDUCED() ? 'auto' : 'smooth' });
}
async function goRegion(c) {
  closeSearch(); $('q').value = '';
  if (state.cmp) return pickB(c);
  if (state.view === 'table') { state.view = 'map'; syncView(); }
  const prov = c.slice(0, 2);
  if (regions.some((r) => r.c === c)) return selectRegion(c);
  if (c.length === 2) {
    if (kabLevel() && !state.prov) {
      const bbs = bboxes.filter((_, i) => regions[i].c.startsWith(`${prov}.`));
      if (bbs.length) { const x0 = Math.min(...bbs.map((b) => b.x)), y0 = Math.min(...bbs.map((b) => b.y)), x1 = Math.max(...bbs.map((b) => b.x + b.width)), y1 = Math.max(...bbs.map((b) => b.y + b.height)); flyToBox({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }); }
      return;
    }
    state.prov = kabLevel() ? prov : null;
  } else if (canSearchKab()) state.prov = prov;
  else return;
  state.sel = null;
  syncView(); await render();
  selectRegion(c);
}

/* ---------- chrome: fullscreen, download, copy link ---------- */
function closeMenu() { $('dl-menu').hidden = true; $('dl').setAttribute('aria-expanded', 'false'); }
$('fullscreen').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else $('stage').requestFullscreen?.().catch(() => toast('Layar penuh tidak tersedia')); });
$('dl').addEventListener('click', () => { const open = $('dl-menu').hidden; $('dl-menu').hidden = !open; $('dl').setAttribute('aria-expanded', String(open)); if (open) $('dl-png').focus(); });
$('dl-menu').addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); $('dl').focus(); } });
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.href); toast('Tautan disalin'); } catch {
    const t = h('textarea'); t.value = location.href; document.body.append(t); t.select();
    try { document.execCommand('copy'); toast('Tautan disalin'); } catch { toast('Salin tautan dari bilah alamat'); }
    t.remove();
  }
});
function exportSvg() {
  const vb = mapEl.viewBox.baseVal, W = 1200, Hm = Math.round((W * vb.height) / vb.width), top = 70, bot = 78, H = Hm + top + bot;
  const cs = (el, p) => getComputedStyle(el).getPropertyValue(p);
  const bg = getComputedStyle($('mapview')).backgroundColor === 'rgba(0, 0, 0, 0)' ? cs($('mapwrap'), 'background-color') : getComputedStyle($('mapview')).backgroundColor;
  const ink = cs(document.body, 'color'), soft = cs($('legend-note'), 'color');
  const font = { 'font-family': 'Red Hat Text, Arial, sans-serif' };
  const out = sv('svg', { xmlns: NS, width: W, height: H, viewBox: `0 0 ${W} ${H}` });
  out.append(sv('rect', { width: W, height: H, fill: bg }));
  const t1 = sv('text', { x: 28, y: 36, 'font-size': 24, 'font-weight': 600, fill: ink, ...font }); t1.textContent = `${mode() === 'idle' ? `UMP ${regionName(state.prov)}` : dsLabel()}, ${periodText()}`;
  const t2 = sv('text', { x: 28, y: 58, 'font-size': 14, fill: soft, ...font }); t2.textContent = state.prov ? regionName(state.prov) : 'Seluruh Indonesia';
  const inner = sv('svg', { x: 0, y: top, width: W, height: Hm, viewBox: `${vb.x} ${vb.y} ${vb.width} ${vb.height}` });
  for (const p of mapEl.querySelectorAll('path[data-i]')) inner.append(sv('path', { d: p.getAttribute('d'), fill: cs(p, 'fill'), stroke: cs(p, 'stroke'), 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', 'fill-rule': 'evenodd' }));
  out.append(t1, t2, inner);
  let x = 28;
  if (mode() !== 'idle') {
    out.append(sv('rect', { x, y: H - 58, width: 22, height: 12, rx: 3, fill: cs(document.body, '--nd') }));
    const nd = sv('text', { x: x + 30, y: H - 48, 'font-size': 12, fill: soft, ...font }); nd.textContent = 'Belum ada data'; out.append(nd);
    x += 160;
    const w = 90;
    $('legend').querySelectorAll('li').forEach((li, i, all) => {
      out.append(sv('rect', { x: x + i * (w + 4), y: H - 58, width: w, height: 10, rx: 3, fill: getComputedStyle(li.querySelector('i')).backgroundColor }));
      const lb = sv('text', { x: x + i * (w + 4), y: H - 38, 'font-size': 12, fill: soft, ...font }); lb.textContent = li.querySelector('.lb').textContent; out.append(lb);
      const en = li.querySelector('.lb.end');
      if (en) { const e2 = sv('text', { x: x + i * (w + 4) + w, y: H - 38, 'font-size': 12, 'text-anchor': 'end', fill: soft, ...font }); e2.textContent = en.textContent; out.append(e2); }
      void all;
    });
  }
  const ft = sv('text', { x: 28, y: H - 12, 'font-size': 12, fill: soft, ...font }); ft.textContent = `Refnusa, ${location.host}. ${isStat() ? 'Sumber: BPS.' : isFood() ? 'Sumber: PIHPS Nasional, Bank Indonesia.' : 'Sumber: keputusan gubernur dan tabel BPS.'}`;
  out.append(ft);
  return { xml: new XMLSerializer().serializeToString(out), W, H };
}
function saveBlob(blob, name) { const a = h('a', { download: name }); a.href = URL.createObjectURL(blob); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const fileBase = () => `refnusa-${isStat() ? state.stat : state.dataset}-${curPeriod()}`;
$('dl-svg').addEventListener('click', () => { closeMenu(); saveBlob(new Blob([exportSvg().xml], { type: 'image/svg+xml' }), `${fileBase()}.svg`); });
$('dl-png').addEventListener('click', () => {
  closeMenu();
  const { xml, W, H } = exportSvg();
  const img = new Image();
  img.onload = () => {
    const c = h('canvas'); c.width = W * 2; c.height = H * 2;
    c.getContext('2d').drawImage(img, 0, 0, W * 2, H * 2);
    c.toBlob((b) => (b ? saveBlob(b, `${fileBase()}.png`) : toast('Gambar tidak dapat dibuat')), 'image/png');
  };
  img.onerror = () => toast('Gambar tidak dapat dibuat');
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
});

/* ---------- global keys and clicks ---------- */
document.addEventListener('keydown', (e) => {
  const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
  if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openPicker(); return; }
  if (e.key === 'Escape') {
    if (!$('dl-menu').hidden) closeMenu();
    else if (!$('sheet').hidden && !typing) $('sheet-close').click();
    else if (state.cmp && !typing) endCompare();
  }
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.pick')) closePicker(false);
  if (!e.target.closest('.search')) closeSearch();
  if (!e.target.closest('.dlwrap')) closeMenu();
});
document.addEventListener('fullscreenchange', () => { $('fullscreen').setAttribute('aria-label', document.fullscreenElement ? 'Keluar dari layar penuh' : 'Layar penuh'); applyVp(); });

/* ---------- in-page hash links and back/forward ---------- */
window.addEventListener('hashchange', async () => {
  const snap = () => JSON.stringify([state.dataset, state.stat, state.year, state.period, state.month, state.commodity, state.market, state.prov, state.view, state.cmp]);
  const before = snap();
  state.prov = null; state.view = 'map'; state.sel = null;
  readHash();
  if (before === snap()) return;
  stopPlay();
  if (isStat() && !statMeta()) { state.dataset = 'ump'; state.prov = null; }
  if (isFood()) fillFood(); else if (!isStat()) await loadYears(state.dataset === 'umk' ? 'umk' : 'ump');
  ensurePeriod(); syncView(); render();
});

/* ---------- start ---------- */
(async () => {
  readHash();
  $('legend-box').open = !PHONE.matches;
  setLoading(true); $('skeleton').hidden = false;
  await Promise.all([loadYears('ump'), loadYears('umk'), loadCommodities(), loadStats(), loadDatasets()]);
  if (isStat() && !statMeta()) { state.dataset = 'ump'; state.prov = null; }
  if (isStat() && !state.stat) { state.dataset = 'ump'; }
  fillFood();
  ensurePeriod();
  if (state.prov) await geo('provinsi').then((g) => { provList = g.regions; }).catch(() => {});
  syncView();
  await render();
  if (!provList.length) provList = (await geo('provinsi').catch(() => ({ regions: [] }))).regions;
  $('where').textContent = state.prov ? regionName(state.prov) : 'Seluruh Indonesia';
})();

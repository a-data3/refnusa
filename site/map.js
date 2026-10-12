// Map page. No library, no inline script (CSP script-src 'self'). Geometry comes from /map/*.json
// (built by scripts/build-map.mjs); values come from the same-origin REST API.
const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const idr = new Intl.NumberFormat('id-ID');
const rupiah = (v) => `Rp${idr.format(v)}`;
const juta = (v) => `Rp${(v / 1e6).toFixed(2).replace('.', ',')} jt`;
const dateId = (d) => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthId = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const FINE_POINTER = window.matchMedia('(hover: hover)').matches;
const PHONE = window.matchMedia('(max-width: 719px)');

const state = { dataset: 'ump', stat: null, period: null, year: 2026, prov: null, view: 'map', sel: null, sortBy: 'nilai', sortDir: 'desc', commodity: 'beras', month: null };
const geoCache = new Map();
const valCache = new Map();   // "ump|2026|31", "umk|2026|31.71" or "pangan|beras|2026-10|31" -> row; "_all" marks a loaded set
let years = { ump: [2026], umk: [2026] };
let commodities = [];         // from /v1/food-prices/commodities
let statList = [];            // from /v1/stats/indicators
let national = null;          // national figure of the stats period on screen
let regions = [];             // regions on screen: {c, n, d, x, y}
let valueOf = () => undefined; // code -> row | undefined
let runId = 0;
let notice = '';

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else e.setAttribute(k, v); }
  for (const k of kids) e.append(k);
  return e;
}

/* ---------- dataset helpers ---------- */
const isFood = () => state.dataset === 'pangan';
const isStat = () => state.dataset === 'stat';
const statMeta = () => statList.find((s) => s.id === state.stat);
const statSpec = () => STATS[state.stat] ?? { label: state.stat, kind: 'num2', unit: '' };
const kabStat = () => isStat() && statMeta()?.level === 'kabupaten';
const kabLevel = () => state.dataset === 'umk' || kabStat();   // drawn on kabupaten/kota geometry
const warm = () => isStat() && !!statSpec().bad;               // higher is worse: its own warm scale
const comm = () => commodities.find((c) => c.code === state.commodity);
const dsName = () => (isStat() ? statSpec().label : isFood() ? `Harga ${comm()?.name_id?.toLowerCase() ?? state.commodity}` : state.dataset.toUpperCase());
const dsKey = () => (isStat() ? `stat|${state.stat}|${state.period}` : isFood() ? `pangan|${state.commodity}|${state.month}` : `${state.dataset}|${state.year}`);
const unitText = () => (isStat() ? statSpec().unit : isFood() ? 'per kg' : 'per bulan');
const money = (v) => (isStat() ? statFmt(v) : isFood() ? `${rupiah(v)}/kg` : rupiah(v));
const shortMoney = (v) => (isStat() ? statFmt(v) : isFood() ? rupiah(v) : juta(v));
const periodId = (p) => (/^\d{4}-\d{2}$/.test(p ?? '') ? monthId(p) : String(p ?? ''));
const periodText = () => (isStat() ? periodId(state.period) : isFood() ? monthId(state.month ?? '2026-01') : String(state.year));
const whenText = (row) => row.when ?? dateId(row.effective_date);
const valueText = (v) => (isStat() ? statFmt(v) : rupiah(v));
// Provinces are the national geometry for UMP, food prices and province indicators; UMK and kabupaten/kota indicators are national at kabupaten/kota level.
const geoFile = () => {
  if (kabLevel()) return state.prov ? `kab-${state.prov}` : 'kab-all';
  if (state.dataset === 'ump') return state.prov ? `kab-${state.prov}` : 'provinsi';
  return 'provinsi';
};
const canDrill = () => state.dataset === 'ump' && !state.prov;
function mode() { return state.dataset === 'ump' && state.prov ? 'idle' : 'values'; }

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
  grdp_per_capita_constant: { label: 'PDRB per kapita, harga konstan 2010', unit: 'ribu rupiah per orang per tahun', kind: 'ribu' }
};
const statFmt = (v) => {
  const k = statSpec().kind;
  return k === 'pct' ? `${nf(2).format(v)}%` : k === 'idr' ? rupiah(v) : k === 'ribu' ? nf(0).format(v) : nf(2).format(v);
};
const PAPUA = 'Papua Selatan (93), Papua Tengah (94), Papua Pegunungan (95) dan Papua Barat Daya (96) tidak punya nilai sebelum provinsinya terbentuk. Setelah pemekaran, angka Papua (91) dan Papua Barat (92) hanya mencakup wilayah yang lebih kecil, sehingga deret keduanya tidak sebanding antara 2021, 2022 dan 2023. Kalimantan Utara (65) mulai dari data 2013.';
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
  grdp_per_capita_constant: 'Seri 2010, 2010 sampai 2025.'
};
const PAPUA_OK = new Set(Object.keys(STATS).filter((k) => !['hdi_regency', 'population_census'].includes(k)));
const caveats = (id) => [CAVEAT[id], PAPUA_OK.has(id) ? PAPUA : ''].filter(Boolean).join(' ');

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
  if (!geoCache.has(file)) geoCache.set(file, fetch(`/map/${file}.json`).then((r) => { if (!r.ok) throw new Error(file); return r.json(); }));
  return geoCache.get(file);
}
// The set of years comes from the API, never from a constant: a deliberately out-of-range probe
// answers 404 with "loaded years: ..." today, and a `years` array if the route adds one.
async function loadYears(ds) {
  const { body } = await getJSON(`/v1/wages/${ds}?year=2099`);
  let list = Array.isArray(body?.years) ? body.years.map(Number) : null;
  const m = /loaded years:\s*([\d,\s]+)/.exec(body?.message ?? '');
  if (!list && m) list = m[1].split(',').map((x) => Number(x.trim())).filter(Boolean);
  years[ds] = list?.length ? list.sort((a, b) => b - a) : [2026];
}
async function loadCommodities() {
  const { body } = await getJSON('/v1/food-prices/commodities');
  commodities = body?.commodities ?? [];
}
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
async function fillValues() {
  const key = (c) => `${dsKey()}|${c}`;
  if (valCache.has(key('_all'))) return;
  let url, shape;
  if (isStat()) {
    url = `/v1/stats/values?indicator=${state.stat}&period=${state.period}`;
    shape = (b) => b.values.map((v) => ({ code: v.region_code, row: { value: v.value, source_instrument: b.indicator.source_instrument, source_url: b.indicator.source_url, when: periodId(b.period) } }));
  } else if (isFood()) {
    url = `/v1/food-prices/latest?commodity=${state.commodity}&month=${state.month}`;
    shape = (b) => b.prices.map((p) => ({ code: p.province_code, row: { value: p.price_idr_per_kg, source_instrument: b.source_instrument, effective_date: p.observed_on, source_url: b.source_url, note: b.price_type } }));
  } else if (state.dataset === 'umk') {
    url = `/v1/wages/umk?year=${state.year}`;
    shape = (b) => b.umk.map((r) => ({ code: r.regency_code, row: { ...r, value: r.amount_idr } }));
  } else {
    url = `/v1/wages/ump?year=${state.year}`;
    shape = (b) => b.ump.map((r) => ({ code: r.province_code, row: { ...r, value: r.amount_idr } }));
  }
  const { status, body } = await getJSON(url);
  if (status === 200 && body) for (const { code: c, row } of shape(body)) valCache.set(key(c), row);
  if (status === 200 && isStat()) valCache.set(key('_national'), body.national);
  if (!(status === 200 && body)) failNotice(status);
  if (status === 200 || status === 404) valCache.set(key('_all'), true);
}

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
    return inClass.length ? { cls: `${P}${i}`, text: inClass[0] === inClass.at(-1) ? shortMoney(inClass[0]) : `${shortMoney(inClass[0])} sampai ${shortMoney(inClass.at(-1))}` } : null;
  }).filter(Boolean);
  return { cls, legend };
}

/* ---------- state -> screen ---------- */
function setStatus(t) { $('status').textContent = t; }

function label(r) {
  const row = valueOf(r.c);
  const more = canDrill() ? '. Tekan Enter untuk membuka peta kabupaten/kota' : '';
  if (mode() === 'idle') return state.prov ? r.n : `${r.n}${more}`;
  if (row) return `${r.n}: ${dsName()} ${money(row.value)}${more}`;
  return `${r.n}: belum ada data${more}`;
}

let classer = classify([]);
function paint() {
  const svg = $('map');
  valueOf = (c) => (mode() === 'idle' ? undefined : valCache.get(`${dsKey()}|${c}`));
  classer = classify(regions.map((r) => valueOf(r.c)).filter(Boolean));
  for (const p of svg.querySelectorAll('path')) {
    const r = regions[Number(p.dataset.i)];
    const row = valueOf(r.c);
    p.setAttribute('class', `${mode() === 'idle' ? 'idle' : row ? classer.cls(row.value) : 'nd'}${state.sel === r.c ? ' sel' : ''}`);
    p.setAttribute('aria-label', label(r));
  }
  renderLegend();
  if (state.view === 'table') renderTable();
}

function renderLegend() {
  const ul = $('legend');
  ul.replaceChildren();
  const note = $('legend-note');
  if (mode() === 'idle') {
    const u = valCache.get(`ump|${state.year}|${state.prov}`);
    note.textContent = `UMP ${regionName(state.prov)} ${state.year}: ${u ? rupiah(u.value) : 'belum ada data'}. Pilih "UMK kabupaten/kota" untuk nilai tiap wilayah.`;
    return;
  }
  for (const l of classer.legend) ul.append(h('li', {}, h('i', { class: l.cls }), l.text));
  ul.append(h('li', {}, h('i', { class: 'nd' }), 'belum ada data'));
  if (isStat()) {
    const nat = valCache.get(`${dsKey()}|_national`);
    const dir = warm() ? 'Warna lebih gelap berarti nilai lebih tinggi, dan nilai lebih tinggi lebih buruk.' : 'Warna lebih gelap berarti nilai lebih tinggi.';
    note.textContent = `${dsName()}, ${periodText()}, satuan: ${statSpec().unit}${nat != null ? `. Nasional: ${statFmt(nat)}` : ''}. Lima kelas dengan jumlah wilayah yang sama (kuantil); abu-abu berarti belum ada data bersumber. ${dir} Sumber: BPS. Catatan: ${caveats(state.stat)}`;
    return;
  }
  note.textContent = isFood()
    ? `${dsName()} per kg, ${periodText()}: harga pasar tradisional, hari pertama berdata di bulan itu, bukan rata-rata bulanan. Sumber: PIHPS Nasional, Bank Indonesia. Lima kelas dengan jumlah provinsi yang sama (kuantil).`
    : `${state.dataset.toUpperCase()} per bulan, ${state.year}. Lima kelas dengan jumlah wilayah yang sama (kuantil) di antara wilayah yang berdata; abu-abu berarti belum ada data bersumber.`;
}

const regionName = (code) => provList.find((r) => r.c === code)?.n ?? code;
let provList = [];

async function render() {
  const myRun = ++runId;
  notice = '';
  hideTip(); closeSheet();
  syncControls();
  setStatus('Memuat peta');
  let g;
  try { g = await geo(geoFile()); } catch { setStatus('Peta tidak dapat dimuat.'); return; }
  if (myRun !== runId) return;
  if (geoFile() === 'provinsi') provList = g.regions;
  regions = g.regions;
  const svg = $('map');
  setBase(g.viewBox);
  svg.setAttribute('aria-label', state.prov ? `Peta kabupaten dan kota di ${regionName(state.prov)}` : kabLevel() ?'Peta kabupaten dan kota Indonesia' : 'Peta provinsi Indonesia');
  svg.replaceChildren(...regions.map((r, i) => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', r.d); p.dataset.i = i; p.dataset.c = r.c;
    p.setAttribute('role', 'button'); p.setAttribute('tabindex', i === 0 ? '0' : '-1');
    return p;
  }));
  if (!isFood() || state.month) await fillValues();
  if (myRun !== runId) return;
  paint();
  syncHash();
  const have = regions.filter((r) => valueOf(r.c)).length;
  const noun = kabLevel() || state.prov ? 'kabupaten/kota' : 'provinsi';
  setStatus(notice || (mode() === 'idle' ? '' : have === 0 ? `Belum ada data ${dsName()} ${periodText()} untuk wilayah ini.` : `${have} dari ${regions.length} ${noun} punya data.`));
}

/* ---------- pan and zoom (viewBox, pointer events) ---------- */
// The viewBox always has the stage's aspect ratio, so the map fills the stage; on a phone that is a tall crop.
const mapEl = $('map');
const vp = { cx: 0, cy: 0, w: 1 };
let base = [0, 0, 1, 1];
const MAX_ZOOM = 16;
const aspect = () => { const r = mapEl.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r.width / r.height : 1.5; };
const fitW = () => Math.max(base[2], base[3] * aspect());
function applyVp() {
  const a = aspect(), fw = fitW();
  vp.w = Math.min(fw, Math.max(fw / MAX_ZOOM, vp.w));
  const hh = vp.w / a;
  vp.cx = Math.min(base[0] + base[2], Math.max(base[0], vp.cx));
  vp.cy = Math.min(base[1] + base[3], Math.max(base[1], vp.cy));
  mapEl.setAttribute('viewBox', `${(vp.cx - vp.w / 2).toFixed(1)} ${(vp.cy - hh / 2).toFixed(1)} ${vp.w.toFixed(1)} ${hh.toFixed(1)}`);
  $('zoom-in').disabled = vp.w <= fw / MAX_ZOOM + 0.01;
  $('zoom-out').disabled = vp.w >= fw - 0.01;
  $('zoom-reset').disabled = vp.w >= fw - 0.01;
}
// A new geometry: show all of it; the wide national maps start zoomed in on a narrow screen, where fitting
// the width would leave a strip a few hundred pixels tall.
function setBase(vb) {
  const pad = Math.max(vb[2], vb[3]) * 0.03;
  base = [vb[0] - pad, vb[1] - pad, vb[2] + 2 * pad, vb[3] + 2 * pad];
  vp.cx = base[0] + base[2] / 2; vp.cy = base[1] + base[3] / 2; vp.w = fitW();
  if (PHONE.matches && aspect() < 1.2 && base[2] / base[3] > 2) { vp.w = fitW() / 2.4; vp.cx = base[0] + base[2] * 0.4; }
  applyVp();
}
function toUser(cx, cy) {
  const m = mapEl.getScreenCTM();
  return m ? new DOMPoint(cx, cy).matrixTransform(m.inverse()) : { x: vp.cx, y: vp.cy };
}
function zoomBy(k, cx, cy) {
  const r = mapEl.getBoundingClientRect();
  const px = cx ?? r.left + r.width / 2, py = cy ?? r.top + r.height / 2;
  const before = toUser(px, py);
  vp.w /= k; applyVp();
  const after = toUser(px, py);
  vp.cx += before.x - after.x; vp.cy += before.y - after.y; applyVp();
}
const pointers = new Map();
let drag = null, pinch = null, moved = false;
mapEl.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { drag = { x: e.clientX, y: e.clientY, cx: vp.cx, cy: vp.cy }; moved = false; }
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
  if (!moved) { moved = true; hideTip(); try { mapEl.setPointerCapture(e.pointerId); } catch { /* ignore */ } }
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
mapEl.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); }, { passive: false });
$('zoom-in').addEventListener('click', () => zoomBy(1.6));
$('zoom-out').addEventListener('click', () => zoomBy(1 / 1.6));
$('zoom-reset').addEventListener('click', () => { vp.cx = base[0] + base[2] / 2; vp.cy = base[1] + base[3] / 2; vp.w = fitW(); applyVp(); });
new ResizeObserver(() => applyVp()).observe($('stage'));

/* ---------- tooltip and sheet ---------- */
function tipText(r) {
  const row = valueOf(r.c);
  const box = h('div', {}, h('strong', {}, r.n));
  box.append(mode() === 'idle' ? (state.prov ? '' : 'Klik untuk membuka kabupaten/kota') : row ? `${dsName()} ${money(row.value)}` : 'belum ada data');
  return box;
}
function showTip(r, x, y) {
  const tip = $('tip'), st = $('stage').getBoundingClientRect();
  tip.replaceChildren(tipText(r));
  tip.hidden = false;
  const w = tip.offsetWidth, hh = tip.offsetHeight;
  tip.style.transform = `translate(${Math.max(4, Math.min(x - st.left + 14, st.width - w - 4))}px, ${Math.max(4, Math.min(y - st.top + 14, st.height - hh - 4))}px)`;
}
function hideTip() { $('tip').hidden = true; }
function setExpanded(on) {
  $('sheet').classList.toggle('expanded', on);
  $('sheet-more').setAttribute('aria-expanded', String(on));
  $('sheet-more').textContent = on ? 'Ringkas' : 'Rincian';
}
function closeSheet() {
  $('sheet').hidden = true; state.sel = null; setExpanded(false);
  document.body.classList.remove('sheet-open');
  document.querySelectorAll('.map path.sel').forEach((p) => p.classList.remove('sel'));
}

function openSheet(r) {
  state.sel = r.c;
  document.querySelectorAll('.map path').forEach((p) => p.classList.toggle('sel', p.dataset.c === r.c));
  const row = valueOf(r.c);
  $('sheet-title').textContent = r.n;
  const body = $('sheet-body');
  body.replaceChildren();
  if (mode() === 'idle') {
    if (!state.prov) body.append(h('p', {}, 'Buka peta kabupaten/kota untuk melihat nilainya.'));
  } else if (row) {
    body.append(h('p', { class: 'val' }, `${valueText(row.value)} `, h('span', { class: 'muted' }, unitText())));
    const dl = h('dl', { class: 'more' });
    dl.append(h('dt', {}, isFood() || isStat() ? 'Sumber' : 'Dasar hukum'), h('dd', {}, row.source_instrument));
    dl.append(h('dt', {}, isStat() ? 'Periode' : isFood() ? 'Hari data' : 'Berlaku sejak'), h('dd', {}, whenText(row)));
    if (isStat()) dl.append(h('dt', {}, 'Catatan'), h('dd', {}, caveats(state.stat)));
    if (row.note) dl.append(h('dt', {}, 'Catatan'), h('dd', {}, row.note));
    if (/^https:\/\//.test(row.source_url ?? '')) dl.append(h('dt', {}, 'Dokumen'), h('dd', {}, h('a', { href: row.source_url, rel: 'noopener' }, 'Buka dokumen sumber')));
    body.append(dl);
  } else {
    body.append(h('p', {}, `Belum ada data ${dsName()} ${periodText()} untuk wilayah ini.`));
  }
  const provOf = kabLevel() && !state.prov ? r.c.slice(0, 2) : null;
  if (canDrill() || provOf) {
    const go = h('button', { type: 'button', class: 'go' }, provOf ? 'Perbesar ke provinsinya' : 'Buka kabupaten/kota');
    go.addEventListener('click', () => drill(provOf ?? r.c));
    body.append(go);
  }
  $('sheet').hidden = false;
  document.body.classList.add('sheet-open');
  $('sheet-more').hidden = !body.querySelector('.more');
  // On a phone the sheet takes its own strip and the stage shrinks; keep the chosen region in view.
  if (PHONE.matches) requestAnimationFrame(() => { vp.cx = r.x; vp.cy = r.y; applyVp(); });
  else $('sheet-close').focus({ preventScroll: true });
}

/* ---------- navigation ---------- */
function drill(code) { state.prov = code; syncView(); render(); }
function undrill() {
  const was = state.prov;
  state.prov = null;
  render().then(() => document.querySelector(`.map path[data-c="${was}"]`)?.focus({ preventScroll: true }));
}
function syncView() {
  const t = state.view === 'table';
  $('view-map').setAttribute('aria-pressed', String(!t));
  $('view-table').setAttribute('aria-pressed', String(t));
  $('map').hidden = t;
  $('zoom').hidden = t;
  $('table-wrap').hidden = !t;
  if (t) renderTable();
  hideTip();
}
function syncControls() {
  $('back').hidden = !state.prov;
  $('where').textContent = state.prov ? regionName(state.prov) : 'Seluruh Indonesia';
  $('f-year').hidden = isFood();
  $('f-year').firstElementChild.textContent = isStat() ? 'Periode' : 'Tahun';
  $('f-commodity').hidden = !isFood();
  $('f-month').hidden = !isFood();
  $('map-hint').textContent = PHONE.matches ? 'Geser untuk menggeser, cubit atau tombol + dan - untuk memperbesar.' : 'Gulir untuk memperbesar, seret untuk menggeser.';
}
function syncHash() {
  const view = state.view === 'table' ? '/tabel' : '';
  const path = isStat() ? `stat/${state.stat}/${state.period}${state.prov ? `/${state.prov}` : ''}` : isFood() ? `pangan/${state.commodity}/${state.month}` :`${state.dataset}/${state.year}${state.prov ? `/${state.prov}` : ''}`;
  try { history.replaceState(null, '', `#${path}${view}`); } catch { /* ignore */ }
}
function readHash() {
  const [ds, a, b, c] = location.hash.slice(1).split('/');
  if (ds === 'ump' || ds === 'umk') {
    state.dataset = ds;
    if (/^\d{4}$/.test(a ?? '')) state.year = Number(a);
    if (/^\d{2}$/.test(b ?? '')) state.prov = b;
  } else if (ds === 'stat') {
    state.dataset = 'stat';
    if (/^[a-z0-9_]+$/.test(a ?? '')) state.stat = a;
    if (/^\d{4}(-\d{2})?$/.test(b ?? '')) state.period = b;
    if (/^\d{2}$/.test(c ?? '')) state.prov = c;
  } else if (ds === 'pangan') {
    state.dataset = 'pangan';
    if (/^[a-z_]+$/.test(a ?? '')) state.commodity = a;
    if (/^\d{4}-\d{2}$/.test(b ?? '')) state.month = b;
  }
  if ([a, b, c].includes('tabel')) state.view = 'table';
}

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
  if (withVal) head.append(th('nilai', isStat() ? `${dsName()}, ${periodText()}` : isFood() ? `Rp/kg, ${periodText()}` : `${state.dataset.toUpperCase()} ${state.year}`, 'num'), h('th', { scope: 'col' }, isStat() ? 'Periode' : isFood() ? 'Hari data' : 'Berlaku sejak'));
  const body = h('tbody');
  for (const { r, row } of list) {
    const name = canDrill() ? (() => { const b = h('button', { type: 'button' }, r.n); b.className = 'linklike'; b.addEventListener('click', () => drill(r.c)); return b; })() : r.n;
    const tr = h('tr', {}, h('th', { scope: 'row' }, name));
    if (withVal) tr.append(row ? h('td', { class: 'num' }, valueText(row.value)) : h('td', { class: 'num none' }, 'belum ada data'), h('td', { class: 'nowrap' }, row ? whenText(row) : ''));
    body.append(tr);
  }
  const caption = h('caption', { class: 'muted' }, withVal ? (isStat() ? `${dsName()}, ${periodText()}, satuan: ${statSpec().unit}. Sumber: BPS. Catatan: ${caveats(state.stat)}` : isFood() ?`${dsName()} per kg, ${periodText()}, dalam rupiah. Harga pasar tradisional pada hari pertama berdata di bulan itu. Sumber: PIHPS Nasional, Bank Indonesia.` : `${state.dataset.toUpperCase()} ${state.year}, per bulan, dalam rupiah.`) : `UMP ${regionName(state.prov)} ${state.year}: pilih UMK untuk nilai per wilayah.`);
  wrap.replaceChildren(h('table', {}, caption, h('thead', {}, head), body));
}

/* ---------- map events ---------- */
const regionOf = (t) => { const p = t.closest?.('path'); return p ? regions[Number(p.dataset.i)] : null; };
mapEl.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || pointers.size) return; const r = regionOf(e.target); if (r) showTip(r, e.clientX, e.clientY); else hideTip(); });
mapEl.addEventListener('pointerleave', hideTip);
mapEl.addEventListener('click', (e) => {
  if (moved) return;
  const r = regionOf(e.target);
  if (!r) return closeSheet();
  if (canDrill() && FINE_POINTER) return drill(r.c);
  openSheet(r);
});
mapEl.addEventListener('focusin', (e) => {
  const r = regionOf(e.target); if (!r) return;
  mapEl.querySelectorAll('path').forEach((p) => p.setAttribute('tabindex', p === e.target ? '0' : '-1'));
  if (e.target.matches(':focus-visible')) { const b = e.target.getBoundingClientRect(); showTip(r, b.left + b.width / 2, b.top + b.height / 2); }
});
mapEl.addEventListener('focusout', hideTip);
mapEl.addEventListener('keydown', (e) => {
  const cur = e.target.closest?.('path'); if (!cur) return;
  const r = regions[Number(cur.dataset.i)];
  if (e.key === 'Enter') { e.preventDefault(); if (canDrill()) drill(r.c); else openSheet(r); return; }
  if (e.key === ' ') { e.preventDefault(); openSheet(r); return; }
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
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sheet').hidden) $('sheet-close').click(); });
$('back').addEventListener('click', undrill);
$('view-map').addEventListener('click', () => { state.view = 'map'; syncView(); syncHash(); });
$('view-table').addEventListener('click', () => { state.view = 'table'; syncView(); syncHash(); });

function fillPeriods() {
  const list = [...(statMeta()?.periods ?? [])].reverse();
  if (!list.includes(state.period)) state.period = list[0] ?? null;
  $('year').replaceChildren(...list.map((p) => h('option', { value: p }, periodId(p))));
  $('year').value = state.period ?? '';
}
function fillYears() {
  if (isStat()) return fillPeriods();
  const sel = $('year');
  const list = years[state.dataset === 'umk' ? 'umk' : 'ump'];
  if (!list.includes(state.year)) state.year = list[0];
  sel.replaceChildren(...list.map((y) => h('option', { value: y }, String(y))));
  sel.value = String(state.year);
}
function fillFood() {
  const cs = $('commodity');
  if (!commodities.some((c) => c.code === state.commodity)) state.commodity = commodities[0]?.code ?? 'beras';
  cs.replaceChildren(...commodities.map((c) => h('option', { value: c.code }, c.name_id)));
  cs.value = state.commodity;
  const ms = monthsOf(comm());
  if (!ms.includes(state.month)) state.month = ms[0] ?? null;
  $('month').replaceChildren(...ms.map((m) => h('option', { value: m }, monthId(m))));
  $('month').value = state.month ?? '';
}
$('dataset').addEventListener('change', async (e) => {
  const v = e.target.value;
  state.dataset = v.startsWith('stat:') ? 'stat' : v;
  state.stat = v.startsWith('stat:') ? v.slice(5) : state.stat;
  state.prov = null;
  if (isStat()) fillPeriods(); else if (isFood()) fillFood(); else { await loadYears(state.dataset === 'umk' ? 'umk' : 'ump'); fillYears(); }
  syncView(); render();
});
$('year').addEventListener('change', (e) => { if (isStat()) state.period = e.target.value; else state.year = Number(e.target.value); render(); });
$('commodity').addEventListener('change', (e) => { state.commodity = e.target.value; fillFood(); render(); });
$('month').addEventListener('change', (e) => { state.month = e.target.value; render(); });

/* ---------- start ---------- */
(async () => {
  readHash();
  $('legend-box').open = !PHONE.matches;
  await Promise.all([loadYears('ump'), loadYears('umk'), loadCommodities(), loadStats()]);
  const group = h('optgroup', { label: 'Statistik BPS' });
  for (const s of [...statList].sort((a, b) => STATS[a.id].label.localeCompare(STATS[b.id].label, 'id'))) group.append(h('option', { value: `stat:${s.id}` }, STATS[s.id].label));
  if (statList.length) $('dataset').append(group);
  if (isStat() && !statMeta()) { state.dataset = 'ump'; state.prov = null; }
  $('dataset').value = isStat() ? `stat:${state.stat}` : state.dataset;
  fillYears();
  fillFood();
  if (state.prov) await geo('provinsi').then((g) => { provList = g.regions; }).catch(() => {});
  syncView();
  await render();
  if (!provList.length) provList = (await geo('provinsi').catch(() => ({ regions: [] }))).regions;
})();

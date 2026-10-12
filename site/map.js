// Map page. No library, no inline script (CSP script-src 'self'). Geometry comes from /map/*.json
// (built by scripts/build-map.mjs); values come from the same-origin REST API.
const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const idr = new Intl.NumberFormat('id-ID');
const rupiah = (v) => `Rp${idr.format(v)}`;
const juta = (v) => `Rp${(v / 1e6).toFixed(2).replace('.', ',')} jt`;
const dateId = (d) => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const FINE_POINTER = window.matchMedia('(hover: hover)').matches;
const LIMIT_CONCURRENCY = 4;

const state = { dataset: 'ump', year: 2026, prov: null, view: 'map', sel: null, sortBy: 'nilai', sortDir: 'desc' };
const geoCache = new Map();
const valCache = new Map();   // "ump|2026|31" or "umk|2026|31.71" -> row, or null when the API says not sourced
let years = { ump: [2026], umk: [2026] };
let regions = [];             // regions on screen: {c, n, d, x, y}
let valueOf = () => undefined; // code -> row | null | undefined
let runId = 0;
let notice = '';

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else e.setAttribute(k, v); }
  for (const k of kids) e.append(k);
  return e;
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
  if (!geoCache.has(file)) geoCache.set(file, fetch(`/map/${file}.json`).then((r) => { if (!r.ok) throw new Error(file); return r.json(); }));
  return geoCache.get(file);
}
// The set of years comes from the API, never from a constant: a deliberately out-of-range probe
// answers 404 with "loaded years: ..." today, and a `years` array if the route adds one.
async function loadYears(ds) {
  const probe = ds === 'ump' ? '/v1/wages/ump?year=2000' : '/v1/wages/umk?year=2000&regency_code=11.01';
  const { body } = await getJSON(probe);
  let list = Array.isArray(body?.years) ? body.years.map(Number) : null;
  const m = /loaded years:\s*([\d,\s]+)/.exec(body?.message ?? '');
  if (!list && m) list = m[1].split(',').map((s) => Number(s.trim())).filter(Boolean);
  years[ds] = list?.length ? list.sort((a, b) => b - a) : [2026];
}
async function fillUmp() {
  const key = (c) => `ump|${state.year}|${c}`;
  if (valCache.has(key('_all'))) return;
  const { status, body } = await getJSON(`/v1/wages/ump?year=${state.year}`);
  if (status === 200 && body?.ump) for (const r of body.ump) valCache.set(key(r.province_code), r);
  else if (status === 429) notice = 'Terlalu banyak permintaan, coba lagi sebentar lagi.';
  else if (status !== 404) notice = 'Data tidak dapat dimuat saat ini.';
  if (status === 200 || status === 404) valCache.set(key('_all'), true);
}
// The UMK route answers one kabupaten/kota per call, so a province loads its own list, a few at a time.
async function fillUmk(codes, myRun) {
  const todo = codes.filter((c) => !valCache.has(`umk|${state.year}|${c}`));
  let done = codes.length - todo.length;
  const worker = async () => {
    while (todo.length && myRun === runId) {
      const c = todo.shift();
      const { status, body } = await getJSON(`/v1/wages/umk?year=${state.year}&regency_code=${c}`);
      if (myRun !== runId) return;
      if (status === 200 && body?.umk?.[0]) valCache.set(`umk|${state.year}|${c}`, body.umk[0]);
      else if (status === 404) valCache.set(`umk|${state.year}|${c}`, null);
      else if (status === 429) { notice = 'Batas permintaan tercapai; sebagian kabupaten/kota belum dimuat. Coba lagi satu menit lagi.'; todo.length = 0; return; }
      done += 1;
      setStatus(`Memuat UMK ${done} dari ${codes.length} kabupaten/kota`);
      paint();
    }
  };
  await Promise.all(Array.from({ length: LIMIT_CONCURRENCY }, worker));
}

/* ---------- colour classes ---------- */
function classify(rows) {
  const vals = rows.map((r) => r.amount_idr).sort((a, b) => a - b);
  if (!vals.length) return { cls: () => 'nd', legend: [] };
  const k = Math.min(5, new Set(vals).size);
  const edges = [];
  for (let i = 1; i < k; i++) edges.push(vals[Math.floor((vals.length * i) / k)]);
  const cls = (v) => { let i = 0; while (i < edges.length && v >= edges[i]) i++; return `c${i}`; };
  const legend = Array.from({ length: k }, (_, i) => {
    const inClass = vals.filter((v) => cls(v) === `c${i}`);
    return inClass.length ? { cls: `c${i}`, text: inClass[0] === inClass.at(-1) ? juta(inClass[0]) : `${juta(inClass[0])} sampai ${juta(inClass.at(-1))}` } : null;
  }).filter(Boolean);
  return { cls, legend };
}

/* ---------- state -> screen ---------- */
function setStatus(t) { $('status').textContent = t; }
function mode() { return state.dataset === 'ump' ? (state.prov ? 'idle' : 'values') : (state.prov ? 'values' : 'idle'); }

function label(r) {
  const row = valueOf(r.c);
  const what = state.dataset.toUpperCase();
  if (mode() === 'idle') return state.prov ? r.n : `${r.n}. Tekan Enter untuk membuka peta kabupaten/kota`;
  if (row) return `${r.n}: ${what} ${rupiah(row.amount_idr)}${state.prov ? '' : '. Tekan Enter untuk membuka peta kabupaten/kota'}`;
  return `${r.n}: belum ada data${state.prov ? '' : '. Tekan Enter untuk membuka peta kabupaten/kota'}`;
}

let classer = classify([]);
function paint() {
  const svg = $('map');
  valueOf = (c) => {
    if (mode() === 'idle') return undefined;
    return valCache.get(`${state.dataset}|${state.year}|${c}`);
  };
  const rows = regions.map((r) => valueOf(r.c)).filter(Boolean);
  classer = classify(rows);
  for (const p of svg.querySelectorAll('path')) {
    const r = regions[Number(p.dataset.i)];
    const row = valueOf(r.c);
    p.setAttribute('class', `${mode() === 'idle' ? 'idle' : row ? classer.cls(row.amount_idr) : 'nd'}${state.sel === r.c ? ' sel' : ''}`);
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
    note.textContent = state.prov
      ? `UMP ${regionName(state.prov)} ${state.year}: ${valCache.get(`ump|${state.year}|${state.prov}`) ? rupiah(valCache.get(`ump|${state.year}|${state.prov}`).amount_idr) : 'belum ada data'}. Pilih "UMK per kabupaten/kota" untuk nilai tiap wilayah.`
      : 'Pilih provinsi untuk melihat UMK per kabupaten/kota. Provinsi ini diwarnai setelah dipilih.';
    return;
  }
  for (const l of classer.legend) ul.append(h('li', {}, h('i', { class: l.cls }), l.text));
  ul.append(h('li', {}, h('i', { class: 'nd' }), 'belum ada data'));
  note.textContent = `${state.dataset.toUpperCase()} per bulan, ${state.year}. Lima kelas dengan jumlah wilayah yang sama (kuantil) di antara wilayah yang berdata.`;
}

const regionName = (code) => provList.find((r) => r.c === code)?.n ?? code;
let provList = [];

async function render() {
  const myRun = ++runId;
  notice = '';
  hideTip(); closeSheet();
  $('back').hidden = !state.prov;
  $('where').textContent = state.prov ? regionName(state.prov) : 'Seluruh Indonesia';
  setStatus('Memuat peta');
  let g;
  try { g = await geo(state.prov ? `kab-${state.prov}` : 'provinsi'); } catch { setStatus('Peta tidak dapat dimuat.'); return; }
  if (myRun !== runId) return;
  if (!state.prov) provList = g.regions;
  regions = g.regions;
  const svg = $('map');
  svg.setAttribute('viewBox', g.viewBox.join(' '));
  svg.setAttribute('aria-label', state.prov ? `Peta kabupaten dan kota di ${regionName(state.prov)}` : 'Peta provinsi Indonesia');
  svg.replaceChildren(...regions.map((r, i) => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', r.d); p.dataset.i = i; p.dataset.c = r.c;
    p.setAttribute('role', 'button'); p.setAttribute('tabindex', i === 0 ? '0' : '-1');
    return p;
  }));
  await fillUmp();
  if (myRun !== runId) return;
  paint();
  syncHash();
  if (state.dataset === 'umk' && state.prov) await fillUmk(regions.map((r) => r.c), myRun);
  if (myRun !== runId) return;
  paint();
  const have = regions.filter((r) => valueOf(r.c)).length;
  setStatus(notice || (mode() === 'idle' ? '' : have === 0 ? `Belum ada data ${state.dataset.toUpperCase()} ${state.year} untuk wilayah ini.` : `${have} dari ${regions.length} wilayah punya data.`));
}

/* ---------- tooltip and sheet ---------- */
function tipText(r) {
  const row = valueOf(r.c);
  const box = h('div', {}, h('strong', {}, r.n));
  box.append(mode() === 'idle' ? (state.prov ? '' : 'Klik untuk membuka kabupaten/kota') : row ? `${state.dataset.toUpperCase()} ${rupiah(row.amount_idr)}` : 'belum ada data');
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
function closeSheet() { $('sheet').hidden = true; state.sel = null; document.querySelectorAll('.map path.sel').forEach((p) => p.classList.remove('sel')); }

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
    body.append(h('p', { class: 'val' }, `${rupiah(row.amount_idr)} `, h('span', { class: 'muted' }, 'per bulan')));
    const dl = h('dl');
    dl.append(h('dt', {}, 'Dasar hukum'), h('dd', {}, row.source_instrument));
    dl.append(h('dt', {}, 'Berlaku sejak'), h('dd', {}, dateId(row.effective_date)));
    if (/^https:\/\//.test(row.source_url ?? '')) dl.append(h('dt', {}, 'Dokumen'), h('dd', {}, h('a', { href: row.source_url, rel: 'noopener' }, 'Buka dokumen sumber')));
    body.append(dl);
  } else {
    body.append(h('p', {}, `Belum ada data ${state.dataset.toUpperCase()} ${state.year} untuk wilayah ini.`));
  }
  if (!state.prov) {
    const go = h('button', { type: 'button', class: 'go' }, 'Buka kabupaten/kota');
    go.addEventListener('click', () => drill(r.c));
    body.append(go);
  }
  $('sheet').hidden = false;
  $('sheet-close').focus({ preventScroll: true });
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
  $('table-wrap').hidden = !t;
  if (t) renderTable();
  hideTip();
}
function syncHash() {
  try { history.replaceState(null, '', `#${state.dataset}/${state.year}${state.prov ? `/${state.prov}` : ''}${state.view === 'table' ? '/tabel' : ''}`); } catch { /* ignore */ }
}
function readHash() {
  const [ds, yr, a, b] = location.hash.slice(1).split('/');
  if (ds === 'ump' || ds === 'umk') state.dataset = ds;
  if (/^\d{4}$/.test(yr ?? '')) state.year = Number(yr);
  if (/^\d{2}$/.test(a ?? '')) state.prov = a;
  if (a === 'tabel' || b === 'tabel') state.view = 'table';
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
      if (a.row && b.row) return (a.row.amount_idr - b.row.amount_idr) * dir || a.r.n.localeCompare(b.r.n, 'id');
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
  if (withVal) head.append(th('nilai', `${state.dataset.toUpperCase()} ${state.year}`, 'num'), h('th', { scope: 'col' }, 'Berlaku sejak'));
  const body = h('tbody');
  for (const { r, row } of list) {
    const name = state.prov ? r.n : (() => { const b = h('button', { type: 'button' }, r.n); b.className = 'linklike'; b.addEventListener('click', () => drill(r.c)); return b; })();
    const tr = h('tr', {}, h('th', { scope: 'row' }, name));
    if (withVal) tr.append(row ? h('td', { class: 'num' }, rupiah(row.amount_idr)) : h('td', { class: 'num none' }, 'belum ada data'), h('td', { class: 'nowrap' }, row ? dateId(row.effective_date) : ''));
    body.append(tr);
  }
  const caption = h('caption', { class: 'muted' }, withVal ? `${state.dataset.toUpperCase()} ${state.year}, per bulan, dalam rupiah.` : (state.prov ? `UMP ${regionName(state.prov)} ${state.year}: pilih UMK untuk nilai per wilayah.` : 'Pilih provinsi untuk membuka UMK per kabupaten/kota.'));
  wrap.replaceChildren(h('table', {}, caption, h('thead', {}, head), body));
}

/* ---------- map events ---------- */
const mapEl = $('map');
const regionOf = (t) => { const p = t.closest?.('path'); return p ? regions[Number(p.dataset.i)] : null; };
mapEl.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = regionOf(e.target); if (r) showTip(r, e.clientX, e.clientY); else hideTip(); });
mapEl.addEventListener('pointerleave', hideTip);
mapEl.addEventListener('click', (e) => {
  const r = regionOf(e.target);
  if (!r) return closeSheet();
  if (!state.prov && FINE_POINTER) return drill(r.c);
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
  if (e.key === 'Enter') { e.preventDefault(); if (!state.prov) drill(r.c); else openSheet(r); return; }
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
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sheet').hidden) $('sheet-close').click(); });
$('back').addEventListener('click', undrill);
$('view-map').addEventListener('click', () => { state.view = 'map'; syncView(); syncHash(); });
$('view-table').addEventListener('click', () => { state.view = 'table'; syncView(); syncHash(); });

function fillYears() {
  const sel = $('year');
  const list = years[state.dataset];
  if (!list.includes(state.year)) state.year = list[0];
  sel.replaceChildren(...list.map((y) => h('option', { value: y }, String(y))));
  sel.value = String(state.year);
}
$('dataset').addEventListener('change', async (e) => { state.dataset = e.target.value; await loadYears(state.dataset); fillYears(); syncView(); render(); });
$('year').addEventListener('change', (e) => { state.year = Number(e.target.value); render(); });

/* ---------- start ---------- */
(async () => {
  readHash();
  $('dataset').value = state.dataset;
  await Promise.all([loadYears('ump'), loadYears('umk')]);
  fillYears();
  if (state.prov) await geo('provinsi').then((g) => { provList = g.regions; }).catch(() => {});
  syncView();
  await render();
  if (!provList.length) provList = (await geo('provinsi').catch(() => ({ regions: [] }))).regions;
})();

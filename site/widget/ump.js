import { $, q, api, el, rupiah, credit } from './common.js';

const root = $('#root');
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const year = /^\d{4}$/.test(q.get('tahun') || '') ? q.get('tahun') : null;
const source = (r) => el('p', { class: 'src' }, `Sumber: ${r.source_instrument}, berlaku ${r.effective_date}.`);

// One province: the figure, its source and a sparkline of every loaded year up to the one shown.
async function card(code) {
  const hist = (await api(`/v1/wages/ump/history?province_code=${code}`)).history;
  const row = year ? hist.find((r) => String(r.year) === year) : hist[hist.length - 1];
  if (!row) throw new Error(`UMP ${year} belum tersedia untuk provinsi ini.`);
  const pts = hist.filter((r) => r.year <= row.year);
  const lo = Math.min(...pts.map((r) => r.amount_idr)), hi = Math.max(...pts.map((r) => r.amount_idr));
  const x = (y) => (pts.length > 1 ? ((y - pts[0].year) / (row.year - pts[0].year)) * 296 + 2 : 150);
  const y = (v) => (hi === lo ? 28 : 54 - ((v - lo) / (hi - lo)) * 50);
  const chart = svg('svg', { class: 'spark', viewBox: '0 0 300 56', preserveAspectRatio: 'none', role: 'img', 'aria-label': `UMP ${row.province_name} ${pts[0].year} sampai ${row.year}` });
  chart.append(svg('polyline', { points: pts.map((r) => `${x(r.year).toFixed(1)},${y(r.amount_idr).toFixed(1)}`).join(' ') }));
  const axis = el('div', { class: 'spark-axis' }); axis.append(el('span', {}, String(pts[0].year)), el('span', {}, String(row.year)));
  root.replaceChildren(el('h1', {}, `UMP ${row.province_name}`), el('p', { class: 'sub' }, `Tahun ${row.year}`), el('p', { class: 'fig' }, rupiah(row.amount_idr)), chart, axis, source(row), credit());
}

// National mini-map: provinces shaded in five steps by that year's UMP.
async function peta() {
  const [geo, d] = await Promise.all([fetch('/map/provinsi.json').then((r) => r.json()), api(`/v1/wages/ump${year ? `?year=${year}` : ''}`)]);
  const by = new Map(d.ump.map((r) => [r.province_code, r]));
  const sorted = [...by.values()].map((r) => r.amount_idr).sort((a, b) => a - b);
  const cls = (v) => 'c' + Math.min(4, Math.floor((sorted.indexOf(v) / sorted.length) * 5));
  const map = svg('svg', { class: 'map', viewBox: geo.viewBox.join(' '), role: 'img', 'aria-label': `Peta UMP per provinsi ${d.year}` });
  const hover = el('p', { class: 'hover' }, 'Arahkan atau ketuk provinsi untuk melihat angkanya.');
  for (const r of geo.regions) {
    const v = by.get(r.c);
    const p = svg('path', { d: r.d, class: v ? cls(v.amount_idr) : '' });
    const t = svg('title'); t.textContent = v ? `${r.n}: ${rupiah(v.amount_idr)}` : `${r.n}: belum ada data`;
    p.append(t);
    const show = () => { hover.textContent = t.textContent; };
    p.addEventListener('mouseenter', show); p.addEventListener('click', show);
    map.append(p);
  }
  const legend = el('p', { class: 'legend' });
  legend.append(rupiah(sorted[0]), ...[0, 1, 2, 3, 4].map((i) => el('i', { class: 'c' + i })), rupiah(sorted[sorted.length - 1]));
  root.replaceChildren(el('h1', {}, `UMP per provinsi ${d.year}`), map, legend, hover, el('p', { class: 'src' }, 'Sumber: keputusan gubernur tiap provinsi.'), credit());
}

const code = /^\d{2}$/.test(q.get('provinsi') || '') ? q.get('provinsi') : null;
(q.get('peta') === '1' ? peta() : code ? card(code) : Promise.reject(new Error('Parameter provinsi belum benar. Contoh: ?provinsi=31 atau ?peta=1')))
  .catch((e) => root.replaceChildren(el('p', { class: 'err' }, e.message), credit()));

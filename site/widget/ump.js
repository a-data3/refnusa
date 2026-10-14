import { $, q, api, el, rupiah, credit, foot } from './common.js';

const root = $('#root');
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const year = /^\d{4}$/.test(q.get('tahun') || '') ? q.get('tahun') : null;
// The footer names the source and links the official table (new tab, no opener).
const BPS = 'https://www.bps.go.id/id/statistics-table/2/MjIwIzI=/upah-minimum-regional-propinsi.html';
const withSrc = (text) => { const f = foot(text); f.querySelector('.src').append(' ', el('a', { href: BPS, target: '_blank', rel: 'noopener' }, 'Sumber resmi')); return f; };
const source = (r) => withSrc(`Sumber: ${r.source_instrument}, berlaku ${r.effective_date}.`);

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
  const line = pts.map((r) => `${x(r.year).toFixed(1)},${y(r.amount_idr).toFixed(1)}`);
  chart.append(svg('polygon', { class: 'area', points: `${x(pts[0].year).toFixed(1)},56 ${line.join(' ')} ${x(row.year).toFixed(1)},56` }), svg('polyline', { points: line.join(' ') }));
  const axis = el('div', { class: 'spark-axis' }); axis.append(el('span', {}, String(pts[0].year)), el('span', {}, String(row.year)));
  const prev = hist.find((r) => r.year === row.year - 1);
  const pc = prev ? Math.round(((row.amount_idr - prev.amount_idr) / prev.amount_idr) * 1000) / 10 : null;
  const note = el('p', { class: 'note' }, 'per bulan');
  if (pc !== null) note.append(' ', el('span', { class: `tag ${pc >= 0 ? 'up' : 'dn'}` }, `${pc >= 0 ? '+' : ''}${String(pc).replace('.', ',')}% vs ${prev.year}`));
  root.replaceChildren(el('p', { class: 'label' }, `UMP ${row.year}`), el('h1', {}, row.province_name), el('p', { class: 'fig' }, rupiah(row.amount_idr)), note, chart, axis, source(row));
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
  root.replaceChildren(el('p', { class: 'label' }, `UMP ${d.year}`), el('h1', {}, 'UMP per provinsi'), map, legend, hover, withSrc('Sumber: keputusan gubernur tiap provinsi.'));
}

const code = /^\d{2}$/.test(q.get('provinsi') || '') ? q.get('provinsi') : null;
(q.get('peta') === '1' ? peta() : code ? card(code) : Promise.reject(new Error('Parameter provinsi belum benar. Contoh: ?provinsi=31 atau ?peta=1')))
  .catch((e) => root.replaceChildren(el('p', { class: 'err' }, e.message), credit()));

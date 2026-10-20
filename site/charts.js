// Grafik page: hand-written SVG charts for the datasets that have no map. Data comes from the
// REST API on the same origin. No library, no inline script, no inline style attributes (CSP).
const SVGNS = 'http://www.w3.org/2000/svg';
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MAX_SERIES = 5;
const codeList = (v) => (v || '').split(',').filter((c) => /^[0-9]{2}$/.test(c)).slice(0, MAX_SERIES);
const UMK_PROVINCES = ['14', '32', '33', '35', '51'];

const $ = (id) => document.getElementById(id);
const bpsLabel = (t) => { const m = /^BPS table (\d+), "([^"]+?)(?: \([^)]*\))?"/.exec(t); return m ? `Tabel BPS ${m[1]} "${m[2]}"` : t; };
const idr = (n) => `Rp ${Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`;
const pct = (n, d = 1) => `${Number(n).toLocaleString('id-ID', { maximumFractionDigits: d })}%`;
const dec = (n) => String(+n.toFixed(1)).replace('.', ',');
const short = (n) => (n >= 1e9 ? dec(n / 1e9) + ' M' : n >= 1e6 ? dec(n / 1e6) + ' jt' : n >= 1e3 ? dec(n / 1e3) + ' rb' : String(n));

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
function s(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}

const cache = new Map();
async function api(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(path).then(async (r) => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json();
    }));
  }
  return cache.get(path);
}

// ---------- state in the URL hash ----------
function readHash() { return new URLSearchParams(location.hash.slice(1)); }
const state = {
  get(k, d) { return readHash().get(k) ?? d; },
  set(obj) {
    const p = readHash();
    for (const [k, v] of Object.entries(obj)) { if (v == null || v === '') p.delete(k); else p.set(k, v); }
    history.replaceState(null, '', `#${p}`);
  },
};

// ---------- chart frame ----------
function niceTicks(min, max, n = 5) {
  if (min === max) { max = min + 1; }
  const raw = (max - min) / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step, out = [];
  for (let v = lo; v <= max + step * 0.999; v += step) out.push(+v.toFixed(10));
  return out;
}

function frame(host, o) {
  host.replaceChildren();
  const W = Math.max(280, host.clientWidth || 320), H = W < 520 ? 300 : 380;
  const m = { l: o.left ?? 54, r: 14, t: 12, b: 30 };
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart', role: 'img', 'aria-label': o.label, tabindex: '0' });
  const [x0, x1] = o.xdom, [y0, y1] = o.ydom;
  const sx = (v) => m.l + ((v - x0) / (x1 - x0)) * (W - m.l - m.r);
  const sy = (v) => H - m.b - ((v - y0) / (y1 - y0)) * (H - m.t - m.b);
  for (const t of o.yticks) svg.append(s('line', { class: t === 0 ? 'axis' : 'grid', x1: m.l, x2: W - m.r, y1: sy(t), y2: sy(t) }), s('text', { class: 'tick', x: m.l - 6, y: sy(t) + 4, 'text-anchor': 'end' }, o.yfmt(t)));
  for (const t of o.xticks) svg.append(s('text', { class: 'tick', x: sx(t), y: H - 10, 'text-anchor': t === x0 ? 'start' : t === x1 ? 'end' : 'middle' }, o.xfmt(t)));
  svg.append(s('line', { class: 'axis', x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b }));
  host.append(svg);
  return { svg, sx, sy, W, H, m, x0, x1, y0, y1 };
}

function xTicksFor(x0, x1, W, per = 64) {
  const span = Math.round(x1 - x0), max = Math.max(2, Math.floor(W / per));
  const step = [1, 2, 5, 10].find((k) => span / k <= max) ?? 10;
  const out = []; for (let v = Math.ceil(x0 / step) * step; v <= x1; v += step) out.push(v);
  return out;
}

// hover/tap/keyboard: locate(xvalue) -> { x, title, rows:[{cls,label,value}], dots:[{y,cls}] }; next(x, dir) optional
function hover(f, host, loc) {
  const g = s('g', { class: 'hov', visibility: 'hidden' });
  const guide = s('line', { class: 'guide', y1: f.m.t, y2: f.H - f.m.b });
  g.append(guide);
  const catcher = s('rect', { class: 'catch', x: f.m.l, y: f.m.t, width: f.W - f.m.l - f.m.r, height: f.H - f.m.t - f.m.b });
  f.svg.append(g, catcher);
  const tip = host.parentElement.querySelector('.tip');
  let cur = null;
  const show = (r, clientX) => {
    if (!r) return hide();
    cur = r.x;
    guide.setAttribute('x1', f.sx(r.x)); guide.setAttribute('x2', f.sx(r.x));
    g.querySelectorAll('circle').forEach((c) => c.remove());
    for (const d of r.dots ?? []) if (d.y != null) g.append(s('circle', { class: `dot ${d.cls}`, cx: f.sx(r.x), cy: f.sy(d.y), r: 4.5 }));
    g.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('strong', {}, r.title), ...r.rows.map((x) => h('div', { class: 'tip-row' }, h('i', { class: `sw ${x.cls}` }), h('span', {}, x.label), h('b', {}, x.value))));
    tip.hidden = false;
    const hb = host.getBoundingClientRect(), px = f.sx(r.x), w = tip.offsetWidth;
    let left = px + 12; if (left + w > hb.width - 4) left = px - w - 12; if (left < 4) left = 4;
    tip.style.left = `${left}px`; tip.style.top = `${f.m.t + 4}px`;
  };
  const hide = () => { cur = null; g.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  const fromEvent = (e) => { const b = f.svg.getBoundingClientRect(); const px = e.clientX - b.left; return f.x0 + ((px - f.m.l) / (f.W - f.m.l - f.m.r)) * (f.x1 - f.x0); };
  catcher.addEventListener('pointermove', (e) => show(loc.locate(fromEvent(e))));
  catcher.addEventListener('pointerdown', (e) => show(loc.locate(fromEvent(e))));
  catcher.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
  f.svg.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return hide();
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    show(loc.locate(cur == null ? (dir > 0 ? f.x0 : f.x1) : loc.next(cur, dir)));
  });
  f.svg.addEventListener('blur', hide);
}

// ---------- line chart ----------
// series: [{name, cls, dash, pts: [[x, y|null]...]}]; xs for snapping come from the union of x values
function lineChart(host, o) {
  const all = o.series.flatMap((x) => x.pts.filter((p) => p[1] != null));
  if (!all.length) { host.replaceChildren(h('p', { class: 'empty' }, 'Tidak ada data untuk pilihan ini.')); return; }
  const xmin = Math.min(...all.map((p) => p[0])), xmax = Math.max(...all.map((p) => p[0]));
  let ymin = Math.min(...all.map((p) => p[1])), ymax = Math.max(...all.map((p) => p[1]));
  if (o.zero) ymin = Math.min(0, ymin); else ymin = Math.max(0, ymin - (ymax - ymin) * 0.08);
  const yt = niceTicks(ymin, ymax); const ydom = [yt[0], yt[yt.length - 1]];
  const W = Math.max(280, host.clientWidth || 320);
  const f = frame(host, { xdom: [xmin, xmax], ydom, yticks: yt, xticks: o.xticks?.(xmin, xmax, W) ?? xTicksFor(xmin, xmax, W), xfmt: o.xfmt, yfmt: o.yfmt, label: o.label, left: o.left });
  const xs = [...new Set(o.series.flatMap((x) => x.pts.filter((p) => p[1] != null).map((p) => p[0])))].sort((a, b) => a - b);
  const gaps = new Set();
  for (const se of o.series) {
    let d = '', pen = false, last = null;
    for (const [x, y] of se.pts) {
      if (y == null) { pen = false; continue; }
      // o.maxStep: a jump wider than this between two points is a missing stretch, drawn as a break, never a bridge
      if (last !== null && o.maxStep && x - last > o.maxStep) pen = false;
      d += `${pen ? 'L' : 'M'}${f.sx(x).toFixed(1)} ${f.sy(y).toFixed(1)}`; pen = true; last = x;
    }
    f.svg.append(s('path', { class: `ln ${se.cls}${se.dash ? ' dash' : ''}`, d }));
    if (se.pts.length <= 14) for (const [x, y] of se.pts) if (y != null) f.svg.append(s('circle', { class: `mk ${se.cls}`, cx: f.sx(x), cy: f.sy(y), r: 3 }));
  }
  // gaps come from the union of x values, so series that end in different years do not draw two labels
  if (o.maxStep) for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > o.maxStep) gaps.add(`${xs[i - 1]}|${xs[i]}`);
  for (const g of gaps) {
    const [a, b] = g.split('|').map(Number), gx = f.sx((a + b) / 2);
    f.svg.append(s('line', { class: 'gapline', x1: gx, x2: gx, y1: f.m.t, y2: f.H - f.m.b }), s('text', { class: 'gapnote', x: gx - 5, y: f.m.t + 12, 'text-anchor': 'end' }, b - a === 2 ? `${a + 1} belum ada` : `${a + 1}-${b - 1} belum ada`));
  }
  const at = (x) => xs.reduce((b, v) => (Math.abs(v - x) < Math.abs(b - x) ? v : b), xs[0]);
  hover(f, host, {
    locate: (xv) => {
      const x = at(xv), rows = [], dots = [];
      for (const se of o.series) { const p = se.pts.find((q) => q[0] === x && q[1] != null); if (p) { rows.push({ cls: se.cls, label: se.name, value: o.tipValue(p[1], se, x) }); dots.push({ y: p[1], cls: se.cls }); } }
      return { x, title: o.tipTitle(x), rows, dots };
    },
    next: (x, dir) => { const i = xs.indexOf(at(x)); return xs[Math.min(xs.length - 1, Math.max(0, i + dir))]; },
  });
}

// ---------- step chart ----------
function stepChart(host, o) {
  const xmax = o.xmax, ymax = Math.max(...o.series.flatMap((x) => x.steps.filter((b) => b.lower <= xmax).map((b) => b.rate)));
  const yt = niceTicks(0, ymax, 5); const W = Math.max(280, host.clientWidth || 320);
  const f = frame(host, { xdom: [0, xmax], ydom: [0, yt[yt.length - 1]], yticks: yt, xticks: niceTicks(0, xmax, Math.max(2, Math.floor(W / 90))).filter((t) => t <= xmax), xfmt: short, yfmt: (v) => pct(v, 0), label: o.label, left: 44 });
  for (const se of o.series) {
    let d = '';
    se.steps.forEach((b, i) => {
      if (b.lower > xmax) return;
      const x1 = f.sx(Math.min(b.lower, xmax)), x2 = f.sx(Math.min(b.upper ?? xmax, xmax)), y = f.sy(b.rate);
      d += d ? `L${x1.toFixed(1)} ${y.toFixed(1)}` : `M${x1.toFixed(1)} ${y.toFixed(1)}`;
      d += `L${x2.toFixed(1)} ${y.toFixed(1)}`;
    });
    f.svg.append(s('path', { class: `ln ${se.cls}`, d }));
  }
  const find = (se, x) => se.steps.find((b) => x >= b.lower && (b.upper == null || x <= b.upper)) ?? se.steps[0];
  hover(f, host, {
    locate: (xv) => {
      const x = Math.min(xmax, Math.max(0, Math.round(xv)));
      const bs = o.series.map((se) => ({ se, b: find(se, x) }));
      return { x, title: `Penghasilan bruto ${idr(x)} per bulan`, rows: bs.map(({ se, b }) => ({ cls: se.cls, label: se.name, value: `${pct(b.rate, 2)} (${short(b.lower)} sampai ${b.upper == null ? 'ke atas' : short(b.upper)})` })), dots: bs.map(({ se, b }) => ({ y: b.rate, cls: se.cls })) };
    },
    next: (x, dir) => { const se = o.series[0]; const b = find(se, x); return dir > 0 ? Math.min(xmax, (b.upper ?? xmax) + 1) : Math.max(0, b.lower - 1); },
  });
}

// ---------- horizontal bars (plain and stacked) ----------
// rows: [{label, segs:[{v, cls, name}], total, note}]
function barChart(host, o) {
  host.replaceChildren();
  const W = Math.max(280, host.clientWidth || 320), rowH = 52, top = 4, H = top + o.rows.length * rowH;
  const mR = 86, l = 4, max = Math.max(...o.rows.map((r) => r.total)) * 1.0;
  const sx = (v) => l + (v / max) * (W - l - mR);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart bars', role: 'img', 'aria-label': o.label });
  const tip = host.parentElement.querySelector('.tip');
  o.rows.forEach((r, i) => {
    const y = top + i * rowH, g = s('g', { class: 'brow', tabindex: '0', 'data-i': i });
    g.append(s('text', { class: 'blabel', x: l, y: y + 14 }, r.label));
    let x = 0;
    const by = y + 22;
    g.append(s('rect', { class: 'btrack', x: l, y: by, width: W - l - mR, height: 18, rx: 2 }));
    for (const sg of r.segs) {
      const w = (sg.v / max) * (W - l - mR);
      g.append(s('rect', { class: `bar ${sg.cls}`, x: l + (x / max) * (W - l - mR), y: by, width: Math.max(0, w), height: 18 }));
      if (r.segs.length > 1 && w > 34) g.append(s('text', { class: `segv ${sg.cls}`, x: l + (x / max) * (W - l - mR) + w / 2, y: by + 13, 'text-anchor': 'middle' }, o.segFmt(sg.v)));
      x += sg.v;
    }
    g.append(s('text', { class: 'bval', x: sx(r.total) + 6, y: by + 13 }, o.totalFmt(r.total)));
    const show = (e) => {
      tip.replaceChildren(h('strong', {}, r.label), ...r.segs.map((sg) => h('div', { class: 'tip-row' }, h('i', { class: `sw ${sg.cls}` }), h('span', {}, sg.name), h('b', {}, o.segFmt(sg.v)))), r.note ? h('div', { class: 'tip-note' }, r.note) : null);
      tip.hidden = false;
      const hb = host.getBoundingClientRect(), w = tip.offsetWidth;
      const cx = e?.clientX != null ? e.clientX - hb.left : 20;
      tip.style.left = `${Math.max(4, Math.min(cx + 10, hb.width - w - 4))}px`; tip.style.top = `${y + 40}px`;
    };
    g.addEventListener('pointermove', show); g.addEventListener('pointerdown', show);
    g.addEventListener('focus', () => show()); g.addEventListener('blur', () => { tip.hidden = true; });
    g.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') tip.hidden = true; });
    svg.append(g);
  });
  host.append(svg);
}

// ---------- block scaffolding ----------
function dataTable(head, rows, cap) {
  const t = h('table', { class: 'dt' }, h('caption', {}, cap), h('thead', {}, h('tr', {}, head.map((x) => h('th', { scope: 'col', class: x.num ? 'num' : '' }, x.t)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => h(i === 0 && !head[0].num ? 'th' : 'td', { scope: i === 0 && !head[0].num ? 'row' : null, class: head[i].num ? 'num' : '' }, c))))));
  return h('div', { class: 'dt-scroll', tabindex: '0', role: 'region', 'aria-label': cap }, t);
}
const link = (href, text) => h('a', { href, rel: 'noopener' }, text);

let tableOpen = false;
function view(root, { title, desc, controls, status, chart, table, source, call }) {
  const figHost = h('div', { class: 'plot' });
  const tip = h('div', { class: 'tip', role: 'presentation', hidden: true });
  const fig = h('div', { class: 'figwrap' }, figHost, tip);
  const tableId = 'dt-wrap', wrap = h('div', { id: tableId, class: 'dt-wrap', hidden: !tableOpen }, table);
  const btn = h('button', { type: 'button', class: 'ui-btn ui-btn-secondary ui-btn-sm', 'aria-expanded': String(tableOpen), 'aria-controls': tableId }, tableOpen ? 'Sembunyikan tabel data' : 'Tampilkan tabel data');
  btn.addEventListener('click', () => { tableOpen = !tableOpen; wrap.hidden = !tableOpen; btn.setAttribute('aria-expanded', String(tableOpen)); btn.textContent = tableOpen ? 'Sembunyikan tabel data' : 'Tampilkan tabel data'; });
  root.replaceChildren(...[
    h('h2', {}, title), desc ? h('p', { class: 'lede' }, desc) : null, controls ?? null, status ?? null,
    h('figure', { class: 'fig' }, fig, chart.legend ?? null),
    h('div', { class: 'fig-actions' }, btn),
    wrap,
    h('p', { class: 'source' }, source, call ? h('span', {}, ' Panggilan API: ', h('code', {}, call)) : null),
  ].filter(Boolean));
  return figHost;
}
const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);
function select(id, opts, val, on) {
  const e = h('select', { id, class: 'ui-select' }, opts.map(([v, t]) => h('option', { value: v }, t)));
  e.value = val; e.addEventListener('change', () => on(e.value)); return e;
}
function seg(label, opts, val, on) {
  const g = h('div', { class: 'ui-seg', role: 'group', 'aria-label': label });
  for (const [v, t] of opts) { const b = h('button', { type: 'button', 'aria-pressed': String(v === val) }, t); b.addEventListener('click', () => on(v)); g.append(b); }
  return g;
}
function legend(items) { return h('ul', { class: 'legend', 'aria-label': 'Legenda' }, items.map((i) => h('li', {}, h('i', { class: `sw ${i.cls}${i.dash ? ' dash' : ''}` }), i.name))); }

// multi-province picker: chips plus one "add" select, up to MAX_SERIES
function picker(provs, codes, onChange, label) {
  const name = (c) => provs.find((p) => p.code === c)?.name ?? c;
  const wrap = h('div', { class: 'picker' });
  const chips = h('ul', { class: 'chips', 'aria-label': `${label} terpilih` });
  codes.forEach((c, i) => {
    const b = h('button', { type: 'button', class: 'chip', 'aria-label': `Hapus ${name(c)}` }, h('i', { class: `sw s${i}` }), name(c), h('span', { 'aria-hidden': 'true', class: 'x' }, '×'));
    b.addEventListener('click', () => onChange(codes.filter((x) => x !== c)));
    chips.append(h('li', {}, b));
  });
  const full = codes.length >= MAX_SERIES;
  const sel = h('select', { class: 'ui-select', 'aria-label': `Tambah ${label}`, disabled: full }, h('option', { value: '' }, full ? `Maksimal ${MAX_SERIES}` : `Tambah ${label}`), provs.filter((p) => !codes.includes(p.code)).map((p) => h('option', { value: p.code }, p.name)));
  sel.addEventListener('change', () => { if (sel.value) onChange([...codes, sel.value]); });
  wrap.append(chips, sel);
  return wrap;
}

let provincesP;
const provinces = () => (provincesP ??= api('/v1/wilayah?level=provinsi').then((d) => d.items));

// ---------- 1. UMP ----------
const UMP_DEFAULT = ['31', '32', '35'];
async function renderUmp(root) {
  const provs = await provinces();
  const codes = codeList(state.get('p', UMP_DEFAULT.join(',')));
  const growth = state.get('pct', '0') === '1', median = state.get('med', '1') === '1';
  // One call returns every province and year; the chosen series and the yearly median are cut from it.
  const [all, ds] = await Promise.all([api('/v1/wages/ump/history'), api('/v1/datasets')]);
  if (!all) { root.replaceChildren(h('p', { class: 'empty' }, 'Data UMP belum tersedia.')); return; }
  const byProv = new Map();
  for (const r of all.history) { if (!byProv.has(r.province_code)) byProv.set(r.province_code, []); byProv.get(r.province_code).push(r); }
  const years = [...new Set(all.history.map((r) => r.year))].sort((a, b) => a - b);
  const mid = (v) => (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2);
  const medN = new Map();
  const med = median ? years.map((y) => {
    const v = all.history.filter((r) => r.year === y).map((r) => r.amount_idr).sort((a, b) => a - b);
    medN.set(y, v.length);
    return [y, v.length ? mid(v) : null];
  }) : null;
  const toGrowth = (pts) => pts.map(([x, y], i) => [x, i > 0 && pts[i - 1][0] === x - 1 && pts[i - 1][1] && y != null ? (y / pts[i - 1][1] - 1) * 100 : null]);
  const series = codes.map((c, i) => {
    const pts = (byProv.get(c) ?? []).map((r) => [r.year, r.amount_idr]);
    return { name: provs.find((p) => p.code === c)?.name ?? c, cls: `s${i}`, pts: growth ? toGrowth(pts) : pts, raw: pts };
  });
  if (med) series.push({ name: 'Median provinsi', cls: 'sm', dash: true, pts: growth ? toGrowth(med) : med, raw: med, n: medN });
  const ns = [...medN.values()], nMin = Math.min(...ns), nMax = Math.max(...ns);
  const controls = h('div', { class: 'controls' }, picker(provs, codes, (c) => { state.set({ p: c.join(',') || 'none' }); renderUmp(root); }, 'provinsi'),
    seg('Nilai', [['0', 'Rupiah'], ['1', 'Kenaikan %']], growth ? '1' : '0', (v) => { state.set({ pct: v }); renderUmp(root); }),
    seg('Median nasional', [['1', 'Dengan median'], ['0', 'Tanpa median']], median ? '1' : '0', (v) => { state.set({ med: v }); renderUmp(root); }));
  const cell = (x, p) => (p?.[1] == null ? '-' : growth ? pct(p[1], 1) : idr(p[1]) + (x.n ? ` (${x.n.get(p[0])} prov.)` : ''));
  const dt = dataTable([{ t: 'Tahun' }, ...series.map((x) => ({ t: x.name, num: true })), { t: 'Sumber' }],
    years.map((y) => [String(y), ...series.map((x) => cell(x, x.pts.find((q) => q[0] === y))),
      (() => { const r = (series.length > 1 || codes.length ? byProv.get(codes[0]) ?? [] : []).find((q) => q.year === y) ?? all.history.find((q) => q.year === y); return r ? link(r.source_url, /^BPS/.test(r.source_instrument) ? 'Tabel BPS' : 'Keputusan gubernur') : '-'; })()]),
    growth ? 'Kenaikan UMP dari tahun sebelumnya, persen' : 'UMP per tahun, rupiah per bulan; kolom median menyebut jumlah provinsi yang punya data tahun itu');
  const split = /([0-9]+) from governor decrees, ([0-9]+) from BPS/.exec(ds?.datasets?.find((d) => d.dataset === 'wages_ump')?.note ?? '');
  const host = view(root, {
    title: 'Upah minimum provinsi (UMP), 1997 sampai 2026',
    desc: `Pilih sampai lima provinsi untuk membandingkan UMP dari tahun ke tahun. Garis putus-putus adalah median dari provinsi yang punya data pada tahun itu: ${nMin} provinsi pada ${years[ns.indexOf(nMin)]} sampai ${nMax} pada ${years[ns.indexOf(nMax)]}, rinciannya di tabel data.`,
    controls, chart: { legend: legend(series.map((x) => ({ name: x.name, cls: x.cls, dash: x.dash }))) }, table: dt,
    source: ['Sumber: tabel BPS "Upah Minimum Regional/Propinsi" untuk 1997 sampai 2025 dan keputusan gubernur untuk 2026. ', split ? `Untuk 2026, ${split[1]} provinsi dari keputusan gubernur dan ${split[2]} dari tabel BPS, bukan keputusan. ` : 'Untuk 2026, sebagian provinsi dari tabel BPS, bukan keputusan gubernur. ', link('https://www.bps.go.id/id/statistics-table/2/MjIwIzI=/upah-minimum-regional-propinsi.html', 'Tabel BPS'), '.'],
    call: 'GET /v1/wages/ump/history',
  });
  const draw = () => lineChart(host, { series, label: growth ? 'Grafik garis kenaikan UMP per tahun' : 'Grafik garis UMP per tahun', xfmt: String, yfmt: growth ? (v) => `${v}%` : short, zero: growth, maxStep: 1, tipTitle: (x) => `Tahun ${x}`, tipValue: (v, se, x) => (growth ? pct(v, 1) : idr(v)) + (se.n ? ` (${se.n.get(x)} prov.)` : ''), left: growth ? 44 : 54 });
  draw(); watchResize(host, draw);
}

// ---------- 2. UMK ----------
async function renderUmk(root) {
  const provs = (await provinces()).filter((p) => UMK_PROVINCES.includes(p.code));
  const pc = state.get('up', '32'), items = (await api(`/v1/wilayah?level=kabupaten&parent_code=${pc}`))?.items ?? [];
  let rc = state.get('reg', pc === '32' ? '32.73' : items[0]?.code);
  if (!items.some((i) => i.code === rc)) rc = items[0]?.code;
  const d = rc ? await api(`/v1/wages/umk/history?regency_code=${rc}`) : null;
  const rows = d?.history ?? [];
  const name = items.find((i) => i.code === rc)?.name ?? rc;
  const controls = h('div', { class: 'controls' },
    field('Provinsi', select('up', provs.map((p) => [p.code, p.name]), pc, (v) => { state.set({ up: v, reg: null }); renderUmk(root); })),
    field('Kabupaten/kota', select('reg', items.map((i) => [i.code, i.name]), rc, (v) => { state.set({ reg: v }); renderUmk(root); })));
  const status = rows.length ? null : h('p', { class: 'ui-alert ui-alert-warn', role: 'status' }, 'UMK belum dimuat untuk wilayah ini. Cakupan: Jawa Barat 2023 sampai 2026, Jawa Tengah 2022 sampai 2026, Jawa Timur 2024 sampai 2026, dan beberapa wilayah Riau dan Bali untuk 2024.');
  const dt = dataTable([{ t: 'Tahun' }, { t: 'UMK', num: true }, { t: 'Keputusan' }], rows.map((r) => [String(r.year), idr(r.amount_idr), link(r.source_url, bpsLabel(r.source_instrument).slice(0, 80) + (bpsLabel(r.source_instrument).length > 80 ? '...' : ''))]), `UMK ${name}, rupiah per bulan`);
  const host = view(root, {
    title: 'Upah minimum kabupaten/kota (UMK)',
    desc: 'UMK satu kabupaten atau kota dari tahun ke tahun. Hanya tahun yang sudah dimuat dari keputusan gubernur yang muncul.',
    controls, status, chart: {}, table: dt,
    source: ['Sumber: keputusan gubernur tentang UMK tiap tahun; tautan setiap keputusan ada di tabel data.'],
    call: `GET /v1/wages/umk/history?regency_code=${rc ?? '32.73'}`,
  });
  const draw = () => lineChart(host, { series: [{ name: name ?? 'UMK', cls: 's0', pts: rows.map((r) => [r.year, r.amount_idr]) }], label: `Grafik garis UMK ${name}`, xfmt: String, yfmt: short, xticks: (a, b) => { const o = []; for (let y = a; y <= b; y++) o.push(y); return o; }, tipTitle: (x) => `${name}, ${x}`, tipValue: (v) => idr(v) });
  draw(); watchResize(host, draw);
}

// ---------- 3. food prices ----------
const FOOD_DEFAULT = ['31', '32', '35'];
async function renderFood(root) {
  const provs = await provinces();
  const com = await api('/v1/food-prices/commodities');
  const cc = state.get('c', 'beras'), codes = codeList(state.get('fp', FOOD_DEFAULT.join(',')));
  const res = await Promise.all(codes.map((c) => api(`/v1/food-prices/series?commodity=${cc}&province_code=${c}`)));
  const t = (period) => { const [y, m] = period.split('-').map(Number); return y + (m - 1) / 12; };
  const series = codes.map((c, i) => ({ name: provs.find((p) => p.code === c)?.name ?? c, cls: `s${i}`, pts: (res[i]?.series ?? []).map((r) => [t(r.period), r.price_idr_per_kg]), rows: res[i]?.series ?? [] }));
  const missing = codes.filter((c, i) => !res[i]);
  const cname = com.commodities.find((x) => x.code === cc)?.name_id ?? cc;
  const periods = [...new Set(series.flatMap((x) => x.rows.map((r) => r.period)))].sort();
  const controls = h('div', { class: 'controls' }, field('Komoditas', select('com', com.commodities.map((x) => [x.code, x.name_id]), cc, (v) => { state.set({ c: v }); renderFood(root); })),
    picker(provs, codes, (c) => { state.set({ fp: c.join(',') || 'none' }); renderFood(root); }, 'provinsi'));
  const status = missing.length ? h('p', { class: 'ui-alert ui-alert-warn', role: 'status' }, `Tidak ada data harga untuk ${missing.map((c) => provs.find((p) => p.code === c)?.name ?? c).join(', ')}.`) : null;
  const dt = dataTable([{ t: 'Bulan' }, ...series.map((x) => ({ t: x.name, num: true }))],
    periods.map((p) => [p, ...series.map((x) => { const r = x.rows.find((q) => q.period === p); return r ? `${idr(r.price_idr_per_kg)} (${r.observed_on})` : '-'; })]), `Harga ${cname} per bulan, Rp/kg, dengan tanggal pengamatan`);
  const host = view(root, {
    title: 'Harga pangan pokok per provinsi',
    desc: 'Harga pasar tradisional dari PIHPS Nasional, Bank Indonesia, dari Agustus 2017. Tiap titik adalah harga pada hari pertama bulan itu yang ada datanya (hari pengamatan), bukan rata-rata bulanan; bila hari pertama bulan itu kosong, yang dipakai adalah hari lain yang ada datanya. Tanggal pengamatan tertera di tooltip dan di tabel data.',
    controls, status, chart: { legend: legend(series.map((x) => ({ name: x.name, cls: x.cls }))) }, table: dt,
    source: ['Sumber: ', link(com.source_url, 'PIHPS Nasional, Bank Indonesia'), `. Satuan ${com.unit}.`],
    call: `GET /v1/food-prices/series?commodity=${cc}&province_code=${codes[0] ?? '31'}`,
  });
  const draw = () => lineChart(host, { series, label: `Grafik garis harga ${cname} per provinsi`, xfmt: (v) => String(Math.round(v)), yfmt: short, tipTitle: (x) => { const y = Math.floor(x + 1e-6), m = Math.round((x - y) * 12); return `${MONTHS[m]} ${y}`; }, tipValue: (v, se, x) => { const r = se.rows.find((q) => Math.abs(t(q.period) - x) < 1e-6); return `${idr(v)}${r ? ` (${r.observed_on})` : ''}`; } });
  draw(); watchResize(host, draw);
}

// ---------- 3b. inflation ----------
const INFL_DEFAULT = ['31', '32', '35'];
const INFL = { inflation_yoy: ['Tahunan (YoY)', 'Inflasi tahunan (year on year)', '%'], inflation_mom: ['Bulanan (MtM)', 'Inflasi bulanan (month to month)', '%'], cpi: ['IHK', 'Indeks Harga Konsumen, 2022=100', ''] };
async function renderInflation(root) {
  const provs = await provinces();
  const ind = INFL[state.get('i', 'inflation_yoy')] ? state.get('i', 'inflation_yoy') : 'inflation_yoy';
  const [btn, longName, suf] = INFL[ind];
  const codes = codeList(state.get('ip', INFL_DEFAULT.join(',')));
  const all = ['00', ...codes];
  const res = await Promise.all(all.map((c) => api(`/v1/stats/series?indicator=${ind}&region_code=${c}`)));
  const t = (period) => { const [y, m] = period.split('-').map(Number); return y + (m - 1) / 12; };
  const series = all.map((c, i) => ({ name: c === '00' ? 'Indonesia' : provs.find((p) => p.code === c)?.name ?? c, cls: c === '00' ? 'sm' : `s${i - 1}`, dash: c === '00', pts: (res[i]?.series ?? []).map((r) => [t(r.period), r.value]), rows: res[i]?.series ?? [] }));
  const periods = [...new Set(series.flatMap((x) => x.rows.map((r) => r.period)))].sort();
  const fmt = (v) => (ind === 'cpi' ? Number(v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : pct(v, 2));
  const controls = h('div', { class: 'controls' }, seg('Ukuran', Object.entries(INFL).map(([k, v]) => [k, v[0]]), ind, (v) => { state.set({ i: v }); renderInflation(root); }),
    picker(provs, codes, (c) => { state.set({ ip: c.join(',') || 'none' }); renderInflation(root); }, 'provinsi'));
  const dt = dataTable([{ t: 'Bulan' }, ...series.map((x) => ({ t: x.name, num: true }))], periods.slice().reverse().map((p) => [p, ...series.map((x) => { const r = x.rows.find((q) => q.period === p); return r ? fmt(r.value) : '-'; })]), `${longName}, per bulan`);
  const host = view(root, {
    title: 'Inflasi dan IHK per provinsi',
    desc: `${longName}, Januari 2024 sampai ${MONTHS[Number(periods.at(-1).slice(5)) - 1]} ${periods.at(-1).slice(0, 4)}. Garis putus-putus adalah angka nasional; pilih sampai lima provinsi untuk dibandingkan. Tahun dasar 2022=100.`,
    controls, chart: { legend: legend(series.map((x) => ({ name: x.name, cls: x.cls, dash: x.dash }))) }, table: dt,
    source: ['Sumber: Badan Pusat Statistik, tabel Inflasi dan IHK 38 provinsi (WebAPI, variabel 2262, 2263 dan 2261), dibaca 20 Oktober 2026. Diperbarui manual setiap bulan.'],
    call: `GET /v1/stats/series?indicator=${ind}&region_code=${codes[0] ?? '00'}`,
  });
  const draw = () => lineChart(host, { series, label: `Grafik garis ${longName.toLowerCase()} per provinsi`, xfmt: (v) => String(Math.round(v)), yfmt: (v) => (ind === 'cpi' ? String(v) : `${String(v).replace('.', ',')}${suf}`), zero: ind !== 'cpi', tipTitle: (x) => { const y = Math.floor(x + 1e-6), m = Math.round((x - y) * 12); return `${MONTHS[m]} ${y}`; }, tipValue: (v) => fmt(v) });
  draw(); watchResize(host, draw);
}

// ---------- 4. PPh 21 TER ----------
const terAll = () => api('/v1/tax/pph21-ter/brackets');
async function renderTer(root) {
  const cats = ['A', 'B', 'C'];
  const ter = await terAll();
  const all = cats.map((c) => ter.brackets.filter((r) => r.category === c).map((r) => ({ lower: r.lower_idr, upper: r.upper_idr, rate: r.rate_percent })));
  const xmax = Number(state.get('tx', '50000000')) || all[0].at(-1).lower * 1.1;
  const full = all[0].at(-1).lower * 1.1;
  const series = cats.map((c, i) => ({ name: `Kategori ${c}`, cls: `s${i}`, steps: all[i] }));
  const controls = h('div', { class: 'controls' }, seg('Rentang penghasilan', [['50000000', 'Sampai Rp 50 jt'], ['200000000', 'Sampai Rp 200 jt'], ['0', 'Semua tingkat']], String(Number(state.get('tx', '50000000'))), (v) => { state.set({ tx: v }); renderTer(root); }));
  const maxLen = Math.max(...all.map((a) => a.length));
  const cell = (r) => (r ? `${idr(r.lower)} sampai ${r.upper == null ? 'ke atas' : idr(r.upper)}: ${pct(r.rate, 2)}` : '-');
  const dt = dataTable([{ t: 'Lapisan' }, ...cats.map((c) => ({ t: `Kategori ${c}` }))], Array.from({ length: maxLen }, (_, i) => [String(i + 1), ...all.map((x) => cell(x[i]))]), 'Tarif efektif bulanan PPh 21 per lapisan penghasilan');
  const host = view(root, {
    title: 'Tarif efektif bulanan PPh 21 (TER)',
    desc: 'Tarif efektif rata-rata yang dipotong tiap bulan menurut penghasilan bruto bulanan, untuk kategori TER A, B dan C. Tarifnya naik per lapisan, bukan mulus.',
    controls, chart: { legend: legend(series.map((x) => ({ name: x.name, cls: x.cls }))) }, table: dt,
    source: ['Sumber: ', link(ter.source_url, 'PP 58 Tahun 2023, Lampiran A, B dan C'), '.'],
    call: 'GET /v1/tax/pph21-ter/brackets',
  });
  const draw = () => stepChart(host, { series, xmax: xmax || full, label: 'Grafik tangga tarif efektif PPh 21 menurut penghasilan bruto bulanan' });
  draw(); watchResize(host, draw);
}

// ---------- 5. BPJS ----------
async function renderBpjs(root) {
  const d = await api('/v1/bpjs-rates');
  const risk = state.get('jk', 'sangat_rendah');
  const get = (prog, payer, rl = null) => d.rates.find((r) => r.program === prog && r.payer === payer && r.risk_level === rl)?.rate_percent;
  const RISK = ['sangat_rendah', 'rendah', 'sedang', 'tinggi', 'sangat_tinggi'];
  const RL = { sangat_rendah: 'sangat rendah', rendah: 'rendah', sedang: 'sedang', tinggi: 'tinggi', sangat_tinggi: 'sangat tinggi' };
  const E = 's0', W_ = 's1';
  const prog = [['JHT', 'Jaminan Hari Tua (JHT)', get('JHT', 'employer'), get('JHT', 'worker')], ['JP', 'Jaminan Pensiun (JP)', get('JP', 'employer'), get('JP', 'worker')],
    ['JKK', `Jaminan Kecelakaan Kerja (JKK), risiko ${RL[risk]}`, get('JKK', 'employer', risk), 0], ['JKM', 'Jaminan Kematian (JKM)', get('JKM', 'employer'), 0], ['JKN', 'Kesehatan (JKN)', get('JKN', 'employer'), get('JKN', 'worker')]];
  const rows = prog.map(([k, label, e, w]) => ({ label, segs: [{ v: e ?? 0, cls: E, name: 'Pemberi kerja' }, ...(w ? [{ v: w, cls: W_, name: 'Pekerja' }] : [])], total: (e ?? 0) + (w ?? 0), note: w ? null : 'Ditanggung pemberi kerja seluruhnya.' }));
  const controls = h('div', { class: 'controls' }, field('Kelompok risiko JKK', select('jk', RISK.map((r) => [r, RL[r]]), risk, (v) => { state.set({ jk: v }); renderBpjs(root); })));
  const dt = dataTable([{ t: 'Program' }, { t: 'Pemberi kerja', num: true }, { t: 'Pekerja', num: true }, { t: 'Total', num: true }, { t: 'Dasar hukum' }],
    prog.map(([k, label, e, w]) => { const r = d.rates.find((x) => x.program === k && x.payer === 'employer' && (k !== 'JKK' || x.risk_level === risk)); return [label, pct(e ?? 0, 2), pct(w ?? 0, 2), pct((e ?? 0) + (w ?? 0), 2), link(r.source_url, r.source_instrument.split(',')[0].split(' tentang')[0])]; }), 'Iuran BPJS, persen dari upah bulanan');
  const host = view(root, {
    title: 'Iuran BPJS: porsi pemberi kerja dan pekerja',
    desc: 'Persentase upah bulanan per program. Iuran JKP (0,36%) dibayar pemerintah dan rekomposisi iuran, bukan pemberi kerja atau pekerja, jadi tidak ada di grafik. JKK dibayar pemberi kerja menurut kelompok risiko; angka di atas adalah tingkat yang dipilih.',
    controls, chart: { legend: legend([{ name: 'Pemberi kerja', cls: E }, { name: 'Pekerja', cls: W_ }]) }, table: dt,
    source: ['Sumber: PP 46/2015 (JHT), PP 45/2015 (JP), PP 6/2025 (JKK), PP 44/2015 (JKM) dan Perpres 64/2020 (JKN); setiap dasar hukum tertaut di tabel data.'],
    call: 'GET /v1/bpjs-rates',
  });
  const draw = () => barChart(host, { rows, label: 'Grafik batang bertumpuk porsi iuran BPJS pemberi kerja dan pekerja', segFmt: (v) => pct(v, 2), totalFmt: (v) => pct(v, 2) });
  draw(); watchResize(host, draw);
}

// ---------- 6. holidays ----------
async function renderHolidays(root) {
  const year = state.get('y', '2026'), d = await api(`/v1/holidays?year=${year}`);
  const byDate = new Map((d?.holidays ?? []).map((x) => [x.date, x]));
  const controls = h('div', { class: 'controls' }, seg('Tahun', [['2026', '2026'], ['2027', '2027']], year, (v) => { state.set({ y: v }); renderHolidays(root); }));
  const nat = (d?.holidays ?? []).filter((x) => x.type === 'libur_nasional').length;
  const dt = dataTable([{ t: 'Tanggal' }, { t: 'Nama' }, { t: 'Jenis' }], (d?.holidays ?? []).map((x) => [x.date, x.name, x.type === 'libur_nasional' ? 'Libur nasional' : 'Cuti bersama']), `Hari libur dan cuti bersama ${year}`);
  const host = view(root, {
    title: `Kalender libur nasional dan cuti bersama ${year}`,
    desc: `${nat} hari libur nasional dan ${(d?.holidays.length ?? 0) - nat} hari cuti bersama menurut SKB 3 Menteri. Hari libur dan cuti ditandai dengan bentuk dan warna sekaligus.`,
    controls, chart: { legend: h('ul', { class: 'legend', 'aria-label': 'Legenda' }, h('li', {}, h('i', { class: 'sw cal-nat' }), 'Libur nasional'), h('li', {}, h('i', { class: 'sw cal-cuti' }), 'Cuti bersama'), h('li', {}, h('i', { class: 'sw cal-wk' }), 'Akhir pekan')) }, table: dt,
    source: ['Sumber: ', d ? link(d.source_url, `SKB 3 Menteri tentang hari libur nasional dan cuti bersama ${year}`) : 'SKB 3 Menteri', '.'],
    call: `GET /v1/holidays?year=${year}`,
  });
  const tip = host.parentElement.querySelector('.tip');
  const grid = h('div', { class: 'cal' });
  for (let m = 0; m < 12; m++) {
    const first = new Date(Date.UTC(+year, m, 1)), days = new Date(Date.UTC(+year, m + 1, 0)).getUTCDate(), lead = (first.getUTCDay() + 6) % 7;
    const cells = [...['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((w) => h('span', { class: 'cal-h' }, w)), ...Array.from({ length: lead }, () => h('span', { class: 'cal-x' }))];
    for (let day = 1; day <= days; day++) {
      const iso = `${year}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`, ho = byDate.get(iso), wk = (lead + day - 1) % 7 >= 5;
      if (!ho) { cells.push(h('span', { class: `cal-d${wk ? ' wk' : ''}`, 'aria-hidden': 'true' }, day)); continue; }
      const b = h('button', { type: 'button', class: `cal-d ${ho.type === 'libur_nasional' ? 'nat' : 'cuti'}`, 'aria-label': `${day} ${MONTHS[m]} ${year}: ${ho.name}, ${ho.type === 'libur_nasional' ? 'libur nasional' : 'cuti bersama'}` }, day);
      const show = () => {
        tip.replaceChildren(h('strong', {}, `${day} ${MONTHS[m]} ${year}`), h('div', {}, ho.name), h('div', { class: 'tip-note' }, ho.type === 'libur_nasional' ? 'Libur nasional' : 'Cuti bersama'));
        tip.hidden = false;
        const hb = host.getBoundingClientRect(), r = b.getBoundingClientRect(), w = tip.offsetWidth;
        tip.style.left = `${Math.max(4, Math.min(r.left - hb.left, hb.width - w - 4))}px`; tip.style.top = `${r.bottom - hb.top + 6}px`;
      };
      b.addEventListener('pointerenter', show); b.addEventListener('click', show); b.addEventListener('focus', show);
      b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') tip.hidden = true; }); b.addEventListener('blur', () => { tip.hidden = true; });
      cells.push(b);
    }
    grid.append(h('section', { class: 'cal-m', 'aria-label': `${MONTHS[m]} ${year}` }, h('h3', {}, MON3[m]), h('div', { class: 'cal-g' }, cells)));
  }
  host.append(grid);
}

// ---------- 7. fuel and passport fees ----------
async function renderFees(root) {
  const which = state.get('f', 'bbm');
  const controls = h('div', { class: 'controls' }, seg('Jenis biaya', [['bbm', 'Harga BBM'], ['paspor', 'Paspor'], ['visa', 'Visa kunjungan']], which, (v) => { state.set({ f: v }); renderFees(root); }));
  let rows, dt, title, desc, source, call, unit;
  if (which === 'bbm') {
    const d = await api('/v1/fuel-prices'), list = d.fuel_prices;
    rows = list.map((r) => ({ label: r.fuel_name, segs: [{ v: r.price_idr_per_litre, cls: 's0', name: 'Harga per liter' }], total: r.price_idr_per_litre, note: `Berlaku sejak ${r.effective_date}; sudah termasuk ${r.taxes_included}.` }));
    dt = dataTable([{ t: 'BBM' }, { t: 'Harga per liter', num: true }, { t: 'Berlaku sejak' }], list.map((r) => [r.fuel_name, idr(r.price_idr_per_litre), r.effective_date]), 'Harga eceran BBM bersubsidi dan penugasan');
    title = 'Harga eceran BBM bersubsidi dan penugasan'; desc = 'Harga per liter minyak tanah, solar dan RON 90 menurut Kepmen ESDM 218.K/MG.01/MEM.M/2022. BBM nonsubsidi tidak termasuk.';
    source = ['Sumber: ', link(list[0].source_url, 'Kepmen ESDM 218.K/MG.01/MEM.M/2022'), '.']; call = 'GET /v1/fuel-prices'; unit = 'per liter';
  } else {
    const d = await api(`/v1/passport-fees?category=${which === 'paspor' ? 'passport' : 'visa'}`), list = d.fees;
    rows = list.map((r) => ({ label: r.item.replace('Paspor Biasa ', '').replace('masa berlaku paling lama', 'maks.').replace('Visa Kunjungan Beberapa Kali Perjalanan paling lama', 'Beberapa kali jalan, maks.').replace('Visa Kunjungan paling lama', 'Satu kali jalan, maks.'), segs: [{ v: r.amount_idr, cls: 's0', name: 'Biaya PNBP' }], total: r.amount_idr, note: `${r.item}. ${r.unit}.` }));
    dt = dataTable([{ t: 'Layanan' }, { t: 'Biaya', num: true }, { t: 'Satuan' }], list.map((r) => [r.item, idr(r.amount_idr), r.unit]), which === 'paspor' ? 'Biaya paspor' : 'Biaya visa kunjungan');
    title = which === 'paspor' ? 'Biaya paspor' : 'Biaya visa kunjungan'; desc = 'Penerimaan negara bukan pajak (PNBP) Imigrasi, hanya biaya pemerintah, tanpa biaya agen atau jasa lain.';
    source = ['Sumber: ', link(list[0].source_url, 'PP 45 Tahun 2024, Lampiran III'), '.']; call = `GET /v1/passport-fees?category=${which === 'paspor' ? 'passport' : 'visa'}`;
  }
  const host = view(root, { title, desc, controls, chart: {}, table: dt, source, call });
  const draw = () => barChart(host, { rows, label: `Grafik batang ${title}`, segFmt: (v) => idr(v), totalFmt: (v) => (v >= 1e6 ? `${String(+(v / 1e6).toFixed(2)).replace('.', ',')} jt` : `${v.toLocaleString('id-ID')}`) });
  draw(); watchResize(host, draw);
}

// ---------- shell ----------
const DATASETS = [['ump', 'UMP', renderUmp], ['umk', 'UMK', renderUmk], ['pangan', 'Harga pangan', renderFood], ['inflasi', 'Inflasi', renderInflation], ['ter', 'PPh 21 TER', renderTer], ['bpjs', 'BPJS', renderBpjs], ['libur', 'Hari libur', renderHolidays], ['biaya', 'BBM dan paspor', renderFees]];
let ro, roTimer;
function watchResize(host, draw) {
  ro?.disconnect();
  let w = host.clientWidth;
  ro = new ResizeObserver(() => { if (host.clientWidth === w) return; w = host.clientWidth; clearTimeout(roTimer); roTimer = setTimeout(draw, 120); });
  ro.observe(host);
}
async function show() {
  const key = state.get('d', 'ump'), cur = DATASETS.find((x) => x[0] === key) ?? DATASETS[0];
  document.querySelectorAll('#switcher button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === cur[0])));
  const root = $('panel'); root.setAttribute('aria-busy', 'true');
  try { await cur[2](root); } catch (e) { root.replaceChildren(h('p', { class: 'ui-alert ui-alert-bad', role: 'alert' }, 'Data tidak bisa dimuat. Muat ulang halaman, atau coba lagi nanti.')); }
  root.removeAttribute('aria-busy');
  document.title = `Grafik ${cur[1]} | Refnusa`;
}
function init() {
  const sw = $('switcher');
  for (const [k, label] of DATASETS) {
    const b = h('button', { type: 'button', 'data-k': k, 'aria-pressed': 'false' }, label);
    b.addEventListener('click', () => { history.replaceState(null, '', `#d=${k}`); show(); });
    sw.append(b);
  }
  window.addEventListener('hashchange', show);
  show();
}
init();

// Calculator pages (gaji bersih, PPh 21, BPJS). No library, no inline script (CSP script-src 'self').
// All arithmetic is in calc.js; this file reads the form, calls it and draws the result. The rows
// it computes from come from /calc-data.json, written by the site build from the same database
// the REST route reads.
import { calcNetSalary, calcBpjs, calcPph21, CalcError } from './calc.js';

const $ = (id) => document.getElementById(id);
const page = document.body.dataset.page;
const nf = new Intl.NumberFormat('id-ID');
const rp = (v) => `${v < 0 ? '−' : ''}Rp${nf.format(Math.abs(v))}`;
const pc = (v) => `${nf.format(v)}%`;
const digits = (s) => (/\d/.test(s ?? '') ? Number(String(s).replace(/\D/g, '')) : null);
const dateId = (d) => (d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else e.setAttribute(k, v); }
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}

/* ---------- legal basis ---------- */
const ABBR = [['Peraturan Pemerintah Nomor', 'PP'], ['Peraturan Presiden Nomor', 'Perpres'], ['Peraturan Menteri Keuangan Nomor', 'PMK']];
function shortName(inst) {
  let s = inst.split(' tentang ')[0];
  for (const [a, b] of ABBR) s = s.replace(a, b);
  return s.replace(/ Tahun (\d{4})$/, '/$1');
}
function law(inst, url, extra) {
  const rest = inst.split(' tentang ').slice(1).join(' tentang ');
  const where = extra ?? (/, (Pasal [^;]*)/.exec(rest)?.[1] ?? /(Lampiran [^(]*)/.exec(rest)?.[1]?.trim() ?? '');
  return h('div', { class: 'law' }, h('a', { href: url, rel: 'noopener' }, shortName(inst)), where ? h('span', {}, where) : null);
}
const lawOf = (o, extra) => law(o.source_instrument, o.source_url, extra);

/* ---------- result card: big figure, stacked bar, legend ---------- */
const pc1 = (v) => `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(v)}%`;
// parts: [{ cls: 'c1', name, v }]; zero and negative parts are left out of the bar but still listed. Widths are flex-grow set through CSSOM (CSP allows it).
function stack(parts, label) {
  const shown = parts.filter((p) => p.v > 0);
  const total = shown.reduce((a, p) => a + p.v, 0) || 1;
  const bar = h('div', { class: 'stack-bar', role: 'img', 'aria-label': label });
  for (const p of shown) { const s = h('span', { class: `seg-${p.cls}` }); s.style.flexGrow = String(p.v); bar.append(s); }
  const list = h('ul', { class: 'stack-legend' }, ...parts.map((p) => h('li', {}, h('i', { class: `sw seg-${p.cls}` }), h('span', { class: 'sl-name' }, p.name), h('span', { class: 'sl-pct' }, p.v > 0 ? pc1((p.v / total) * 100) : ''), h('b', {}, rp(p.v)))));
  return h('div', { class: 'stack' }, bar, list);
}
function resultCard({ label, figure, note, sideLabel, parts, barLabel, stats }) {
  return h('div', { class: 'ui-card calc-result' },
    h('div', { class: 'cr-main' }, h('span', { class: 'label' }, label), h('span', { class: 'ui-figure' }, figure), h('span', { class: 'ui-figure-note' }, note)),
    h('div', { class: 'cr-side' }, h('span', { class: 'label' }, sideLabel), stack(parts, barLabel)),
    stats?.length ? h('dl', { class: 'cr-stats' }, ...stats.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))) : null);
}

/* ---------- table helpers ---------- */
const HEAD = ['Komponen', 'Dasar', 'Tarif', 'Jumlah', 'Dasar hukum'];
function table(cls = '') {
  const t = h('table', { class: `calc-table ${cls}`.trim() });
  t.append(h('thead', {}, h('tr', {}, ...HEAD.map((x, i) => h('th', i === 3 || i === 1 || i === 2 ? { class: 'num', scope: 'col' } : { scope: 'col' }, x)))));
  t.append(h('tbody'));
  return t;
}
function group(t, text) { t.tBodies[0].append(h('tr', { class: 'group' }, h('td', { colspan: '5', class: 'nolabel' }, text))); }
function row(t, cls, label, base, rate, amount, lawNode) {
  const cells = [[label, 'Komponen', ''], [base, 'Dasar', 'num'], [rate, 'Tarif', 'num'], [amount, 'Jumlah', 'num'], [lawNode, 'Dasar hukum', '']];
  t.tBodies[0].append(h('tr', { class: cls }, ...cells.map(([c, l, k]) => {
    const td = h('td', { 'data-label': l, class: [k, c === '' || c === null ? 'nolabel' : ''].join(' ').trim() });
    if (c !== null && c !== '') td.append(c);
    return td;
  })));
}
const basis = (l) => (l.capped ? `${rp(l.base_idr)} (batas)` : rp(l.base_idr));
function bpjsRows(t, lines, sign) {
  for (const l of lines) row(t, '', l.label, basis(l), pc(l.rate_percent), rp(sign * l.amount_idr), lawOf(l));
}

/* ---------- PPh 21 detail ---------- */
function mini(rows) {
  const t = h('table', { class: 'calc-table mini' });
  const tb = h('tbody');
  for (const [k, v, l] of rows) {
    tb.append(h('tr', {}, h('td', { 'data-label': 'Langkah' }, k), h('td', { class: 'num', 'data-label': 'Nilai' }, v), h('td', { 'data-label': 'Dasar hukum', class: l ? '' : 'nolabel' }, l ?? '')));
  }
  t.append(tb);
  return t;
}
function pphDetail(p, ptkp) {
  const box = h('div');
  const lo = rp(p.ter_bracket.lower_idr);
  const hi = p.ter_bracket.upper_idr === null ? 'ke atas' : `sampai ${rp(p.ter_bracket.upper_idr)}`;
  box.append(h('h2', { class: 'calc-h' }, 'Hitungan PPh 21'));
  box.append(mini([
    ['Penghasilan bruto sebulan', rp(p.taxable_gross_idr), null],
    [`Kategori TER untuk ${ptkp}`, p.ter_category, lawOf(p, 'Pasal 2 ayat (4)')],
    ['Lapisan tabel', `${lo} ${hi}`, lawOf(p)],
    ['Tarif efektif bulanan', pc(p.ter_rate_percent), null],
    ['PPh 21 Januari sampai November, per bulan', rp(p.ter_tax_idr), null]
  ]));
  const d = p.december;
  if (d) {
    const dl = law(d.source_instrument, d.source_url);
    const rows = [
      ['Penghasilan bruto setahun (12 bulan)', rp(d.annual_gross_idr), null],
      ['Biaya jabatan (5% dari bruto, paling banyak Rp6.000.000 setahun)', `−${rp(d.biaya_jabatan_idr)}`, dl],
      ['Iuran JHT dan JP pekerja setahun', `−${rp(d.pension_contribution_idr)}`, null],
      ['Penghasilan neto setahun', rp(d.net_income_idr), null],
      [`PTKP ${ptkp}`, `−${rp(d.ptkp_idr)}`, law(d.ptkp_source_instrument, d.ptkp_source_url)],
      ['Penghasilan kena pajak (dibulatkan ke bawah ribuan)', rp(d.pkp_idr), null],
      ...d.layers.map((l) => [`${pc(l.rate_percent)} dari ${rp(l.base_idr)}`, rp(l.amount_idr), dl]),
      ['PPh 21 setahun', rp(d.annual_tax_idr), null],
      ['Sudah dipotong Januari sampai November (11 kali)', `−${rp(d.paid_jan_nov_idr)}`, null],
      ['PPh 21 Desember', rp(d.december_tax_idr), null]
    ];
    box.append(h('h2', { class: 'calc-h' }, 'Hitung ulang Desember'));
    box.append(mini(rows));
  }
  return box;
}

const WARN = {
  december_overpaid: 'Hasil Desember negatif: potongan Januari sampai November lebih besar dari pajak setahun. Selisihnya lebih potong, yang dikembalikan atau diperhitungkan oleh pemberi kerja.'
};
const EXPLAIN_MONTH = h('details', { class: 'explain' }, h('summary', {}, 'Apa beda bulan biasa dan Desember?'),
  h('p', {}, 'Januari sampai November pajak dihitung dengan tarif efektif bulanan (TER): penghasilan bruto sebulan dikali tarif dari tabel, sesuai kategori PTKP. Tidak ada pengurang lain yang perlu dihitung.'),
  h('p', {}, 'Desember pemberi kerja menghitung ulang pajak untuk satu tahun penuh memakai tarif Pasal 17 (5% sampai 35%) setelah biaya jabatan, iuran pensiun dan PTKP. Pajak Desember adalah pajak setahun dikurangi yang sudah dipotong Januari sampai November. Jadi total setahun sama seperti hitungan tarif biasa.'));

function notices(warnings) { return warnings.map((w) => h('p', { class: 'ui-alert ui-alert-warn' }, WARN[w])); }
const disclaimer = () => h('p', { class: 'ui-alert disclaimer' }, 'Perkiraan berdasarkan aturan yang berlaku; slip gaji resmi dari pemberi kerja yang menentukan.');

/* ---------- renderers ---------- */
function renderSalary(r, umk) {
  const out = h('div');
  out.append(...notices(r.warnings));
  out.append(resultCard({
    label: 'Gaji bersih, per bulan', figure: rp(r.take_home_idr),
    note: `Dari gaji bruto ${rp(r.gross_idr)}${r.pph21.method === 'december' ? ', pajak Desember' : ''}.`,
    sideLabel: 'Ke mana uangnya', barLabel: 'Pembagian biaya total pemberi kerja: gaji bersih, iuran BPJS pekerja, PPh 21 dan iuran pemberi kerja',
    parts: [
      { cls: 'c1', name: 'Gaji bersih', v: r.take_home_idr },
      { cls: 'c2', name: 'Iuran BPJS pekerja', v: r.worker_deductions_total_idr },
      { cls: 'c3', name: 'PPh 21', v: r.pph21.amount_idr },
      { cls: 'c4', name: 'Iuran pemberi kerja', v: r.employer_contributions_total_idr }
    ],
    stats: [['Total potongan pekerja', rp(r.worker_deductions_total_idr + r.pph21.amount_idr)], ['Biaya total pemberi kerja', rp(r.employer_total_cost_idr)]]
  }));
  const t = table();
  group(t, 'Penghasilan');
  row(t, '', umk ? `Gaji bruto sebulan (UMK ${umk.regency_name} ${umk.year})` : 'Gaji bruto sebulan', '', '', rp(r.gross_idr), umk ? lawOf(umk) : '');
  group(t, 'Potongan dari gaji pekerja');
  bpjsRows(t, r.worker_deductions, -1);
  const p = r.pph21;
  const dec = p.method === 'december';
  row(t, '', dec ? 'PPh 21 Desember (hitung ulang setahun)' : `PPh 21 (TER kategori ${p.ter_category})`, dec ? '' : rp(p.taxable_gross_idr), dec ? '' : pc(p.ter_rate_percent), rp(-p.amount_idr),
    dec ? law(p.december.source_instrument, p.december.source_url) : lawOf(p));
  row(t, 'total', 'Total potongan', '', '', rp(-(r.worker_deductions_total_idr + p.amount_idr)), '');
  row(t, 'final', 'Gaji bersih diterima', '', '', rp(r.take_home_idr), '');
  group(t, 'Dibayar pemberi kerja, di luar gaji');
  bpjsRows(t, r.employer_contributions, 1);
  row(t, 'total', 'Total iuran pemberi kerja', '', '', rp(r.employer_contributions_total_idr), '');
  row(t, 'total', 'Biaya total pemberi kerja (gaji bruto + iuran)', '', '', rp(r.employer_total_cost_idr), '');
  out.append(h('h2', { class: 'calc-h' }, 'Rincian'), t, pphDetail(p, r.ptkp));
  out.append(h('h2', { class: 'calc-h' }, 'Asumsi'), h('ul', { class: 'assumptions' }, ...r.assumptions.map((a) => h('li', {}, a))));
  out.append(EXPLAIN_MONTH, disclaimer());
  return out;
}

function renderPph(p, ptkp) {
  const out = h('div');
  out.append(...notices(p.warnings));
  out.append(resultCard({
    label: p.method === 'december' ? 'PPh 21 Desember' : 'PPh 21 sebulan', figure: rp(p.amount_idr),
    note: p.method === 'december' ? 'Hasil hitung ulang setahun, dikurangi yang sudah dipotong Januari sampai November.' : `Tarif efektif bulanan ${pc(p.ter_rate_percent)}, kategori ${p.ter_category}.`,
    sideLabel: 'Bagian dari penghasilan bruto', barLabel: 'PPh 21 dibandingkan penghasilan bruto sebulan setelah pajak',
    parts: [{ cls: 'c1', name: 'Setelah PPh 21', v: p.taxable_gross_idr - Math.max(0, p.amount_idr) }, { cls: 'c3', name: 'PPh 21', v: p.amount_idr }],
    stats: [['Penghasilan bruto sebulan', rp(p.taxable_gross_idr)], ['Tarif efektif bulanan', `${pc(p.ter_rate_percent)} (${p.ter_category})`]]
  }));
  out.append(pphDetail(p, ptkp), EXPLAIN_MONTH, disclaimer());
  return out;
}

function renderBpjs(b) {
  const out = h('div');
  out.append(...notices(b.warnings));
  out.append(resultCard({
    label: 'Dipotong dari gaji pekerja, per bulan', figure: rp(b.worker_deductions_total_idr),
    note: `Pemberi kerja membayar ${rp(b.employer_contributions_total_idr)} di luar gaji.`,
    sideLabel: 'Pekerja dan pemberi kerja', barLabel: 'Pembagian iuran BPJS antara pekerja dan pemberi kerja',
    parts: [{ cls: 'c1', name: 'Pekerja', v: b.worker_deductions_total_idr }, { cls: 'c4', name: 'Pemberi kerja', v: b.employer_contributions_total_idr }],
    stats: [['Total iuran', rp(b.worker_deductions_total_idr + b.employer_contributions_total_idr)]]
  }));
  const t = table();
  group(t, 'Potongan dari gaji pekerja');
  bpjsRows(t, b.worker_deductions, 1);
  row(t, 'total', 'Total potongan pekerja', '', '', rp(b.worker_deductions_total_idr), '');
  group(t, 'Dibayar pemberi kerja');
  bpjsRows(t, b.employer_contributions, 1);
  row(t, 'total', 'Total iuran pemberi kerja', '', '', rp(b.employer_contributions_total_idr), '');
  out.append(h('h2', { class: 'calc-h' }, 'Rincian'), t);
  out.append(h('p', { class: 'explain' }, 'Jaminan Kehilangan Pekerjaan (JKP) tidak ditagihkan kepada pekerja dan tidak ada di tabel ini: iurannya bersumber dari pemerintah pusat dan rekomposisi iuran JKK (PP 6/2025). Batas upah JKP Rp5.000.000 tidak memengaruhi potongan di atas.'), disclaimer());
  return out;
}

/* ---------- wiring ---------- */
let data = null;
function inputs() {
  const v = (id) => $(id)?.value ?? '';
  const chk = (id) => $(id)?.checked !== false;
  const umkMode = page === 'gaji' && document.querySelector('input[name="mode"]:checked')?.value === 'umk';
  return { umkMode, gross: umkMode ? null : digits(v('gross')), ptkp: v('ptkp'), jkk_band: v('jkk'), jp: chk('jp'), jkn: chk('jkn'), jkn_employer_taxable: chk('jkn-tax'), jp_cap: digits(v('jpcap')), month: v('month') || 'monthly', pension: digits(v('pension')) ?? 0, regency: v('regency') };
}

function refresh() {
  const out = $('result');
  if (!data) return;
  const i = inputs();
  let umk = null;
  let gross = i.gross;
  if (i.umkMode) {
    umk = data.umk.find((u) => u.regency_code === i.regency) ?? null;
    gross = umk ? umk.amount_idr : null;
    $('umk-note').replaceChildren(umk ? h('span', {}, `UMK ${umk.year}: ${rp(umk.amount_idr)}, `, law(umk.source_instrument, umk.source_url)) : 'Pilih provinsi dan kabupaten/kota.');
  }
  if (gross === null) { out.replaceChildren(h('p', { class: 'ui-alert' }, i.umkMode ? 'Pilih kabupaten/kota untuk memakai UMK-nya.' : 'Isi angka untuk melihat hitungannya.')); return; }
  try {
    if (page === 'gaji') out.replaceChildren(renderSalary(calcNetSalary({ gross, ptkp: i.ptkp, jkk_band: i.jkk_band, jp: i.jp, jkn: i.jkn, jp_cap: i.jp_cap ?? undefined, month: i.month, jkn_employer_taxable: i.jkn_employer_taxable }, data), umk));
    else if (page === 'pph21') out.replaceChildren(renderPph(calcPph21({ bruto: gross, ptkp: i.ptkp, month: i.month, pension: i.pension }, data), i.ptkp));
    else out.replaceChildren(renderBpjs(calcBpjs({ gross, jkk_band: i.jkk_band, jp: i.jp, jkn: i.jkn, jp_cap: i.jp_cap ?? undefined }, data)));
  } catch (e) {
    if (!(e instanceof CalcError)) throw e;
    out.replaceChildren(h('p', { class: 'ui-alert ui-alert-warn' }, e.message));
  }
}

function setupUmk() {
  const prov = $('prov');
  if (!prov) return;
  const seen = new Map();
  for (const u of data.umk) if (!seen.has(u.province_code)) seen.set(u.province_code, u.province_name);
  prov.append(h('option', { value: '' }, 'Pilih provinsi'));
  for (const [code, name] of seen) prov.append(h('option', { value: code }, name));
  prov.addEventListener('change', () => {
    const reg = $('regency');
    reg.replaceChildren(h('option', { value: '' }, 'Pilih kabupaten/kota'));
    for (const u of data.umk.filter((x) => x.province_code === prov.value)) reg.append(h('option', { value: u.regency_code }, u.regency_name));
    reg.disabled = !prov.value;
    refresh();
  });
  const sync = () => {
    const on = document.querySelector('input[name="mode"]:checked').value === 'umk';
    $('gross').disabled = on; prov.disabled = !on; if (!on) $('regency').disabled = true; else $('regency').disabled = !prov.value;
    $('umk-box').hidden = !on;
    refresh();
  };
  for (const r of document.querySelectorAll('input[name="mode"]')) r.addEventListener('change', sync);
  sync();
}

async function start() {
  const form = document.querySelector('.calc-form');
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);
  const g = $('gross');
  g?.addEventListener('blur', () => { const n = digits(g.value); if (n !== null) g.value = nf.format(n); });
  try {
    const r = await fetch('/calc-data.json');
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    data = { ter: d.ter, ptkp: d.ptkp, bpjs: d.bpjs, umk: d.umk };
  } catch {
    $('result').replaceChildren(h('p', { class: 'ui-alert ui-alert-warn' }, 'Data tarif tidak dapat dimuat saat ini. Muat ulang halaman sebentar lagi.'));
    return;
  }
  setupUmk();
  refresh();
}
start();

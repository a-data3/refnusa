// Catalogue family: /data/ (status table), /data/<slug>/ (one page per dataset), the CSV, JSON and XLSX downloads and /changelog.xml.
// Called by build-site.mjs as build({ db, origin, out, today }) after the database is read; returns the sitemap group { data: [...] }.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, dateId, MONTHS, pageHtml, orgLd, REFNUSA_ORG, originOf, licenceOf } from './shell.mjs';
import { xlsx } from './xlsx.mjs';
import { STORIES } from './build-stories.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const CADENCE = { daily: 'Harian', weekly: 'Mingguan', monthly: 'Bulanan', yearly: 'Tahunan', on_issue: 'Saat aturan atau sumber berubah', static: 'Tetap sampai aturan berubah', computed: 'Dihitung saat diminta' };
const MIME = { csv: 'text/csv', json: 'application/json', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
// One real request per dataset, shown on its page (same calls as the API reference examples).
const API = {
  holidays: '/v1/holidays?year=2026', wages_ump: '/v1/wages/ump?year=2026&province_code=31', wages_umk: '/v1/wages/umk?year=2026&regency_code=32.73',
  wilayah: '/v1/wilayah?parent_code=31', postal_codes: '/v1/postal-codes/reverse?code=10150', tax_pph21_ter: '/v1/tax/pph21-ter/brackets?category=A',
  tax_ptkp: '/v1/tax/ptkp?status=K/1', prayer_times: '/v1/prayer-times?city_code=31.71&date=2026-10-01', plate_prefixes: '/v1/datasets',
  bank_codes: '/v1/bank-codes?code=014', fuel_prices: '/v1/fuel-prices?fuel=gas_oil', passport_fees: '/v1/passport-fees?category=passport',
  kbli: '/v1/kbli/62019', tax_rates: '/v1/tax-rates?category=ppn', ojol_tariffs: '/v1/ojol-tariffs?zone_code=zona_2', zakat: '/v1/zakat?category=fitrah',
  het_prices: '/v1/het-prices?commodity=beras_medium&region=Kalimantan', food_prices: '/v1/food-prices/latest?commodity=beras&province_code=31',
  bpjs_rates: '/v1/bpjs-rates?program=JKK', stats: '/v1/stats/values?indicator=unemployment_rate&period=2025-08',
  faostat_idn: '/v1/faostat/indonesia?series=undernourishment_pct'
};

const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const stale = (e, today) => e.needs_check || days(e.last_checked, today) > e.max_age_days || Boolean(e.next_expected && today > e.next_expected);
const ago = (n) => (n <= 0 ? 'dicek hari ini' : `dicek ${n} hari lalu`);
const fmt = (v) => (v.length === 4 ? v : v.length === 7 ? `${MONTHS[Number(v.slice(5)) - 1]} ${v.slice(0, 4)}` : dateId(v));
const period = (e) => (!e.period_start ? 'Dihitung saat diminta, tanpa data tersimpan' : e.period_start === e.period_end ? fmt(e.period_start) : `${fmt(e.period_start)} sampai ${fmt(e.period_end)}`);
const size = (n) => (n >= 1e6 ? `${nf.format(n / 1e6)} MB` : `${nf.format(Math.max(n, 1) / 1e3)} KB`);
const sha10 = (s) => createHash('sha1').update(s).digest('hex').slice(0, 10);
const cut = (v, n) => { const s = String(v ?? ''); return s.length > n ? `${s.slice(0, n - 3)}...` : s; };
const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+@\t\r]/.test(s)) s = `'${s}`; // a spreadsheet would run it as a formula
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

// A table as columns, rows and constants: the "id" surrogate key goes, and a column that holds one value in every row moves to constants.
function tableData(db, table) {
  const all = db.prepare(`SELECT * FROM ${table}`).all();
  let columns = Object.keys(all[0] ?? {}).filter((c) => c !== 'id');
  const constants = {};
  if (all.length > 1) {
    for (const c of [...columns]) {
      if (all.every((r) => r[c] === all[0][c]) && all[0][c] !== null) { constants[c] = all[0][c]; columns = columns.filter((x) => x !== c); }
    }
  }
  return { columns, constants, rows: all.map((r) => columns.map((c) => r[c])), total: all.length };
}

export async function build({ db, origin, out, today }) {
  const catalog = JSON.parse(readFileSync(join(ROOT, 'data/catalog.json'), 'utf8'));
  const meta = JSON.parse(readFileSync(join(ROOT, 'data/food-prices.meta.json'), 'utf8'));
  const rows = db.prepare('SELECT * FROM datasets').all().map((r) => ({ ...r, needs_check: Boolean(catalog[r.dataset]?.needs_check) }));
  const changelog = db.prepare('SELECT dataset, source_instrument, effective_date, summary, summary_id, recorded_at FROM changelog ORDER BY recorded_at DESC, id DESC').all();
  const title = new Map(rows.map((r) => [r.dataset, r.title]));
  const slug = new Map(Object.entries(catalog).map(([id, e]) => [id, e.slug]));
  // A changelog entry can name a feature that is not a dataset (such as calc): it falls back to its id and the hub.
  const nameOf = (d) => title.get(d) ?? d;
  const pathOf = (d) => (slug.has(d) ? `/data/${slug.get(d)}/` : '/data/');
  const sitemap = [];
  const write = (path, text) => { const f = join(out, path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };
  const page = (path, p, lastmod) => { write(`${path}index.html`, pageHtml({ path, ...p }).replaceAll('__ORIGIN__', origin)); sitemap.push({ loc: `${origin}${path}`, lastmod }); };

  const tag = (e) => { const bad = stale(e, today); return `<span class="ui-tag${bad ? ' warn' : ''}" data-status data-checked="${e.last_checked}" data-max-age="${e.max_age_days}" data-next="${e.next_expected ?? ''}">${bad ? 'Perlu dicek' : 'Segar'}</span>`; };
  const age = (e) => `<span data-checked="${e.last_checked}">${ago(days(e.last_checked, today))}</span>`;
  const src = (e) => `<a href="${esc(e.source_url)}" rel="noopener">${esc(e.source_label)}</a>`;
  const head = '<link rel="alternate" type="application/atom+xml" title="Perubahan data Refnusa" href="/changelog.xml">\n<link rel="stylesheet" href="/data.css">';
  const logLi = (c) => `<li><span class="muted">${dateId(c.recorded_at)}</span> <a href="${pathOf(c.dataset)}">${esc(nameOf(c.dataset))}</a>: ${esc(cut(c.summary_id || c.summary, 260))}</li>`;

  /* ---------- downloads ---------- */
  const files = new Map(); // dataset -> [{ name, table, columns, total, bytes: { csv, json, xlsx } }]
  for (const [id, e] of Object.entries(catalog)) {
    const r = rows.find((x) => x.dataset === id);
    const list = [];
    for (const d of e.downloads) {
      const t = tableData(db, d.table);
      const head1 = { dataset: id, title: e.title, source_url: e.source_url, licence: e.licence, retrieved: r.last_checked };
      const csv = Buffer.from([t.columns.map(csvCell).join(','), ...t.rows.map((row) => row.map(csvCell).join(','))].join('\r\n') + '\r\n');
      const json = Buffer.from(JSON.stringify({ ...head1, constants: t.constants, columns: t.columns, rows: t.rows }));
      const book = xlsx([
        { name: 'Data', columns: t.columns, rows: t.rows },
        { name: 'Sumber', columns: ['kunci', 'nilai'], rows: [...Object.entries(head1), ...Object.entries(t.constants)] }
      ]);
      write(`data/${d.file}.csv`, csv); write(`data/${d.file}.json`, json); write(`data/${d.file}.xlsx`, book);
      list.push({ name: d.file, table: d.table, columns: t.columns, total: t.total, constants: t.constants, preview: t.rows.slice(0, 10), bytes: { csv: csv.length, json: json.length, xlsx: book.length } });
    }
    files.set(id, list);
  }

  /* ---------- dataset pages ---------- */
  const hubGraphItems = [];
  for (const r of rows) {
    const e = catalog[r.dataset];
    const fl = files.get(r.dataset);
    const url = `${origin}${r.catalog_path}`;
    const cover = r.period_start ? (r.period_start === r.period_end ? r.period_start : `${r.period_start}/${r.period_end}`) : `${r.effective_date ?? r.last_checked}/..`;
    const exts = ['csv', 'json', 'xlsx'];
    const ld = {
      '@type': 'Dataset', name: r.title, description: e.description, url, identifier: r.dataset, keywords: e.keywords, inLanguage: 'id', isAccessibleForFree: true,
      creator: orgLd(r.publisher, originOf(r.source_url)), publisher: REFNUSA_ORG, isBasedOn: r.source_url, temporalCoverage: cover, spatialCoverage: { '@type': 'Place', name: 'Indonesia' },
      dateModified: r.last_checked, includedInDataCatalog: { '@type': 'DataCatalog', name: 'Katalog data Refnusa', url: `${origin}/data/` },
      license: licenceOf(e),
      ...(fl.length ? { distribution: fl.flatMap((f) => exts.map((x) => ({ '@type': 'DataDownload', name: `${f.name}.${x}`, encodingFormat: MIME[x], contentUrl: `${origin}/data/${f.name}.${x}`, contentSize: `${f.bytes[x]} B` }))) } : {})
    };
    hubGraphItems.push({ '@type': 'Dataset', name: r.title, description: e.description, url, creator: ld.creator, license: ld.license, isAccessibleForFree: true });
    const first = fl[0];
    const preview = first ? `<h2>Contoh data</h2><p class="muted">10 baris pertama dari ${nf.format(first.total)} baris${Object.keys(first.constants).length ? '; kolom yang nilainya sama di semua baris ada di tabel "Sumber" pada unduhan' : ''}.</p><div class="table-scroll"><table class="flat"><thead><tr>${first.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${first.preview.map((row) => `<tr>${row.map((v) => `<td${typeof v === 'number' ? ' class="num"' : ''}>${esc(cut(v, 120))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
    const downloads = fl.length ? `<h2>Unduh</h2><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Berkas</th><th scope="col" class="num">Baris</th><th scope="col">Format</th></tr></thead><tbody>${fl.map((f) => `<tr><td><code>${esc(f.name)}</code></td><td class="num">${nf.format(f.total)}</td><td>${exts.map((x) => `<a href="/data/${f.name}.${x}" download>${x.toUpperCase()}</a> <span class="muted">${size(f.bytes[x])}</span>`).join(' &nbsp; ')}</td></tr>`).join('')}</tbody></table></div><p class="muted">CSV memakai koma, UTF-8. Buka berkas XLSX bila Excel Anda memakai titik koma sebagai pemisah. Sel yang diawali tanda rumus diberi awalan petik.</p>` : '<h2>Unduh</h2><p>Dataset ini dihitung saat diminta, jadi tidak ada berkas unduhan. Gunakan API di bawah.</p>';
    const mine = changelog.filter((c) => c.dataset === r.dataset).slice(0, 5);
    const tales = STORIES.filter((x) => x.uses.includes(r.dataset));
    const talesHtml = tales.length ? `<h2>Sorotan data</h2><ul>${tales.map((x) => `<li><a href="${x.path}">${esc(x.title)}</a></li>`).join('')}</ul>` : '';
    const rel = e.hub ? `<h2>Halaman terkait</h2><p><a href="${e.hub}">Lihat halaman ${esc(r.title)}</a> atau kembali ke <a href="/data/">katalog data</a>.</p>` : '<p><a href="/data/">Kembali ke katalog data</a>.</p>';
    const body = `<h1>${esc(r.title)}</h1><p class="lead">${esc(e.description)}</p>
<dl class="ui-card hl-facts" aria-label="Fakta dataset"><div><dt>Penerbit</dt><dd>${esc(r.publisher)} (${src(r)})</dd></div><div id="lisensi"><dt>Lisensi</dt><dd>${esc(r.licence)}</dd></div><div><dt>Periode data</dt><dd>${esc(period(r))}</dd></div><div><dt>Terakhir dicek</dt><dd>${dateId(r.last_checked)}, ${age(r)}</dd></div><div><dt>Pembaruan</dt><dd>${CADENCE[r.cadence]}. ${esc(r.cadence_note)}</dd></div>${r.source_instrument ? `<div><dt>Dasar${r.effective_date ? ' dan berlaku sejak' : ''}</dt><dd>${esc(r.source_instrument)}${r.effective_date ? `, ${fmt(r.effective_date)}` : ''}</dd></div>` : ''}<div><dt>Jumlah baris</dt><dd>${nf.format(r.row_count)}</dd></div><div><dt>Status</dt><dd>${tag(r)}</dd></div></dl>
<h2>Catatan</h2><p>${esc(r.caveat)}</p>
<h2>Bila data belum ada</h2><p>${esc(r.fallback)}</p>
${preview}${downloads}
<h2>Ambil lewat API</h2><p>Tanpa kunci API. Semua dataset juga terdaftar di <code>/v1/datasets</code> dan alat MCP <code>list_datasets</code>.</p><div class="code-panel"><div class="code-panel-header"><span class="code-label">curl</span><button type="button" class="copy-btn" hidden>Salin</button></div><pre><code>${esc(`curl "__ORIGIN__${API[r.dataset]}"`)}</code></pre></div>
${rel}${talesHtml}${mine.length ? `<h2>Perubahan terakhir</h2><ul class="changelog-list">${mine.map(logLi).join('')}</ul><p><a href="/changelog.xml">Umpan perubahan (Atom)</a></p>` : ''}`;
    page(r.catalog_path, {
      title: `${r.title} - unduh CSV, JSON, XLSX | Refnusa`, desc: e.description, head,
      crumbs: [['Beranda', '/'], ['Katalog data', '/data/'], [r.title, r.catalog_path]], graph: [ld], body
    }, r.last_checked);
  }

  /* ---------- hub ---------- */
  const newest = rows.map((r) => r.last_checked).sort().at(-1);
  const hubRows = rows.map((r) => `<tr><td><a href="${r.catalog_path}">${esc(r.title)}</a><details><summary>Bila data belum ada</summary><p>${esc(r.fallback)}</p></details></td><td>${esc(r.publisher)}<br>${src(r)}</td><td>${esc(period(r))}</td><td>${dateId(r.last_checked)}<br><span class="muted">${age(r)}</span></td><td>${CADENCE[r.cadence]}</td><td>${tag(r)}</td></tr>`).join('');
  page('/data/', {
    title: 'Katalog data dan status sumber | Refnusa', desc: `Daftar ${rows.length} dataset Refnusa dengan penerbit, tautan sumber resmi, periode data, tanggal pemeriksaan terakhir, jadwal pembaruan dan unduhan CSV, JSON dan XLSX.`, head,
    crumbs: [['Beranda', '/'], ['Katalog data', '/data/']],
    graph: [{ '@type': 'DataCatalog', name: 'Katalog data Refnusa', url: `${origin}/data/`, inLanguage: 'id', dataset: hubGraphItems }],
    body: `<h1>Katalog data dan status sumber</h1><p class="lead">${rows.length} dataset, masing-masing dengan penerbit, tautan sumber, tanggal pemeriksaan terakhir dan aturan bila data belum ada. Semuanya bisa diunduh sebagai CSV, JSON dan XLSX.</p>
<div class="table-scroll"><table class="flat catalog-table"><thead><tr><th scope="col">Dataset</th><th scope="col">Penerbit</th><th scope="col">Periode data</th><th scope="col">Terakhir dicek</th><th scope="col">Pembaruan</th><th scope="col">Status</th></tr></thead><tbody>${hubRows}</tbody></table></div>
<p class="muted">Status "Segar" berarti pemeriksaan terakhir masih dalam batas umur dataset itu dan jadwal pembaruan berikutnya belum lewat. Halaman ini menghitungnya ulang di peramban Anda dari tanggal pemeriksaan.</p>
<h2>Perubahan terbaru</h2><ul class="changelog-list">${changelog.slice(0, 10).map(logLi).join('')}</ul><p><a href="/changelog.xml">Umpan Atom</a> &nbsp; <a href="/changelog.json">Berkas JSON</a></p>
<h2>Sorotan data</h2><ul>${STORIES.map((x) => `<li><a href="${x.path}">${esc(x.title)}</a></li>`).join('')}</ul>
<h2>Cara kami memeriksa</h2><p>Setiap kali data diperbarui, kami membaca dokumen sumbernya lagi dan mencatat tanggal pengambilan di berkas data. Tanggal itulah yang tampil sebagai "terakhir dicek".</p><p>Harga pangan diambil otomatis dari PIHPS Nasional setiap pekan. Hasilnya diperiksa sebelum dipakai, dan bila pengambilan gagal, data terakhir yang lolos pemeriksaan tetap tampil dengan tanggalnya. Tidak ada pemantau otomatis lain yang berjalan.</p><p>Dataset dengan jadwal tahunan, seperti upah minimum dan hari libur, diperiksa ulang saat penerbit biasanya mengumumkannya.</p>`
  }, newest);

  /* ---------- Atom feed ---------- */
  const entry = (id, ttl, updated, link, summary) => `  <entry>\n    <id>${esc(id)}</id>\n    <title>${esc(ttl)}</title>\n    <updated>${updated}</updated>\n    <link rel="alternate" href="${esc(link)}"/>\n    <summary>${esc(summary)}</summary>\n  </entry>`;
  const items = changelog.slice(0, 49).map((c) => ({
    updated: `${c.recorded_at}T00:00:00+07:00`,
    xml: entry(`tag:refnusa.dev,${c.recorded_at}:${c.dataset}/${sha10(c.summary)}`, cut(`${nameOf(c.dataset)}: ${c.summary_id || c.summary}`, 140), `${c.recorded_at}T00:00:00+07:00`, `${origin}${pathOf(c.dataset)}`, `${c.summary_id || c.summary} Dasar: ${c.source_instrument}. Berlaku sejak ${fmt(c.effective_date)}.`)
  }));
  items.push({
    updated: `${meta.retrieved}T00:00:00+07:00`,
    xml: entry(`tag:refnusa.dev,${meta.retrieved}:food_prices/snapshot`, `Harga pangan pokok: harga terbaru pada ${dateId(meta.observed_on_max)}`, `${meta.retrieved}T00:00:00+07:00`, `${origin}/data/harga-pangan/`, `Harga pangan pokok per provinsi dari PIHPS Nasional diambil pada ${dateId(meta.retrieved)}; hari pengamatan terbaru ${dateId(meta.observed_on_max)}.`)
  });
  items.sort((a, b) => (a.updated < b.updated ? 1 : a.updated > b.updated ? -1 : 0));
  write('changelog.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="id">\n  <id>tag:refnusa.dev,2026-09-23:changelog</id>\n  <title>Perubahan data Refnusa</title>\n  <updated>${items[0].updated}</updated>\n  <link rel="self" type="application/atom+xml" href="${origin}/changelog.xml"/>\n  <link rel="alternate" type="text/html" href="${origin}/data/"/>\n  <author><name>Refnusa</name></author>\n${items.map((i) => i.xml).join('\n')}\n</feed>\n`);

  return { data: sitemap };
}

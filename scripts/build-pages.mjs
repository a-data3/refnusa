// Static, indexable pages rendered at build time from data/: UMP and UMK per year and region,
// monthly prayer times per kabupaten/kota, public holidays per year, postal-code indexes, and the
// sitemap files for all of them. Plain HTML, no JS needed to read a figure.
// Called from scripts/build-site.mjs: buildPages(origin, outDir). The site's own sitemap.xml is kept
// as sitemap-site.xml and a sitemap index takes its place.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prayerTimes } from '../server/prayer.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const json = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const tsv = (f) => readFileSync(join(ROOT, 'data', f), 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t'));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const rp = (n) => `Rp${nf.format(n)}`;
const rel = (x, b) => `${nf.format(Math.round((x / b) * 1000) / 10)}%`;
const ALIAS = { 'Daerah Khusus Ibukota Jakarta': 'DKI Jakarta', 'Daerah Istimewa Yogyakarta': 'DI Yogyakarta' };
const pct = (a, b) => `${nf.format(Math.round(((a - b) / b) * 1000) / 10)}%`;
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const isBps = (r) => /^BPS/.test(r.source_instrument);
const isPortal = (r) => /^Portal/.test(r.source_instrument);
// BPS-style tables round to whole rupiah, so a move under Rp2 is rounding, not a change.
const isSame = (a, b) => Math.abs(a - b) < 2;
const bpsLabel = (t) => { const m = /^BPS table (\d+), "([^"]+?)(?: \([^)]*\))?"/.exec(t); return m ? `Tabel BPS ${m[1]} "${m[2]}"` : t; };
const dateId = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const dayOf = (iso) => DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()];
const shortName = (n) => n.replace(/^(Kabupaten|Kota) /, '');

const NAV = [['/ump/', 'UMP'], ['/umk/', 'UMK'], ['/jadwal-sholat/', 'Jadwal sholat'], ['/libur-nasional/', 'Libur nasional'], ['/kode-pos/', 'Kode pos'], ['/peta.html', 'Peta upah'], ['/', 'API']];

export function buildPages(origin, out, { now = new Date() } = {}) {
  const files = { ump: [], umk: [], 'jadwal-sholat': [], 'libur-nasional': [], 'kode-pos': [] };
  const counts = {};
  const today = new Date(now.getTime() + 7 * 3600e3).toISOString().slice(0, 10); // WIB date of the build
  const ymd = today.slice(0, 7);

  function write(type, path, html, lastmod) {
    const file = join(out, path, 'index.html');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html.replaceAll('__ORIGIN__', origin).replaceAll('—', '-')); // source titles carry em dashes; house style has none
    files[type].push({ loc: `${origin}${path}`, lastmod });
    counts[type] = (counts[type] ?? 0) + 1;
  }

  function layout({ type, path, title, desc, crumbs, body, graph = [], script = '', lastmod }) {
    const bc = { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `__ORIGIN__${href}` })) };
    const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': [bc, ...graph] }).replaceAll('<', '\\u003c');
    const crumbHtml = crumbs.map(([name, href], i) => (i === crumbs.length - 1 ? `<li aria-current="page">${esc(name)}</li>` : `<li><a href="${href}">${esc(name)}</a></li>`)).join('');
    const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="__ORIGIN__${path}">
<link rel="preload" href="/fonts/ibm-plex-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site.css">
<link rel="stylesheet" href="/pages.css">
<script type="application/ld+json">${ld}</script>
</head>
<body>
<a class="skip" href="#main">Lewati ke isi</a>
<header class="appbar">
  <div class="appbar-row">
    <div class="appbar-left"><a class="wordmark" href="/">Refnusa</a><span class="appbar-label">Data rujukan Indonesia</span></div>
  </div>
</header>
<main id="main" class="pg">
<nav class="sections" aria-label="Bagian situs"><ul>${NAV.map(([h, t]) => `<li><a href="${h}"${h === `/${path.split('/')[1]}/` ? ' aria-current="true"' : ''}>${t}</a></li>`).join('')}</ul></nav>
<nav class="crumbs" aria-label="Jejak halaman"><ol>${crumbHtml}</ol></nav>
${body}
<footer>
  <p>Refnusa menyajikan data rujukan Indonesia dengan sumber yang disebut di setiap angka. Data yang sama tersedia lewat <a href="/">API REST dan server MCP</a>.</p>
</footer>
</main>
${script}</body>
</html>
`;
    write(type, path, html, lastmod);
  }

  const faqLd = (qa) => ({ '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  const faqHtml = (qa) => `<h2>Pertanyaan umum</h2>${qa.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}`;
  const apiBlock = (cmd) => `<h2>Ambil lewat API</h2><p>Angka yang sama tersedia sebagai JSON, tanpa kunci API.</p><div class="code-panel"><pre><code>${esc(cmd)}</code></pre></div>`;
  const srcLink = (name, url) => `<a href="${esc(url)}" rel="noopener">${esc(name)}</a>`;

  /* ---------- wilayah ---------- */
  const wil = tsv('wilayah.tsv');
  const names = new Map(wil.map(([c, n]) => [c, n]));
  const provs = wil.filter(([c]) => /^\d\d$/.test(c)).map(([code, n]) => { const name = ALIAS[n] ?? n; return { code, name, slug: slug(name) }; });
  const provBy = new Map(provs.map((p) => [p.code, p]));
  const kabs = wil.filter(([c]) => /^\d\d\.\d\d$/.test(c)).map(([code, name]) => ({ code, name, slug: slug(name), prov: provBy.get(code.slice(0, 2)) }));
  const kabBy = new Map(kabs.map((k) => [k.code, k]));
  const wilMeta = json('wilayah.meta.json');
  const retrieved = json('ump-2026.json').retrieved, umkRetrieved = json('umk-2026.json').retrieved;

  /* ---------- UMP ---------- */
  const ump = new Map(); // year -> Map(provCode -> row)
  const put = (m, y, k, row) => { if (!m.has(y)) m.set(y, new Map()); if (!m.get(y).has(k)) m.get(y).set(k, row); };
  for (const r of json('ump-2026.json').rows) put(ump, 2026, r.province_code, r); // decree first
  for (const r of json('ump-history.json').rows) put(ump, r.year, r.province_code, r);
  const umpYears = [...ump.keys()].sort((a, b) => a - b);
  const umpSeries = (code) => umpYears.filter((y) => ump.get(y).has(code)).map((y) => ({ year: y, row: ump.get(y).get(code) }));

  /* ---------- UMK ---------- */
  const umk = new Map(); // year -> Map(regencyCode -> row)
  for (const r of json('umk-2026.json').rows) put(umk, 2026, r.regency_code, r);
  for (const r of json('umk-history.json').rows) put(umk, r.year, r.regency_code, r);
  const umkYears = [...umk.keys()].sort((a, b) => a - b);
  const umkSeries = (code) => umkYears.filter((y) => umk.get(y).has(code)).map((y) => ({ year: y, row: umk.get(y).get(code) }));
  const umkInProv = (pc, y) => [...(umk.get(y)?.keys() ?? [])].filter((c) => c.startsWith(`${pc}.`)).map((c) => kabBy.get(c)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'id'));

  function spark(series, cur, label) {
    const W = 400, H = 100, px = 8, py = 14;
    const vals = series.map((s) => s.row.amount_idr);
    const lo = Math.min(...vals), hi = Math.max(...vals), y0 = series[0].year, y1 = series.at(-1).year;
    const X = (y) => (y1 === y0 ? W / 2 : px + ((y - y0) / (y1 - y0)) * (W - 2 * px));
    const Y = (v) => (hi === lo ? H / 2 : H - py - ((v - lo) / (hi - lo)) * (H - 2 * py));
    const pts = series.map((s) => `${X(s.year).toFixed(1)},${Y(s.row.amount_idr).toFixed(1)}`);
    const c = series.find((s) => s.year === cur);
    return `<figure class="spark"><svg viewBox="0 0 ${W} ${H + 14}" role="img" aria-label="${esc(label)}: ${rp(vals[0])} pada ${y0} menjadi ${rp(vals.at(-1))} pada ${y1}"><polyline class="sp-line" fill="none" points="${pts.join(' ')}"/>${c ? `<circle class="sp-dot" cx="${X(cur).toFixed(1)}" cy="${Y(c.row.amount_idr).toFixed(1)}" r="4"/>` : ''}<text class="sp-txt" x="${px}" y="${H + 10}">${y0}</text><text class="sp-txt" x="${W - px}" y="${H + 10}" text-anchor="end">${y1}</text></svg><figcaption>${esc(label)}, ${y0} sampai ${y1}: terendah ${rp(lo)}, tertinggi ${rp(hi)}. Titik merah menandai ${cur}.</figcaption></figure>`;
  }

  function wageTable(series, base, nameCol) {
    const rows = series.map((s, i) => {
      const prev = series[i - 1];
      const chTxt = prev && prev.year === s.year - 1 ? isSame(s.row.amount_idr, prev.row.amount_idr) ? 'tetap' : `${s.row.amount_idr >= prev.row.amount_idr ? '+' : ''}${pct(s.row.amount_idr, prev.row.amount_idr)}` : '-';
      return `<tr><td><a href="${base}${s.year}/${nameCol}/">${s.year}</a></td><td class="num">${rp(s.row.amount_idr)}</td><td class="num">${chTxt}</td></tr>`;
    }).join('');
    return `<div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Tahun</th><th scope="col">Besaran per bulan</th><th scope="col">Dibanding tahun sebelumnya</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function wagePage(kind, year, region, series, extra) {
    const isUmp = kind === 'ump';
    const label = isUmp ? 'UMP' : 'UMK';
    const long = isUmp ? 'Upah Minimum Provinsi' : 'Upah Minimum Kabupaten/Kota';
    const base = `/${kind}/`;
    const path = `${base}${year}/${region.slug}/`;
    const idx = series.findIndex((s) => s.year === year);
    const row = series[idx].row, p0 = series[idx - 1], prev = p0 && p0.year === year - 1 ? p0 : null;
    const bps = isBps(row), portal = isPortal(row), noDecree = bps || portal;
    const amt = row.amount_idr;
    const chg = prev ? amt - prev.row.amount_idr : null;
    const same = prev && isSame(amt, prev.row.amount_idr);
    const chgTxt = prev ? same ? `tidak berubah dari ${prev.year}` : `${chg >= 0 ? 'naik' : 'turun'} ${rp(Math.abs(chg))} (${rel(Math.abs(chg), prev.row.amount_idr)}) dari ${rp(prev.row.amount_idr)} pada ${prev.year}` : null;
    const title = `${label} ${region.name} ${year}: ${rp(amt)} per bulan`;
    const desc = `${label} ${region.name} tahun ${year} sebesar ${rp(amt)} per bulan${prev ? same ? `, tetap dari ${prev.year}` : `, ${chg >= 0 ? 'naik' : 'turun'} ${rel(Math.abs(chg), prev.row.amount_idr)} dari ${prev.year}` : ''}. ${noDecree ? 'Sumber dan tautan' : 'Dasar hukum dan tautan sumber'} ada di halaman.`;
    const src = bps ? bpsLabel(row.source_instrument) : row.source_instrument;
    const noDate = bps ? `Tahun ${year} (tabel BPS tidak menyebut tanggal berlaku)` : `Tahun ${year} (portal tidak menyebut keputusan atau tanggal berlaku)`;
    const when = noDecree ? noDate : `berlaku sejak ${dateId(row.effective_date)}`;
    const apiCmd = isUmp ? `curl "__ORIGIN__/v1/wages/ump?year=${year}&province_code=${region.code}"` : `curl "__ORIGIN__/v1/wages/umk?year=${year}&regency_code=${region.code}"`;
    const crumbs = [['Beranda', '/'], [label, base], [`${label} ${year}`, `${base}${year}/`], [region.name, path]];
    const qa = [
      [`Berapa ${label} ${region.name} ${year}?`, `${label} ${region.name} tahun ${year} adalah ${rp(amt)} per bulan${bps ? ` pada tahun ${year}, menurut tabel BPS yang tidak menyebut tanggal berlaku` : portal ? ` pada tahun ${year}, menurut portal data resmi yang tidak menyebut keputusan atau tanggal berlaku` : `, ${when}`}.`],
      prev
        ? [`Berapa kenaikan ${label} ${region.name} ${year}?`, `Angkanya ${chgTxt}.`]
        : [`Dari tahun berapa data ${label} ${region.name} tersedia di Refnusa?`, `Data ${label} ${region.name} yang tersedia mulai ${series[0].year} sampai ${series.at(-1).year}; ${p0 ? `data ${year - 1} tidak tercatat, tahun sebelumnya yang ada adalah ${p0.year}` : `${year} adalah tahun pertama yang tercatat`}.`],
      [`Dari mana angka ${label} ${region.name} ${year} ini berasal?`, `${src}.`]
    ];
    let related;
    if (isUmp) {
      const ks = umkInProv(region.code, year);
      related = ks.length
        ? `<h2>UMK di ${esc(region.name)} tahun ${year}</h2><p>${ks.length} kabupaten/kota di provinsi ini punya UMK ${year} yang tercatat.</p><ul class="cols">${ks.map((k) => `<li><a href="/umk/${year}/${k.slug}/">${esc(k.name)}</a></li>`).join('')}</ul>`
        : `<h2>UMK di ${esc(region.name)}</h2><p>UMK ${year} untuk provinsi ini belum tercatat di Refnusa. Daftar UMK yang sudah ada ada di <a href="/umk/">indeks UMK</a>.</p>`;
    } else {
      const up = ump.get(year)?.get(region.prov.code);
      related = `<h2>Perbandingan dengan UMP</h2><p>${up ? `UMP ${esc(region.prov.name)} ${year} adalah ${rp(up.amount_idr)}; UMK ${esc(region.name)} ${amt >= up.amount_idr ? 'lebih tinggi' : 'lebih rendah'} ${rp(Math.abs(amt - up.amount_idr))}. Lihat <a href="/ump/${year}/${region.prov.slug}/">UMP ${esc(region.prov.name)} ${year}</a>.` : `UMP ${esc(region.prov.name)} ${year} belum tercatat. Lihat <a href="/ump/">daftar UMP</a>.`}</p>`;
    }
    const others = `<h2>Tahun lain</h2><p>${series.map((s) => (s.year === year ? `<strong>${s.year}</strong>` : `<a href="${base}${s.year}/${region.slug}/">${s.year}</a>`)).join(' ')}</p>`;
    const mapHref = isUmp ? `/peta.html#ump/${year}/${region.code}` : `/peta.html#umk/${year}/${region.prov.code}`;
    const body = `<h1>${label} ${esc(region.name)} ${year}</h1>
<p class="lead">${esc(long)} ${esc(region.name)} tahun ${year} adalah <strong>${rp(amt)}</strong> per bulan${prev ? `, ${chgTxt}` : ''}.</p>
<dl class="facts"><div><dt>Besaran</dt><dd>${rp(amt)} per bulan</dd></div><div><dt>Perubahan</dt><dd>${prev ? same ? `Tetap, sama dengan ${prev.year}` : `${chg >= 0 ? '+' : '-'}${rp(Math.abs(chg))} (${chg >= 0 ? '+' : '-'}${rel(Math.abs(chg), prev.row.amount_idr)}) dibanding ${prev.year}` : (p0 ? `Data ${year - 1} tidak tercatat, jadi tidak ada pembanding` : `Tidak ada tahun pembanding sebelum ${year}`)}</dd></div><div><dt>${noDecree ? 'Periode' : 'Berlaku sejak'}</dt><dd>${noDecree ? noDate : dateId(row.effective_date)}</dd></div><div><dt>${noDecree ? 'Sumber' : 'Dasar'}</dt><dd>${esc(src)}</dd></div><div><dt>Tautan sumber</dt><dd>${srcLink('Buka dokumen sumber', row.source_url)}</dd></div></dl>
${series.length > 1 ? spark(series, year, `${label} ${region.name}`) : ''}
<h2>${label} ${esc(region.name)} dari tahun ke tahun</h2>${wageTable(series, base, region.slug)}
${related}
<p><a href="${mapHref}">Lihat di peta upah minimum</a></p>
${others}
${apiBlock(apiCmd)}
${faqHtml(qa)}
${extra ?? ''}`;
    layout({
      type: kind, path, title, desc, crumbs, body, lastmod: isUmp ? retrieved : umkRetrieved,
      graph: [{ '@type': 'Dataset', name: `${long} ${region.name} ${year}`, description: desc, url: `__ORIGIN__${path}`, inLanguage: 'id', temporalCoverage: String(year), spatialCoverage: region.name, isBasedOn: row.source_url, creator: { '@type': 'Organization', name: 'Refnusa', url: '__ORIGIN__/' }, distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: apiCmd.match(/"([^"]+)"/)[1] }] }, faqLd(qa)]
    });
  }

  for (const p of provs) for (const s of umpSeries(p.code)) wagePage('ump', s.year, p, umpSeries(p.code));
  for (const k of kabs) for (const s of umkSeries(k.code)) wagePage('umk', s.year, k, umkSeries(k.code));

  // per-year indexes and hubs
  for (const y of umpYears) {
    const m = ump.get(y), prevY = umpYears[umpYears.indexOf(y) - 1];
    const list = provs.filter((p) => m.has(p.code));
    const rows = list.map((p) => {
      const a = m.get(p.code).amount_idr, b = ump.get(prevY)?.get(p.code)?.amount_idr;
      return `<tr><td><a href="/ump/${y}/${p.slug}/">${esc(p.name)}</a></td><td class="num">${rp(a)}</td><td class="num">${b ? `${a >= b ? '+' : ''}${pct(a, b)}` : '-'}</td></tr>`;
    }).join('');
    const vals = list.map((p) => m.get(p.code).amount_idr);
    const desc = `Daftar UMP ${y} untuk ${list.length} provinsi, dari ${rp(Math.min(...vals))} sampai ${rp(Math.max(...vals))} per bulan, dengan sumber dan tautan di setiap provinsi.`;
    layout({ type: 'ump', path: `/ump/${y}/`, title: `UMP ${y} semua provinsi: daftar upah minimum provinsi`, desc, crumbs: [['Beranda', '/'], ['UMP', '/ump/'], [`UMP ${y}`, `/ump/${y}/`]], lastmod: retrieved,
      body: `<h1>UMP ${y} per provinsi</h1><p class="lead">${list.length} dari ${provs.length} provinsi punya UMP ${y} yang tercatat. Terendah ${rp(Math.min(...vals))}, tertinggi ${rp(Math.max(...vals))}.</p><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Provinsi</th><th scope="col">UMP per bulan</th><th scope="col">Dibanding ${prevY ?? 'tahun lalu'}</th></tr></thead><tbody>${rows}</tbody></table></div><p>Sumber setiap angka dibuka dari halaman provinsinya. Tahun lain: ${umpYears.map((t) => (t === y ? `<strong>${t}</strong>` : `<a href="/ump/${t}/">${t}</a>`)).join(' ')}.</p>${apiBlock(`curl "__ORIGIN__/v1/wages/ump?year=${y}"`)}`,
      graph: [{ '@type': 'Dataset', name: `Upah Minimum Provinsi ${y}`, description: desc, url: `__ORIGIN__/ump/${y}/`, inLanguage: 'id', temporalCoverage: String(y), creator: { '@type': 'Organization', name: 'Refnusa', url: '__ORIGIN__/' } }] });
  }
  layout({ type: 'ump', path: '/ump/', title: 'UMP semua provinsi 1997 sampai 2026: upah minimum provinsi', lastmod: retrieved,
    desc: `Upah minimum provinsi (UMP) ${umpYears[0]} sampai ${umpYears.at(-1)} untuk setiap provinsi, dari keputusan gubernur dan tabel BPS, dengan tautan sumber.`,
    crumbs: [['Beranda', '/'], ['UMP', '/ump/']],
    body: `<h1>Upah minimum provinsi (UMP)</h1><p class="lead">UMP setiap provinsi untuk tahun ${umpYears[0]} sampai ${umpYears.at(-1)} (tanpa 2017). Angka 2026 memakai keputusan gubernur bila tersedia; tahun lain memakai tabel BPS.</p><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Tahun</th><th scope="col">Provinsi tercatat</th></tr></thead><tbody>${[...umpYears].reverse().map((y) => `<tr><td><a href="/ump/${y}/">UMP ${y}</a></td><td class="num">${ump.get(y).size}</td></tr>`).join('')}</tbody></table></div><p>Upah di tingkat kabupaten/kota ada di <a href="/umk/">halaman UMK</a>. Peta: <a href="/peta.html">peta upah minimum</a>.</p>` });

  for (const y of umkYears) {
    const m = umk.get(y);
    const byProv = provs.map((p) => ({ p, ks: umkInProv(p.code, y) })).filter((g) => g.ks.length);
    const total = [...m.keys()].filter((c) => kabBy.has(c)).length;
    const sections = byProv.map(({ p, ks }) => `<h2 id="${p.slug}">${esc(p.name)}</h2><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Kabupaten/kota</th><th scope="col">UMK ${y} per bulan</th></tr></thead><tbody>${ks.map((k) => `<tr><td><a href="/umk/${y}/${k.slug}/">${esc(k.name)}</a></td><td class="num">${rp(m.get(k.code).amount_idr)}</td></tr>`).join('')}</tbody></table></div>`).join('');
    layout({ type: 'umk', path: `/umk/${y}/`, title: `UMK ${y} semua kabupaten/kota: daftar upah minimum`, lastmod: umkRetrieved,
      desc: `UMK ${y} untuk ${total} kabupaten/kota di ${byProv.length} provinsi, dikelompokkan per provinsi, dengan keputusan gubernur atau portal data resmi dan tautan sumber di setiap daerah.`,
      crumbs: [['Beranda', '/'], ['UMK', '/umk/'], [`UMK ${y}`, `/umk/${y}/`]],
      body: `<h1>UMK ${y} per kabupaten/kota</h1><p class="lead">${total} kabupaten/kota di ${byProv.length} provinsi punya UMK ${y} yang terkonfirmasi pada keputusan gubernur atau portal data resmi pemerintah daerah. Daerah tanpa dokumen sumber tidak ditampilkan.</p><p>Provinsi: ${byProv.map(({ p }) => `<a href="#${p.slug}">${esc(p.name)}</a>`).join(', ')}.</p>${sections}${apiBlock(`curl "__ORIGIN__/v1/wages/umk?year=${y}&regency_code=32.73"`)}` });
  }
  layout({ type: 'umk', path: '/umk/', title: 'UMK 2026 dan tahun sebelumnya: upah minimum kabupaten/kota', lastmod: umkRetrieved,
    desc: 'Upah minimum kabupaten/kota (UMK) untuk setiap daerah yang punya keputusan gubernur atau portal data resmi, per tahun dan per provinsi.',
    crumbs: [['Beranda', '/'], ['UMK', '/umk/']],
    body: `<h1>Upah minimum kabupaten/kota (UMK)</h1><p class="lead">UMK dari keputusan gubernur dan dari portal data resmi pemerintah daerah yang sudah dibaca dan dicek angkanya. Daerah yang belum punya dokumen sumber tidak ditampilkan.</p><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Tahun</th><th scope="col">Kabupaten/kota tercatat</th></tr></thead><tbody>${[...umkYears].reverse().map((y) => `<tr><td><a href="/umk/${y}/">UMK ${y}</a></td><td class="num">${umk.get(y).size}</td></tr>`).join('')}</tbody></table></div><p>Upah di tingkat provinsi ada di <a href="/ump/">halaman UMP</a>.</p>` });

  /* ---------- jadwal sholat ---------- */
  const coords = new Map(tsv('wilayah-coords.tsv').map(([c, la, lo, el, utc]) => [c, { lat: +la, lng: +lo, el: +el, utc: +utc }]));
  const method = json('prayer-method.json');
  const methodSrc = json('prayer-method-source.json');
  const [py, pm] = ymd.split('-').map(Number);
  const dim = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  const ZONE = { 7: 'WIB', 8: 'WITA', 9: 'WIT' };
  for (const k of kabs) {
    const c = coords.get(k.code);
    const rows = [];
    for (let d = 1; d <= dim; d++) {
      const iso = `${ymd}-${String(d).padStart(2, '0')}`;
      const t = prayerTimes(iso, c.lat, c.lng, c.utc, c.el, method);
      rows.push(`<tr data-date="${iso}"><td>${dayOf(iso)}, ${d}</td><td>${t.fajr}</td><td>${t.sunrise}</td><td>${t.dzuhur}</td><td>${t.ashr}</td><td>${t.maghrib}</td><td>${t.isha}</td></tr>`);
    }
    const sibs = kabs.filter((s) => s.prov === k.prov && s !== k);
    const path = `/jadwal-sholat/${k.slug}/`;
    const mon = `${MONTHS[pm - 1]} ${py}`;
    const zone = ZONE[c.utc];
    const qa = [
      [`Jam berapa waktu Subuh di ${k.name} bulan ${mon}?`, `Subuh di ${k.name} pada tanggal 1 ${mon} pukul ${rows[0].match(/<td>(\d\d:\d\d)<\/td>/)[1]} ${zone}. Waktunya bergeser sedikit setiap hari; lihat tabel untuk tanggal lain.`],
      [`Metode apa yang dipakai jadwal sholat ini?`, `Hisab posisi matahari: Subuh pada sudut ${method.fajr_angle} derajat di bawah ufuk (kriteria Kemenag), Isya pada ${method.isha_angle} derajat, Ashar dengan bayangan sama panjang dengan benda, ditambah ihtiyat ${method.ihtiyat_minutes} menit. Ini hasil hitungan, bukan jadwal resmi Kemenag.`],
      [`Apakah jadwal ini sama dengan jadwal resmi Kemenag?`, `Tidak selalu. Hasil hitungan dibandingkan dengan jadwal Bimas Islam untuk Jakarta dan selisihnya dalam 1 menit pada enam tanggal uji. Untuk keperluan resmi, rujuk jadwal Bimas Islam Kemenag.`]
    ];
    const upLink = [...umkYears].reverse().find((y) => umk.get(y).has(k.code));
    const body = `<h1>Jadwal sholat ${esc(k.name)} <span class="bln">${mon}</span></h1>
<p class="lead">Waktu sholat ${esc(k.name)}, ${esc(k.prov.name)}, untuk setiap hari bulan <span class="bln">${mon}</span>, dalam ${zone}. Baris hari ini disorot bila JavaScript aktif.</p>
<p id="hari-ini" class="today-card" hidden></p>
<div class="table-scroll"><table class="flat sholat" data-utc="${c.utc}" data-lat="${c.lat}" data-lng="${c.lng}" data-el="${c.el}" data-method="${esc(JSON.stringify(method))}"><thead><tr><th scope="col">Tanggal</th><th scope="col">Subuh</th><th scope="col">Terbit</th><th scope="col">Dzuhur</th><th scope="col">Ashar</th><th scope="col">Maghrib</th><th scope="col">Isya</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
<h2>Metode hitungan</h2>
<p>Jadwal ini dihitung dengan metode ${esc(method.method_name)}: posisi matahari untuk lintang ${c.lat.toFixed(3)}, bujur ${c.lng.toFixed(3)}, ketinggian ${Math.round(c.el)} m. Subuh pada ${method.fajr_angle} derajat dan Isya pada ${method.isha_angle} derajat di bawah ufuk, Ashar dengan faktor bayangan ${method.asr_factor}, ihtiyat ${method.ihtiyat_minutes} menit. Dasar sudut Subuh: ${srcLink(methodSrc.source_instrument, methodSrc.source_url)}. Hasil hitungan ini bukan jadwal resmi Kemenag; selisihnya dengan jadwal Bimas Islam Jakarta dalam 1 menit pada tanggal uji.</p>
<h2>Halaman terkait ${esc(k.name)}</h2><ul><li><a href="/kode-pos/${k.prov.slug}/${k.slug}/">Kode pos ${esc(k.name)}</a></li>${upLink ? `<li><a href="/umk/${upLink}/${k.slug}/">UMK ${esc(k.name)} ${upLink}</a></li>` : ''}${ump.get(2026)?.has(k.prov.code) ? `<li><a href="/ump/2026/${k.prov.slug}/">UMP ${esc(k.prov.name)} 2026</a></li>` : ''}</ul>
<h2>Jadwal sholat kota lain di ${esc(k.prov.name)}</h2><ul class="cols">${sibs.map((s) => `<li><a href="/jadwal-sholat/${s.slug}/">${esc(s.name)}</a></li>`).join('') || '<li>Hanya satu kabupaten/kota.</li>'}</ul>
${apiBlock(`curl "__ORIGIN__/v1/prayer-times?city_code=${k.code}&date=${today}"`)}
${faqHtml(qa)}`;
    layout({ type: 'jadwal-sholat', path, lastmod: today,
      title: `Jadwal sholat ${shortName(k.name)} hari ini: ${mon} (${k.name})`,
      desc: `Jadwal sholat ${k.name} bulan ${mon}: Subuh, Terbit, Dzuhur, Ashar, Maghrib, Isya per hari dalam ${zone}. Dihitung dengan metode hisab, bukan jadwal resmi Kemenag.`,
      crumbs: [['Beranda', '/'], ['Jadwal sholat', '/jadwal-sholat/'], [k.name, path]], body,
      script: '<script src="/sholat.js" type="module"></script>\n',
      graph: [faqLd(qa)] });
  }
  layout({ type: 'jadwal-sholat', path: '/jadwal-sholat/', lastmod: today, title: 'Jadwal sholat 514 kabupaten/kota di Indonesia',
    desc: `Jadwal sholat bulan ${MONTHS[pm - 1]} ${py} untuk 514 kabupaten/kota, dihitung dengan metode hisab posisi matahari. Pilih kota Anda.`,
    crumbs: [['Beranda', '/'], ['Jadwal sholat', '/jadwal-sholat/']],
    body: `<h1>Jadwal sholat per kabupaten/kota</h1><p class="lead">Pilih kabupaten/kota untuk melihat waktu Subuh, Dzuhur, Ashar, Maghrib dan Isya sepanjang bulan ${MONTHS[pm - 1]} ${py}. Jadwal dihitung dengan metode hisab posisi matahari, bukan jadwal resmi Kemenag.</p>${provs.map((p) => `<h2 id="${p.slug}">${esc(p.name)}</h2><ul class="cols">${kabs.filter((k) => k.prov === p).map((k) => `<li><a href="/jadwal-sholat/${k.slug}/">${esc(k.name)}</a></li>`).join('')}</ul>`).join('')}` });

  /* ---------- libur nasional ---------- */
  const hols = {};
  for (const y of [2026, 2027]) hols[y] = json(`holidays-${y}.json`);
  const TYPE = { libur_nasional: 'Libur nasional', cuti_bersama: 'Cuti bersama' };
  for (const y of [2026, 2027]) {
    const h = hols[y], off = new Set(h.rows.map((r) => r.date));
    const isOff = (iso) => off.has(iso) || [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay());
    const longs = [];
    let d = new Date(Date.UTC(y, 0, 1)), run = [];
    const flush = () => { if (run.length >= 3 && run.some((i) => off.has(i))) longs.push(run); run = []; };
    for (; d.getUTCFullYear() === y; d = new Date(d.getTime() + 864e5)) { const iso = d.toISOString().slice(0, 10); if (isOff(iso)) run.push(iso); else flush(); }
    flush();
    const nat = h.rows.filter((r) => r.type === 'libur_nasional'), cb = h.rows.filter((r) => r.type === 'cuti_bersama');
    const rng = (r) => (r[0].slice(0, 7) === r.at(-1).slice(0, 7) ? `${Number(r[0].slice(8))} sampai ${dateId(r.at(-1))}` : `${dateId(r[0])} sampai ${dateId(r.at(-1))}`);
    const qa = [
      [`Berapa hari libur nasional ${y}?`, `Ada ${nat.length} hari libur nasional dan ${cb.length} hari cuti bersama pada ${y} menurut keputusan bersama tiga menteri.`],
      [`Berapa kali libur panjang (long weekend) pada ${y}?`, `Ada ${longs.length} libur panjang, yaitu tiga hari berurutan atau lebih tanpa kerja yang memuat sedikitnya satu hari libur atau cuti bersama, dihitung dengan Sabtu dan Minggu sebagai hari libur.`],
      [`Dari mana daftar libur nasional ${y} ini?`, `${h.source_instrument}.`]
    ];
    const desc = `Daftar ${nat.length} hari libur nasional dan ${cb.length} cuti bersama ${y} dengan tanggal dan hari, ${longs.length} libur panjang, sesuai SKB 3 Menteri.`;
    layout({ type: 'libur-nasional', path: `/libur-nasional/${y}/`, lastmod: h.retrieved, title: `Libur nasional ${y} dan cuti bersama: ${longs.length} libur panjang`, desc,
      crumbs: [['Beranda', '/'], ['Libur nasional', '/libur-nasional/'], [String(y), `/libur-nasional/${y}/`]],
      body: `<h1>Libur nasional dan cuti bersama ${y}</h1><p class="lead">${nat.length} hari libur nasional, ${cb.length} hari cuti bersama, dan ${longs.length} libur panjang pada ${y}.</p>
<div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Tanggal</th><th scope="col">Hari</th><th scope="col">Keterangan</th><th scope="col">Jenis</th></tr></thead><tbody>${h.rows.map((r) => `<tr><td>${dateId(r.date)}</td><td>${dayOf(r.date)}</td><td>${esc(r.name)}</td><td>${TYPE[r.type] ?? esc(r.type)}</td></tr>`).join('')}</tbody></table></div>
<h2>Libur panjang ${y}</h2><p>Libur panjang di sini berarti tiga hari berurutan atau lebih tanpa kerja, dengan Sabtu, Minggu, libur nasional dan cuti bersama dihitung sebagai hari libur, dan memuat sedikitnya satu libur nasional atau cuti bersama.</p>
<div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Periode</th><th scope="col">Lama</th></tr></thead><tbody>${longs.map((r) => `<tr><td>${rng(r)}</td><td>${r.length} hari</td></tr>`).join('')}</tbody></table></div>
<h2>Dasar hukum</h2><p>${srcLink(h.source_instrument, h.source_url)}. Berlaku sejak ${dateId(h.effective_date)}.</p>
${apiBlock(`curl "__ORIGIN__/v1/holidays?year=${y}"`)}${faqHtml(qa)}<p>Tahun lain: ${[2026, 2027].map((t) => (t === y ? `<strong>${t}</strong>` : `<a href="/libur-nasional/${t}/">${t}</a>`)).join(' ')}.</p>`,
      graph: [{ '@type': 'Dataset', name: `Hari libur nasional dan cuti bersama ${y}`, description: desc, url: `__ORIGIN__/libur-nasional/${y}/`, inLanguage: 'id', temporalCoverage: String(y), isBasedOn: h.source_url, creator: { '@type': 'Organization', name: 'Refnusa', url: '__ORIGIN__/' } }, faqLd(qa)] });
  }
  layout({ type: 'libur-nasional', path: '/libur-nasional/', lastmod: hols[2026].retrieved, title: 'Libur nasional 2026 dan 2027', desc: 'Daftar hari libur nasional dan cuti bersama 2026 dan 2027 sesuai SKB 3 Menteri, dengan jumlah libur panjang.',
    crumbs: [['Beranda', '/'], ['Libur nasional', '/libur-nasional/']],
    body: `<h1>Libur nasional dan cuti bersama</h1><ul><li><a href="/libur-nasional/2026/">Libur nasional 2026</a></li><li><a href="/libur-nasional/2027/">Libur nasional 2027</a></li></ul>` });

  /* ---------- kode pos ---------- */
  const postal = new Map(tsv('postal-codes.tsv').map(([c, p]) => [c, p]));
  const kids = new Map();
  for (const [c, n] of wil) { const p = c.includes('.') ? c.slice(0, c.lastIndexOf('.')) : null; if (p && c.split('.').length > 2) { if (!kids.has(p)) kids.set(p, []); kids.get(p).push([c, n]); } }
  const pcMeta = wilMeta.postal_codes;
  const pcSrc = `<p>Kode pos dihimpun dari data terbuka cahyadsn (GitHub), yang bersumber dari data Kemendagri/Pos Indonesia; belum diverifikasi ke dokumen resmi.</p><p>Sumber kode pos: ${srcLink(pcMeta.source_instrument, pcMeta.source_url)}. Wilayah: ${srcLink(wilMeta.wilayah.source_instrument, wilMeta.wilayah.source_url)}.</p>`;
  const countKel = (kabCode) => (kids.get(kabCode) ?? []).reduce((n, [kc]) => n + (kids.get(kc)?.length ?? 0), 0);
  for (const k of kabs) {
    const kecs = (kids.get(k.code) ?? []).sort((a, b) => a[0].localeCompare(b[0]));
    let nKel = 0; const allPc = new Set();
    const secs = kecs.map(([kc, kn]) => {
      const kels = (kids.get(kc) ?? []).sort((a, b) => a[0].localeCompare(b[0]));
      kels.forEach(([c]) => { nKel++; if (postal.get(c)) allPc.add(postal.get(c)); });
      return `<h3 id="k${kc.slice(-2)}">${esc(kn)}</h3><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Kelurahan/desa</th><th scope="col">Kode pos</th><th scope="col">Kode wilayah</th></tr></thead><tbody>${kels.map(([c, n]) => `<tr><td>${esc(n)}</td><td>${postal.get(c) ?? '-'}</td><td><code>${c}</code></td></tr>`).join('')}</tbody></table></div>`;
    }).join('');
    const path = `/kode-pos/${k.prov.slug}/${k.slug}/`;
    layout({ type: 'kode-pos', path, lastmod: pcMeta.effective_date,
      title: `Kode pos ${k.name}: daftar per kecamatan dan kelurahan`,
      desc: `Kode pos ${k.name}, ${k.prov.name}: ${kecs.length} kecamatan, ${nKel} kelurahan dan desa, ${allPc.size} kode pos berbeda, lengkap dengan kode wilayah Kemendagri.`,
      crumbs: [['Beranda', '/'], ['Kode pos', '/kode-pos/'], [k.prov.name, `/kode-pos/${k.prov.slug}/`], [k.name, path]],
      body: `<h1>Kode pos ${esc(k.name)}</h1><p class="lead">${esc(k.name)} di ${esc(k.prov.name)} terdiri dari ${kecs.length} kecamatan dan ${nKel} kelurahan atau desa, dengan ${allPc.size} kode pos berbeda.</p><p>Kecamatan: ${kecs.map(([kc, kn]) => `<a href="#k${kc.slice(-2)}">${esc(kn)}</a>`).join(', ')}.</p>${secs}${pcSrc}<p><a href="/jadwal-sholat/${k.slug}/">Jadwal sholat ${esc(k.name)}</a></p>${apiBlock(`curl "__ORIGIN__/v1/wilayah?level=kelurahan&parent_code=${kecs[0]?.[0]}"`)}` });
  }
  for (const p of provs) {
    const ks = kabs.filter((k) => k.prov === p);
    layout({ type: 'kode-pos', path: `/kode-pos/${p.slug}/`, lastmod: pcMeta.effective_date, title: `Kode pos ${p.name}: ${ks.length} kabupaten/kota`,
      desc: `Daftar kode pos ${p.name} per kabupaten/kota, ${ks.length} daerah, sampai tingkat kecamatan dan kelurahan.`,
      crumbs: [['Beranda', '/'], ['Kode pos', '/kode-pos/'], [p.name, `/kode-pos/${p.slug}/`]],
      body: `<h1>Kode pos ${esc(p.name)}</h1><p class="lead">Pilih kabupaten/kota untuk melihat kode pos setiap kecamatan dan kelurahan atau desa.</p><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Kabupaten/kota</th><th scope="col">Kecamatan</th><th scope="col">Kelurahan/desa</th></tr></thead><tbody>${ks.map((k) => `<tr><td><a href="/kode-pos/${p.slug}/${k.slug}/">${esc(k.name)}</a></td><td class="num">${kids.get(k.code)?.length ?? 0}</td><td class="num">${countKel(k.code)}</td></tr>`).join('')}</tbody></table></div>${pcSrc}` });
  }
  layout({ type: 'kode-pos', path: '/kode-pos/', lastmod: pcMeta.effective_date, title: 'Kode pos Indonesia per provinsi, kabupaten/kota dan kelurahan',
    desc: 'Kode pos seluruh Indonesia: 38 provinsi, 514 kabupaten/kota, kecamatan dan 83 ribu kelurahan atau desa dengan kode wilayah Kemendagri.',
    crumbs: [['Beranda', '/'], ['Kode pos', '/kode-pos/']],
    body: `<h1>Kode pos Indonesia</h1><p class="lead">Kode pos setiap kelurahan dan desa, dikelompokkan per provinsi, kabupaten/kota dan kecamatan.</p><ul class="cols">${provs.map((p) => `<li><a href="/kode-pos/${p.slug}/">${esc(p.name)}</a></li>`).join('')}</ul>${pcSrc}${apiBlock('curl "__ORIGIN__/v1/postal-codes/reverse?code=40111"')}` });

  // The browser reuses the server's pure prayer module when the page month has passed.
  copyFileSync(join(ROOT, 'server/prayer.mjs'), join(out, 'prayer.js'));

  /* ---------- sitemaps ---------- */
  const siteMap = join(out, 'sitemap.xml');
  if (existsSync(siteMap)) renameSync(siteMap, join(out, 'sitemap-site.xml'));
  const urlset = (list) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map((u) => `  <url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
  const idx = [{ loc: `${origin}/sitemap-site.xml` }];
  for (const [type, list] of Object.entries(files)) {
    if (list.length > 50000) throw new Error(`sitemap ${type} exceeds 50000 URLs`);
    writeFileSync(join(out, `sitemap-${type}.xml`), urlset(list));
    idx.push({ loc: `${origin}/sitemap-${type}.xml`, lastmod: today });
  }
  writeFileSync(siteMap, `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${idx.map((u) => `  <sitemap><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</sitemap>`).join('\n')}\n</sitemapindex>\n`);

  const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
  const bytes = ['ump', 'umk', 'jadwal-sholat', 'libur-nasional', 'kode-pos'].reduce((n, t) => n + size(join(out, t)), 0);
  return { counts, bytes, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}

if (import.meta.main) {
  const origin = process.argv[2], out = process.argv[3];
  if (!origin || !out) { console.error('usage: node scripts/build-pages.mjs https://HOST outDir'); process.exit(2); }
  console.log(buildPages(origin, out));
}

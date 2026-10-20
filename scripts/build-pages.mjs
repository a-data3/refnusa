// Static, indexable pages rendered at build time from data/: UMP and UMK per year and region,
// monthly prayer times per kabupaten/kota, public holidays per year, postal-code indexes, and the
// sitemap files for all of them. Plain HTML, no JS needed to read a figure.
// Called from scripts/build-site.mjs: buildPages(origin, outDir). The site's own sitemap.xml is kept
// as sitemap-site.xml and a sitemap index takes its place.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prayerTimes } from '../server/prayer.mjs';
import { PP_ITEMS, unitsFor, timesFor, PP_METHOD, PP_CAVEAT, COMPARE_CAVEAT } from '../site/purchasing.js';
import { pageHtml, esc, rp, pct, MONTHS, dateId, orgLd, REFNUSA_ORG, BPS_ORG, licenceOf } from './shell.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const json = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
const tsv = (f) => readFileSync(join(ROOT, 'data', f), 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t'));

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rel = (x, b) => `${nf.format(Math.round((x / b) * 1000) / 10)}%`;
const ALIAS = { 'Daerah Khusus Ibukota Jakarta': 'DKI Jakarta', 'Daerah Istimewa Yogyakarta': 'DI Yogyakarta' };
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const isBps = (r) => /^BPS/.test(r.source_instrument);
const isPortal = (r) => /^Portal/.test(r.source_instrument);
// BPS-style tables round to whole rupiah, so a move under Rp2 is rounding, not a change.
const isSame = (a, b) => Math.abs(a - b) < 2;
const bpsLabel = (t) => { const m = /^BPS table ([\d-]+), "([^"]+?)(?: \([^)]*\))?"/.exec(t); return m ? `Tabel BPS ${m[1]} "${m[2]}"` : t; };
const dayOf = (iso) => DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()];
const shortName = (n) => n.replace(/^(Kabupaten|Kota) /, '');


const jt1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const jt = (n) => `${jt1.format(Math.round(n / 1e5) / 10)} jt`; // one short format on the axis: millions, one decimal
// Line chart: three gridlines, area under the line, the shown year as an orange dot with its figure. Colours come from pages.css.
export function lineChart(series, cur, label) {
  const W = 640, H = 250, L = 84, R = 18, T = 44, B = 40;
  const vals = series.map((s) => s.row.amount_idr);
  const lo = Math.min(...vals), hi = Math.max(...vals), y0 = series[0].year, y1 = series.at(-1).year;
  const X = (y) => (y1 === y0 ? (L + W - R) / 2 : L + ((y - y0) / (y1 - y0)) * (W - L - R));
  const Y = (v) => (hi === lo ? (T + H - B) / 2 : H - B - ((v - lo) / (hi - lo)) * (H - B - T));
  const f1 = (n) => Math.round(n);
  // a missing year breaks the line (and the area) instead of bridging it
  const runs = []; for (const s of series) { const r = runs.at(-1); if (r && r.at(-1).year === s.year - 1) r.push(s); else runs.push([s]); }
  const P = (s) => `${f1(X(s.year))},${f1(Y(s.row.amount_idr))}`;
  const base = H - B;
  const c = series.find((s) => s.year === cur);
  const ticks = hi === lo ? [lo] : [lo, (lo + hi) / 2, hi];
  const grid = ticks.map((v) => `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${f1(Y(v))}" y2="${f1(Y(v))}"/><text class="ch-txt" x="${L - 8}" y="${f1(Y(v) + 4)}" text-anchor="end">${jt(v)}</text>`).join('');
  const dots = series.length <= 12 || runs.length > 1 ? series.filter((s) => s.year !== cur).map((s) => `<circle class="ch-pt" cx="${f1(X(s.year))}" cy="${f1(Y(s.row.amount_idr))}" r="3"/>`).join('') : '';
  const cx = c ? X(cur) : 0;
  const mark = c ? `<circle class="ch-dot" cx="${f1(cx)}" cy="${f1(Y(c.row.amount_idr))}" r="5.5"/><text class="ch-val" x="${f1(cx)}" y="${f1(Y(c.row.amount_idr) - 12)}" text-anchor="${cx > W * 0.75 ? 'end' : cx < W * 0.25 ? 'start' : 'middle'}">${rp(c.row.amount_idr)}</text>` : '';
  const xl = [y0, ...(c && cur !== y0 && cur !== y1 ? [cur] : []), ...(y1 !== y0 ? [y1] : [])].map((y) => `<text class="ch-txt" x="${f1(X(y))}" y="${H - 10}" text-anchor="${y === y0 ? 'start' : y === y1 ? 'end' : 'middle'}">${y}</text>`).join('');
  return `<figure class="spark"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}: ${rp(vals[0])} pada ${y0} menjadi ${rp(vals.at(-1))} pada ${y1}">${grid}${runs.map((r) => `<path class="ch-area" d="M${f1(X(r[0].year))},${base} L${r.map(P).join(' L')} L${f1(X(r.at(-1).year))},${base}Z"/><polyline class="ch-line" fill="none" points="${r.map(P).join(' ')}"/>`).join('')}${dots}${mark}${xl}</svg><figcaption>${esc(label)}, ${y0} sampai ${y1}: terendah ${rp(lo)}, tertinggi ${rp(hi)}.${c ? ` Titik jingga menandai ${cur}.` : ''}</figcaption></figure>`;
}

export function buildPages(origin, out, { now = new Date(), extra = {} } = {}) {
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

  // ds = catalog key: the dataset's one-line caveat goes right under the lead paragraph.
  function layout({ type, path, lastmod, ds, ...page }) {
    if (ds) page.body = page.body.replace(/<p class="lead">[\s\S]*?<\/p>/, (m) => `${m}<p class="note"><b>Catatan:</b> ${esc(CAT[ds].caveat)} <a href="/data/${CAT[ds].slug}/">Data lengkap: ${esc(CAT[ds].title)}</a></p>`);
    write(type, path, pageHtml({ path, ...page }), lastmod);
  }

  const faqLd = (qa) => ({ '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  const faqHtml = (qa) => `<h2>Pertanyaan umum</h2><div class="faq">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`;
  const apiBlock = (cmd) => `<h2>Ambil lewat API</h2><p>Angka yang sama tersedia sebagai JSON, tanpa kunci API.</p><div class="code-panel"><div class="code-panel-header"><span class="code-label">curl</span><button type="button" class="copy-btn" hidden>Salin</button></div><pre><code>${esc(cmd)}</code></pre></div>`;
  const srcLink = (name, url) => `<a href="${esc(url)}" rel="noopener">${esc(name)}</a>`;

  /* ---------- wilayah ---------- */
  const wil = tsv('wilayah.tsv');
  const names = new Map(wil.map(([c, n]) => [c, n]));
  const provs = wil.filter(([c]) => /^\d\d$/.test(c)).map(([code, n]) => { const name = ALIAS[n] ?? n; return { code, name, slug: slug(name) }; });
  const provBy = new Map(provs.map((p) => [p.code, p]));
  const kabs = wil.filter(([c]) => /^\d\d\.\d\d$/.test(c)).map(([code, name]) => ({ code, name, slug: slug(name), prov: provBy.get(code.slice(0, 2)) }));
  const kabBy = new Map(kabs.map((k) => [k.code, k]));
  const wilMeta = json('wilayah.meta.json');
  const CAT = json('catalog.json');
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

  /* ---------- purchasing power inputs ---------- */
  const foodMeta = json('food-prices.meta.json');
  const foodId = new Map(foodMeta.items.map((i) => [i.code, i.pihps_id]));
  const food = new Map(tsv('food-prices-latest.tsv').map(([on, pc, id, mk, pr]) => [`${pc}|${id}|${mk}`, { on, price: +pr }]));
  const povLine = new Map(); // province code -> newest poverty_line_total
  for (const [ind, rc, per, v] of tsv('bps-stats.tsv')) if (ind === 'poverty_line_total' && (!povLine.get(rc) || per > povLine.get(rc).period)) povLine.set(rc, { period: per, value: +v });
  const povUrl = json('bps-indicators.json').indicators.find((i) => i.id === 'poverty_line_total').source_url;
  const perLabel = (p) => `${MONTHS[+p.slice(5) - 1]} ${p.slice(0, 4)}`;
  const median = (a) => { const v = [...a].sort((x, y) => x - y), m = v.length >> 1; return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2); };
  const shortSrc = (r) => (isBps(r) ? `Tabel BPS ${/^BPS table ([\d-]+)/.exec(r.source_instrument)?.[1] ?? ''}`.trim() : isPortal(r) ? 'Portal data resmi' : 'Dokumen keputusan');

  // Wage in kg of five staples (traditional market; modern market where the province has no traditional figure) and as a poverty-line multiple.
  function powerBlock(wage, label, prov) {
    const rows = PP_ITEMS.map((it) => {
      const id = foodId.get(it.code);
      for (const mk of ['tradisional', 'modern']) {
        const f = food.get(`${prov.code}|${id}|${mk}`);
        if (f) return { name: it.name, mk, ...f, kg: unitsFor(wage, f.price) };
      }
      return null;
    });
    const h = `<h2>Daya beli ${esc(label)} 2026</h2>`;
    if (!rows.some(Boolean)) return `${h}<p>PIHPS (Bank Indonesia) belum punya harga pangan untuk ${esc(prov.name)}, jadi Refnusa tidak menampilkan angka daya beli di sini.</p>`;
    const pov = povLine.get(prov.code), times = pov && timesFor(wage, pov.value);
    const modern = rows.some((r) => r?.mk === 'modern');
    const tr = rows.map((r, i) => (r
      ? `<tr><td>${r.name}</td><td class="num">${rp(r.price)}</td><td>${r.mk === 'modern' ? 'Modern' : 'Tradisional'}, ${dateId(r.on)}</td><td class="num">${nf.format(r.kg)} kg</td></tr>`
      : `<tr><td>${PP_ITEMS[i].name}</td><td colspan="3">PIHPS belum punya harga untuk provinsi ini</td></tr>`)).join('');
    return `${h}<p>Upah minimum ${rp(wage)} per bulan dibandingkan dengan harga pangan per kilogram di ${esc(prov.name)}.</p><div class="table-scroll"><table class="flat pp"><thead><tr><th scope="col">Komoditas</th><th scope="col" class="num">Harga per kg</th><th scope="col">Pasar dan hari</th><th scope="col" class="num">Setara</th></tr></thead><tbody>${tr}</tbody></table></div>${pov ? `<p>Upah ini sama dengan <strong>${nf.format(times)} kali</strong> garis kemiskinan ${esc(prov.name)} (${rp(pov.value)} per orang per bulan, ${perLabel(pov.period)}).</p>` : ''}<details><summary>Cara menghitung</summary><p>${PP_METHOD}${modern ? ' Baris pasar modern dipakai karena pasar tradisional belum punya angka provinsi ini.' : ''}</p></details><p class="note"><b>Catatan:</b> ${PP_CAVEAT}</p><p>Sumber: ${srcLink('PIHPS Nasional, Bank Indonesia', 'https://www.bi.go.id/hargapangan')}${pov ? `; ${srcLink('Garis kemiskinan, BPS', povUrl)}` : ''}.</p>`;
  }

  // The region against the others of its province (UMK) or against all provinces (UMP), in the page's year.
  function compareBlock(kind, year, region, amt) {
    if (kind === 'umk') {
      const rows = umkInProv(region.prov.code, year).map((k) => ({ k, a: umk.get(year).get(k.code).amount_idr })).sort((x, y) => y.a - x.a || x.k.name.localeCompare(y.k.name, 'id'));
      const h = `<h2>Dibanding daerah lain di ${esc(region.prov.name)} (${year})</h2>`;
      if (rows.length < 2) return `${h}<p>Hanya ${esc(region.name)} yang punya UMK ${year} tercatat di provinsi ini, jadi tidak ada pembanding.</p>`;
      const rank = rows.findIndex((r) => r.k === region) + 1;
      const sign = (a) => (a > amt ? '+' : '-');
      const tr = rows.map(({ k, a }) => `<tr${k === region ? ' aria-current="page"' : ''}><td>${k === region ? esc(k.name) : `<a href="/umk/${year}/${k.slug}/">${esc(k.name)}</a>`}</td><td class="num">${rp(a)}</td><td class="num">${k === region ? '-' : `${sign(a)}${rp(Math.abs(a - amt))} (${sign(a)}${rel(Math.abs(a - amt), amt)})`}</td></tr>`).join('');
      return `${h}<p>${esc(region.name)} peringkat ${rank} dari ${rows.length} daerah di ${esc(region.prov.name)} yang punya UMK ${year} tercatat. Median provinsi ${rp(median(rows.map((r) => r.a)))}.</p><div class="table-scroll"><table class="flat cmp"><thead><tr><th scope="col">Kabupaten/kota</th><th scope="col" class="num">UMK ${year}</th><th scope="col" class="num">Selisih dengan ${esc(shortName(region.name))}</th></tr></thead><tbody>${tr}</tbody></table></div><p class="note">${COMPARE_CAVEAT}</p><p><a href="/peta.html#umk/${year}/banding/${region.code}">Bandingkan di peta</a></p>`;
    }
    const all = provs.filter((p) => ump.get(year).has(p.code)).map((p) => ({ p, a: ump.get(year).get(p.code).amount_idr })).sort((x, y) => y.a - x.a);
    return `<h2>Dibanding provinsi lain (${year})</h2><p>${esc(region.name)} peringkat ${all.findIndex((r) => r.p === region) + 1} dari ${all.length} provinsi yang punya UMP ${year} tercatat. Median nasional ${rp(median(all.map((r) => r.a)))}.</p><p class="note">${COMPARE_CAVEAT}</p><p><a href="/peta.html#ump/${year}/banding/${region.code}">Bandingkan di peta</a></p>`;
  }

  function wageTable(series, base, nameCol, cur) {
    const hi = Math.max(...series.map((s) => s.row.amount_idr));
    const rows = series.map((s, i) => {
      const prev = series[i - 1];
      const up = prev && prev.year === s.year - 1 ? s.row.amount_idr >= prev.row.amount_idr : null;
      const same = up !== null && isSame(s.row.amount_idr, prev.row.amount_idr);
      const chTxt = up === null ? '-' : same ? 'tetap' : `${up ? '+' : ''}${pct(s.row.amount_idr, prev.row.amount_idr)}`;
      return `<tr${s.year === cur ? ' aria-current="page"' : ''}><td><a href="${base}${s.year}/${nameCol}/">${s.year}</a></td><td class="num">${rp(s.row.amount_idr)}</td><td class="num${up === null || same ? '' : up ? ' up' : ' dn'}">${chTxt}</td><td class="bar"><i class="w${Math.round((s.row.amount_idr / hi) * 20)}"></i></td></tr>`;
    }).join('');
    return `<div class="table-scroll"><table class="flat hist"><thead><tr><th scope="col">Tahun</th><th scope="col" class="num">Besaran per bulan</th><th scope="col" class="num">Dibanding tahun sebelumnya</th><th scope="col"><span class="vh">Skala terhadap tertinggi</span></th></tr></thead><tbody>${rows}</tbody></table></div>`;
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
    const mapHref = isUmp ? `/peta.html#ump/${year}/${region.code}` : `/peta.html#umk/${year}/${region.prov.code}`;
    const card = (href, k, t) => `<a class="ui-card rel" href="${href}"><span class="label">${k}</span><b>${t}</b></a>`;
    let related;
    if (isUmp) {
      const ks = umkInProv(region.code, year);
      related = ks.length
        ? `<h2>UMK di ${esc(region.name)} tahun ${year}</h2><p>${ks.length} kabupaten/kota di provinsi ini punya UMK ${year} yang tercatat.</p><ul class="chips">${ks.map((k) => `<li><a href="/umk/${year}/${k.slug}/">${esc(k.name)}</a></li>`).join('')}</ul>`
        : `<h2>UMK di ${esc(region.name)}</h2><p>UMK ${year} untuk provinsi ini belum tercatat di Refnusa. Daftar UMK yang sudah ada ada di <a href="/umk/">indeks UMK</a>.</p>`;
    } else {
      const up = ump.get(year)?.get(region.prov.code);
      related = `<h2>Perbandingan dengan UMP</h2><p>${up ? `UMP ${esc(region.prov.name)} ${year} adalah ${rp(up.amount_idr)}; UMK ${esc(region.name)} ${Math.abs(amt - up.amount_idr) < 1 ? 'sama dengan UMP' : `${amt > up.amount_idr ? 'lebih tinggi' : 'lebih rendah'} ${rp(Math.abs(amt - up.amount_idr))}`}. Lihat <a href="/ump/${year}/${region.prov.slug}/">UMP ${esc(region.prov.name)} ${year}</a>.` : `UMP ${esc(region.prov.name)} ${year} belum tercatat. Lihat <a href="/ump/">daftar UMP</a>.`}</p>`;
    }
    const last = (isUmp ? umpYears : umkYears).at(-1), mine = series.at(-1).year;
    const power = year === last ? powerBlock(amt, `${label} ${region.name}`, isUmp ? region : region.prov) : '';
    const cmp = year === mine ? compareBlock(kind, year, region, amt) : '';
    const cards = `<h2>Terkait</h2><div class="rels">${card(mapHref, 'Peta', 'Lihat di peta upah minimum')}${isUmp ? card('/jadwal-sholat/', 'Jadwal sholat', 'Waktu sholat per kota') : card(`/jadwal-sholat/${region.slug}/`, 'Jadwal sholat', esc(region.name))}${card(`/${kind === 'ump' ? 'umk' : 'ump'}/${year}/`, kind === 'ump' ? 'UMK' : 'UMP', `Semua ${kind === 'ump' ? 'UMK' : 'UMP'} ${year}`)}</div>`;
    const others = `<h2>Tahun lain</h2><nav class="yeargrid" aria-label="Tahun lain">${series.map((s) => (s.year === year ? `<b aria-current="page">${s.year}</b>` : `<a href="${base}${s.year}/${region.slug}/">${s.year}</a>`)).join('')}</nav>`;
    const chgTag = prev ? same ? `<span class="ui-tag">Tetap vs ${prev.year}</span>` : `<span class="ui-tag ${chg >= 0 ? 'up' : 'dn'}">${chg >= 0 ? '+' : '-'}${rel(Math.abs(chg), prev.row.amount_idr)} vs ${prev.year}</span>` : `<span class="ui-tag">${p0 ? `Data ${year - 1} tidak tercatat` : 'Tahun pertama tercatat'}</span>`;
    const body = `<h1>${label} ${esc(region.name)} ${year}</h1>
<p class="lead">${esc(long)} ${esc(region.name)} tahun ${year} adalah <strong>${rp(amt)}</strong> per bulan${prev ? `, ${chgTxt}` : ''}.</p>
<section class="headline" aria-label="Angka utama"><div class="ui-card hl-fig"><span class="label">${label} ${year}</span><span class="ui-figure">${rp(amt)}</span><span class="ui-figure-note">per bulan</span><p class="hl-tag">${chgTag}${prev ? ` <span class="muted">${same ? `sama dengan ${rp(prev.row.amount_idr)} pada ${prev.year}` : `${chg >= 0 ? '+' : '-'}${rp(Math.abs(chg))} dari ${rp(prev.row.amount_idr)}`}</span>` : ''}</p></div>
<dl class="ui-card hl-facts"><div><dt>${noDecree ? 'Periode' : 'Berlaku sejak'}</dt><dd>${noDecree ? noDate : dateId(row.effective_date)}</dd></div><div><dt>${noDecree ? 'Sumber' : 'Dasar'}</dt><dd>${esc(src)}</dd></div><div><dt>${esc(CAT[isUmp ? 'wages_ump' : 'wages_umk'].source_label)}</dt><dd>${srcLink(shortSrc(row), row.source_url)}</dd></div></dl></section>
${series.length > 1 ? lineChart(series, year, `${label} ${region.name}`) : ''}
<h2>${label} ${esc(region.name)} dari tahun ke tahun</h2>${wageTable(series, base, region.slug, year)}
${power}
${cmp}
${related}
${cards}
${others}
${apiBlock(apiCmd)}
${faqHtml(qa)}
${extra ?? ''}`;
    layout({
      type: kind, ds: isUmp ? 'wages_ump' : 'wages_umk', path, title, desc, crumbs, body, lastmod: isUmp ? retrieved : umkRetrieved,
      graph: [{ '@type': 'Dataset', name: `${long} ${region.name} ${year}`, description: desc, url: `__ORIGIN__${path}`, inLanguage: 'id', temporalCoverage: String(year), spatialCoverage: region.name, isBasedOn: row.source_url, creator: bps ? BPS_ORG : orgLd(`Pemerintah ${isUmp ? region.name : region.prov.name}`), publisher: REFNUSA_ORG, license: licenceOf(CAT[isUmp ? 'wages_ump' : 'wages_umk']), isAccessibleForFree: true, distribution: [{ '@type': 'DataDownload', name: 'API JSON', encodingFormat: 'application/json', contentUrl: apiCmd.match(/"([^"]+)"/)[1] }] }, faqLd(qa)]
    });
  }

  for (const p of provs) for (const s of umpSeries(p.code)) wagePage('ump', s.year, p, umpSeries(p.code));
  for (const k of kabs) for (const s of umkSeries(k.code)) wagePage('umk', s.year, k, umkSeries(k.code));

  // per-year indexes and hubs
  for (const y of umpYears) {
    const m = ump.get(y), prevY = umpYears[umpYears.indexOf(y) - 1];
    const list = provs.filter((p) => m.has(p.code));
    const mx = Math.max(...list.map((p) => m.get(p.code).amount_idr));
    const rows = list.map((p) => {
      const a = m.get(p.code).amount_idr, b = ump.get(prevY)?.get(p.code)?.amount_idr;
      return `<tr><td><a href="/ump/${y}/${p.slug}/">${esc(p.name)}</a></td><td class="num">${rp(a)}</td><td class="num${b ? (a >= b ? ' up' : ' dn') : ''}">${b ? `${a >= b ? '+' : ''}${pct(a, b)}` : '-'}</td><td class="bar"><i class="w${Math.round((a / mx) * 20)}"></i></td><td>${srcLink(shortSrc(m.get(p.code)), m.get(p.code).source_url)}</td></tr>`;
    }).join('');
    const vals = list.map((p) => m.get(p.code).amount_idr);
    const desc = `Daftar UMP ${y} untuk ${list.length} provinsi, dari ${rp(Math.min(...vals))} sampai ${rp(Math.max(...vals))} per bulan, dengan sumber dan tautan di setiap provinsi.`;
    layout({ type: 'ump', ds: 'wages_ump', path: `/ump/${y}/`, title: `UMP ${y} semua provinsi: daftar upah minimum provinsi`, desc, crumbs: [['Beranda', '/'], ['UMP', '/ump/'], [`UMP ${y}`, `/ump/${y}/`]], lastmod: retrieved,
      body: `<h1>UMP ${y} per provinsi</h1><p class="lead">${list.length} dari ${provs.length} provinsi punya UMP ${y} yang tercatat. Terendah ${rp(Math.min(...vals))}, tertinggi ${rp(Math.max(...vals))}.</p><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Provinsi</th><th scope="col" class="num">UMP per bulan</th><th scope="col">Dibanding ${prevY ?? 'tahun lalu'}</th><th scope="col"><span class="vh">Skala</span></th><th scope="col">Sumber</th></tr></thead><tbody>${rows}</tbody></table></div><p>Sumber setiap angka dibuka dari halaman provinsinya.</p><h2>Tahun lain</h2><nav class="yeargrid" aria-label="Tahun lain">${umpYears.map((t) => (t === y ? `<b aria-current="page">${t}</b>` : `<a href="/ump/${t}/">${t}</a>`)).join('')}</nav>${apiBlock(`curl "__ORIGIN__/v1/wages/ump?year=${y}"`)}`,
      graph: [{ '@type': 'Dataset', name: `Upah Minimum Provinsi ${y}`, description: desc, url: `__ORIGIN__/ump/${y}/`, inLanguage: 'id', temporalCoverage: String(y), spatialCoverage: 'Indonesia', creator: [orgLd('Pemerintah provinsi (keputusan gubernur)'), BPS_ORG], publisher: REFNUSA_ORG, license: licenceOf(CAT.wages_ump), isAccessibleForFree: true, distribution: [{ '@type': 'DataDownload', name: 'API JSON', encodingFormat: 'application/json', contentUrl: `__ORIGIN__/v1/wages/ump?year=${y}` }] }] });
  }
  layout({ type: 'ump', ds: 'wages_ump', path: '/ump/', title: 'UMP semua provinsi 1997 sampai 2026: upah minimum provinsi', lastmod: retrieved,
    desc: `Upah minimum provinsi (UMP) ${umpYears[0]} sampai ${umpYears.at(-1)} untuk setiap provinsi, dari keputusan gubernur dan tabel BPS, dengan tautan sumber.`,
    crumbs: [['Beranda', '/'], ['UMP', '/ump/']],
    body: `<h1>Upah minimum provinsi (UMP)</h1><p class="lead">UMP setiap provinsi untuk tahun ${umpYears[0]} sampai ${umpYears.at(-1)}. Angka 2026 memakai keputusan gubernur bila tersedia; tahun lain memakai tabel BPS.</p><ul class="yeargrid yearcards">${[...umpYears].reverse().map((y) => `<li><a class="ui-card" href="/ump/${y}/"><b>UMP ${y}</b><span class="muted">${ump.get(y).size} provinsi</span></a></li>`).join('')}</ul><p>Upah di tingkat kabupaten/kota ada di <a href="/umk/">halaman UMK</a>. Peta: <a href="/peta.html">peta upah minimum</a>.</p>` });

  for (const y of umkYears) {
    const m = umk.get(y);
    const byProv = provs.map((p) => ({ p, ks: umkInProv(p.code, y) })).filter((g) => g.ks.length);
    const total = [...m.keys()].filter((c) => kabBy.has(c)).length;
    const sections = byProv.map(({ p, ks }) => `<h2 id="${p.slug}">${esc(p.name)}</h2><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Kabupaten/kota</th><th scope="col" class="num">UMK ${y} per bulan</th><th scope="col">Sumber</th></tr></thead><tbody>${ks.map((k) => `<tr><td><a href="/umk/${y}/${k.slug}/">${esc(k.name)}</a></td><td class="num">${rp(m.get(k.code).amount_idr)}</td><td>${srcLink(shortSrc(m.get(k.code)), m.get(k.code).source_url)}</td></tr>`).join('')}</tbody></table></div>`).join('');
    layout({ type: 'umk', ds: 'wages_umk', path: `/umk/${y}/`, title: `UMK ${y} semua kabupaten/kota: daftar upah minimum`, lastmod: umkRetrieved,
      desc: `UMK ${y} untuk ${total} kabupaten/kota di ${byProv.length} provinsi, dikelompokkan per provinsi, dengan keputusan gubernur atau portal data resmi dan tautan sumber di setiap daerah.`,
      crumbs: [['Beranda', '/'], ['UMK', '/umk/'], [`UMK ${y}`, `/umk/${y}/`]],
      body: `<h1>UMK ${y} per kabupaten/kota</h1><p class="lead">${total} kabupaten/kota di ${byProv.length} provinsi punya UMK ${y} yang terkonfirmasi pada keputusan gubernur atau portal data resmi pemerintah daerah. Daerah tanpa dokumen sumber tidak ditampilkan.</p><h2>Lompat ke provinsi</h2><ul class="chips">${byProv.map(({ p }) => `<li><a href="#${p.slug}">${esc(p.name)}</a></li>`).join('')}</ul>${sections}${apiBlock(`curl "__ORIGIN__/v1/wages/umk?year=${y}&regency_code=32.73"`)}` });
  }
  layout({ type: 'umk', ds: 'wages_umk', path: '/umk/', title: 'UMK 2026 dan tahun sebelumnya: upah minimum kabupaten/kota', lastmod: umkRetrieved,
    desc: 'Upah minimum kabupaten/kota (UMK) untuk setiap daerah yang punya keputusan gubernur atau portal data resmi, per tahun dan per provinsi.',
    crumbs: [['Beranda', '/'], ['UMK', '/umk/']],
    body: `<h1>Upah minimum kabupaten/kota (UMK)</h1><p class="lead">UMK dari keputusan gubernur dan dari portal data resmi pemerintah daerah yang sudah dibaca dan dicek angkanya. Daerah yang belum punya dokumen sumber tidak ditampilkan.</p><ul class="yeargrid yearcards">${[...umkYears].reverse().map((y) => `<li><a class="ui-card" href="/umk/${y}/"><b>UMK ${y}</b><span class="muted">${umk.get(y).size} kabupaten/kota</span></a></li>`).join('')}</ul><p>Upah di tingkat provinsi ada di <a href="/ump/">halaman UMP</a>.</p>` });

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
    let tToday = null;
    for (let d = 1; d <= dim; d++) {
      const iso = `${ymd}-${String(d).padStart(2, '0')}`;
      const t = prayerTimes(iso, c.lat, c.lng, c.utc, c.el, method);
      if (iso === today) tToday = t;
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
<section id="hari-ini" class="today-card" aria-label="Jadwal hari ini"><p class="tc-head"><span class="label" id="tc-date">${dayOf(today)}, ${dateId(today)}</span><span class="tc-next" id="tc-next"></span></p><ol class="tc-times">${[['fajr', 'Subuh'], ['sunrise', 'Terbit'], ['dzuhur', 'Dzuhur'], ['ashr', 'Ashar'], ['maghrib', 'Maghrib'], ['isha', 'Isya']].map(([k, n]) => `<li data-k="${k}"${k === 'sunrise' ? ' class="minor"' : ''}><span>${n}</span><b>${tToday[k]}</b></li>`).join('')}</ol></section>
<h2>Jadwal sebulan penuh</h2>
<div class="table-scroll"><table class="flat sholat" data-utc="${c.utc}" data-lat="${c.lat}" data-lng="${c.lng}" data-el="${c.el}" data-method="${esc(JSON.stringify(method))}"><thead><tr><th scope="col">Tanggal</th><th scope="col">Subuh</th><th scope="col">Terbit</th><th scope="col">Dzuhur</th><th scope="col">Ashar</th><th scope="col">Maghrib</th><th scope="col">Isya</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
<h2>Metode hitungan</h2>
<p>Jadwal ini dihitung dengan metode ${esc(method.method_name)}: posisi matahari untuk lintang ${c.lat.toFixed(3)}, bujur ${c.lng.toFixed(3)}, ketinggian ${Math.round(c.el)} m. Subuh pada ${method.fajr_angle} derajat dan Isya pada ${method.isha_angle} derajat di bawah ufuk, Ashar dengan faktor bayangan ${method.asr_factor}, ihtiyat ${method.ihtiyat_minutes} menit. Dasar sudut Subuh: ${srcLink(methodSrc.source_instrument, methodSrc.source_url)}. Hasil hitungan ini bukan jadwal resmi Kemenag; selisihnya dengan jadwal Bimas Islam Jakarta dalam 1 menit pada tanggal uji.</p>
<h2>Halaman terkait ${esc(k.name)}</h2><div class="rels"><a class="ui-card rel" href="/kode-pos/${k.prov.slug}/${k.slug}/"><span class="label">Kode pos</span><b>${esc(k.name)}</b></a>${upLink ? `<a class="ui-card rel" href="/umk/${upLink}/${k.slug}/"><span class="label">UMK ${upLink}</span><b>${esc(k.name)}</b></a>` : ''}${ump.get(2026)?.has(k.prov.code) ? `<a class="ui-card rel" href="/ump/2026/${k.prov.slug}/"><span class="label">UMP 2026</span><b>${esc(k.prov.name)}</b></a>` : ''}</div>
<h2>Jadwal sholat kota lain di ${esc(k.prov.name)}</h2><ul class="chips">${sibs.map((s) => `<li><a href="/jadwal-sholat/${s.slug}/">${esc(s.name)}</a></li>`).join('') || '<li>Hanya satu kabupaten/kota.</li>'}</ul>
${apiBlock(`curl "__ORIGIN__/v1/prayer-times?city_code=${k.code}&date=${today}"`)}
${faqHtml(qa)}`;
    layout({ type: 'jadwal-sholat', ds: 'prayer_times', path, lastmod: today,
      title: `Jadwal sholat ${shortName(k.name)} hari ini: ${mon} (${k.name})`,
      desc: `Jadwal sholat ${k.name} bulan ${mon}: Subuh, Terbit, Dzuhur, Ashar, Maghrib, Isya per hari dalam ${zone}. Dihitung dengan metode hisab, bukan jadwal resmi Kemenag.`,
      crumbs: [['Beranda', '/'], ['Jadwal sholat', '/jadwal-sholat/'], [k.name, path]], body,
      script: '<script src="/sholat.js" type="module"></script>\n',
      graph: [faqLd(qa)] });
  }
  layout({ type: 'jadwal-sholat', ds: 'prayer_times', path: '/jadwal-sholat/', lastmod: today, title: 'Jadwal sholat 514 kabupaten/kota di Indonesia',
    desc: `Jadwal sholat bulan ${MONTHS[pm - 1]} ${py} untuk 514 kabupaten/kota, dihitung dengan metode hisab posisi matahari. Pilih kota Anda.`,
    crumbs: [['Beranda', '/'], ['Jadwal sholat', '/jadwal-sholat/']],
    body: `<h1>Jadwal sholat per kabupaten/kota</h1><p class="lead">Pilih kabupaten/kota untuk melihat waktu Subuh, Dzuhur, Ashar, Maghrib dan Isya sepanjang bulan ${MONTHS[pm - 1]} ${py}. Jadwal dihitung dengan metode hisab posisi matahari, bukan jadwal resmi Kemenag.</p><p class="filter"><input class="ui-input" type="search" data-filter=".fgroup li" placeholder="Cari kabupaten/kota" aria-label="Cari kabupaten/kota" hidden></p>${provs.map((p) => `<section class="fgroup"><h2 id="${p.slug}">${esc(p.name)}</h2><ul class="chips">${kabs.filter((k) => k.prov === p).map((k) => `<li><a href="/jadwal-sholat/${k.slug}/">${esc(k.name)}</a></li>`).join('')}</ul></section>`).join('')}` });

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
    const offBy = new Map(h.rows.map((r) => [r.date, r]));
    const cal = Array.from({ length: 12 }, (_, mi) => {
      const lead = (new Date(Date.UTC(y, mi, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, mi + 1, 0)).getUTCDate();
      const cells = Array.from({ length: n }, (_, di) => {
        const iso = `${y}-${String(mi + 1).padStart(2, '0')}-${String(di + 1).padStart(2, '0')}`, r = offBy.get(iso);
        const cls = r ? (r.type === 'libur_nasional' ? 'h' : 'c') : (lead + di) % 7 >= 5 ? 'w' : '';
        return `<li${cls ? ` class="${cls}"` : ''}${r ? ` title="${esc(r.name)}"` : ''}>${di + 1}</li>`;
      });
      return `<div class="mcal"><h3>${MONTHS[mi]}</h3><ol>${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => `<li class="dh">${d}</li>`).join('')}${'<li></li>'.repeat(lead)}${cells.join('')}</ol></div>`;
    }).join('');
    const desc = `Daftar ${nat.length} hari libur nasional dan ${cb.length} cuti bersama ${y} dengan tanggal dan hari, ${longs.length} libur panjang, sesuai SKB 3 Menteri.`;
    layout({ type: 'libur-nasional', ds: 'holidays', path: `/libur-nasional/${y}/`, lastmod: h.retrieved, title: `Libur nasional ${y} dan cuti bersama: ${longs.length} libur panjang`, desc,
      crumbs: [['Beranda', '/'], ['Libur nasional', '/libur-nasional/'], [String(y), `/libur-nasional/${y}/`]],
      body: `<h1>Libur nasional dan cuti bersama ${y}</h1><p class="lead">${nat.length} hari libur nasional, ${cb.length} hari cuti bersama, dan ${longs.length} libur panjang pada ${y}.</p>
<h2>Kalender ${y}</h2><div class="cal" aria-label="Kalender libur ${y}">${cal}</div><p class="legend"><span class="lg h">Libur nasional</span><span class="lg c">Cuti bersama</span><span class="lg w">Akhir pekan</span></p>
<h2>Daftar tanggal</h2><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Tanggal</th><th scope="col">Hari</th><th scope="col">Keterangan</th><th scope="col">Jenis</th></tr></thead><tbody>${h.rows.map((r) => `<tr><td>${dateId(r.date)}</td><td>${dayOf(r.date)}</td><td>${esc(r.name)}</td><td><span class="ui-tag">${TYPE[r.type] ?? esc(r.type)}</span></td></tr>`).join('')}</tbody></table></div>
<h2>Libur panjang ${y}</h2><p>Libur panjang di sini berarti tiga hari berurutan atau lebih tanpa kerja, dengan Sabtu, Minggu, libur nasional dan cuti bersama dihitung sebagai hari libur, dan memuat sedikitnya satu libur nasional atau cuti bersama.</p>
<div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Periode</th><th scope="col">Lama</th></tr></thead><tbody>${longs.map((r) => `<tr><td>${rng(r)}</td><td>${r.length} hari</td></tr>`).join('')}</tbody></table></div>
<h2>Dasar hukum</h2><p>${srcLink(h.source_instrument, h.source_url)}. Berlaku sejak ${dateId(h.effective_date)}.</p>
${apiBlock(`curl "__ORIGIN__/v1/holidays?year=${y}"`)}${faqHtml(qa)}<h2>Tahun lain</h2><nav class="yeargrid" aria-label="Tahun lain">${[2026, 2027].map((t) => (t === y ? `<b aria-current="page">${t}</b>` : `<a href="/libur-nasional/${t}/">${t}</a>`)).join('')}</nav>`,
      graph: [{ '@type': 'Dataset', name: `Hari libur nasional dan cuti bersama ${y}`, description: desc, url: `__ORIGIN__/libur-nasional/${y}/`, inLanguage: 'id', temporalCoverage: String(y), spatialCoverage: 'Indonesia', isBasedOn: h.source_url, creator: [orgLd('Kementerian Agama', 'https://kemenag.go.id/'), orgLd('Kementerian Ketenagakerjaan', 'https://kemnaker.go.id/'), orgLd('Kementerian PANRB', 'https://www.menpan.go.id/')], publisher: REFNUSA_ORG, license: licenceOf(CAT.holidays), isAccessibleForFree: true, distribution: [{ '@type': 'DataDownload', name: 'API JSON', encodingFormat: 'application/json', contentUrl: `__ORIGIN__/v1/holidays?year=${y}` }] }, faqLd(qa)] });
  }
  layout({ type: 'libur-nasional', ds: 'holidays', path: '/libur-nasional/', lastmod: hols[2026].retrieved, title: 'Libur nasional 2026 dan 2027', desc: 'Daftar hari libur nasional dan cuti bersama 2026 dan 2027 sesuai SKB 3 Menteri, dengan jumlah libur panjang.',
    crumbs: [['Beranda', '/'], ['Libur nasional', '/libur-nasional/']],
    body: `<h1>Libur nasional dan cuti bersama</h1><p class="lead">Tanggal merah dan cuti bersama menurut SKB 3 Menteri, lengkap dengan kalender dan libur panjang.</p><ul class="yeargrid yearcards">${[2027, 2026].map((y) => `<li><a class="ui-card" href="/libur-nasional/${y}/"><b>Libur nasional ${y}</b><span class="muted">${hols[y].rows.length} tanggal tercatat</span></a></li>`).join('')}</ul>` });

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
      return `<section class="fgroup"><h3 id="k${kc.slice(-2)}">${esc(kn)}</h3><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Kelurahan/desa</th><th scope="col" class="num">Kode pos</th><th scope="col">Kode wilayah</th></tr></thead><tbody>${kels.map(([c, n]) => `<tr><td>${esc(n)}</td><td class="num">${postal.get(c) ?? '-'}</td><td><code>${c}</code></td></tr>`).join('')}</tbody></table></div></section>`;
    }).join('');
    const path = `/kode-pos/${k.prov.slug}/${k.slug}/`;
    layout({ type: 'kode-pos', ds: 'postal_codes', path, lastmod: pcMeta.effective_date,
      title: `Kode pos ${k.name}: daftar per kecamatan dan kelurahan`,
      desc: `Kode pos ${k.name}, ${k.prov.name}: ${kecs.length} kecamatan, ${nKel} kelurahan dan desa, ${allPc.size} kode pos berbeda, lengkap dengan kode wilayah Kemendagri.`,
      crumbs: [['Beranda', '/'], ['Kode pos', '/kode-pos/'], [k.prov.name, `/kode-pos/${k.prov.slug}/`], [k.name, path]],
      body: `<h1>Kode pos ${esc(k.name)}</h1><p class="lead">${esc(k.name)} di ${esc(k.prov.name)} terdiri dari ${kecs.length} kecamatan dan ${nKel} kelurahan atau desa, dengan ${allPc.size} kode pos berbeda.</p><h2>Kecamatan</h2><ul class="chips">${kecs.map(([kc, kn]) => `<li><a href="#k${kc.slice(-2)}">${esc(kn)}</a></li>`).join('')}</ul><p class="filter"><input class="ui-input" type="search" data-filter=".fgroup tbody tr" placeholder="Cari kelurahan, desa atau kode pos" aria-label="Cari kelurahan, desa atau kode pos" hidden></p>${secs}${pcSrc}<p><a href="/jadwal-sholat/${k.slug}/">Jadwal sholat ${esc(k.name)}</a></p>${apiBlock(`curl "__ORIGIN__/v1/wilayah?level=kelurahan&parent_code=${kecs[0]?.[0]}"`)}` });
  }
  for (const p of provs) {
    const ks = kabs.filter((k) => k.prov === p);
    layout({ type: 'kode-pos', ds: 'postal_codes', path: `/kode-pos/${p.slug}/`, lastmod: pcMeta.effective_date, title: `Kode pos ${p.name}: ${ks.length} kabupaten/kota`,
      desc: `Daftar kode pos ${p.name} per kabupaten/kota, ${ks.length} daerah, sampai tingkat kecamatan dan kelurahan.`,
      crumbs: [['Beranda', '/'], ['Kode pos', '/kode-pos/'], [p.name, `/kode-pos/${p.slug}/`]],
      body: `<h1>Kode pos ${esc(p.name)}</h1><p class="lead">Pilih kabupaten/kota untuk melihat kode pos setiap kecamatan dan kelurahan atau desa.</p><div class="table-scroll"><table class="flat"><thead><tr><th scope="col">Kabupaten/kota</th><th scope="col">Kecamatan</th><th scope="col">Kelurahan/desa</th></tr></thead><tbody>${ks.map((k) => `<tr><td><a href="/kode-pos/${p.slug}/${k.slug}/">${esc(k.name)}</a></td><td class="num">${kids.get(k.code)?.length ?? 0}</td><td class="num">${countKel(k.code)}</td></tr>`).join('')}</tbody></table></div>${pcSrc}` });
  }
  layout({ type: 'kode-pos', ds: 'postal_codes', path: '/kode-pos/', lastmod: pcMeta.effective_date, title: 'Kode pos Indonesia per provinsi, kabupaten/kota dan kelurahan',
    desc: 'Kode pos seluruh Indonesia: 38 provinsi, 514 kabupaten/kota, kecamatan dan 83 ribu kelurahan atau desa dengan kode wilayah Kemendagri.',
    crumbs: [['Beranda', '/'], ['Kode pos', '/kode-pos/']],
    body: `<h1>Kode pos Indonesia</h1><p class="lead">Kode pos setiap kelurahan dan desa, dikelompokkan per provinsi, kabupaten/kota dan kecamatan.</p><ul class="chips">${provs.map((p) => `<li><a href="/kode-pos/${p.slug}/">${esc(p.name)}</a></li>`).join('')}</ul>${pcSrc}${apiBlock('curl "__ORIGIN__/v1/postal-codes/reverse?code=40111"')}` });

  // The browser reuses the server's pure prayer module when the page month has passed.
  copyFileSync(join(ROOT, 'server/prayer.mjs'), join(out, 'prayer.js'));

  /* ---------- sitemaps ---------- */
  const siteMap = join(out, 'sitemap.xml');
  if (existsSync(siteMap)) renameSync(siteMap, join(out, 'sitemap-site.xml'));
  const urlset = (list) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map((u) => `  <url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
  const idx = [{ loc: `${origin}/sitemap-site.xml` }];
  for (const [type, list] of Object.entries({ ...files, ...extra })) {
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

// Inflation pages: /inflasi/ (all provinces, latest month), /inflasi/<provinsi>/ and /inflasi/indonesia/ with the 2024-2026 chart and table.
// Called by build-site.mjs as build({ db, origin, out, today }); every figure is read from the stats table in the DB, so a page cannot drift from the data.
// Also exports what the sorotan story shares: the loader, the monthly chart and the month labels.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageHtml, esc, MONTHS, REFNUSA_ORG, BPS_ORG, licenceOf } from './shell.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CATALOG = JSON.parse(readFileSync(join(ROOT, 'data/catalog.json'), 'utf8'));
const ALIAS = { 'Daerah Khusus Ibukota Jakarta': 'DKI Jakarta', 'Daerah Istimewa Yogyakarta': 'DI Yogyakarta' };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const n2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const pc = (v) => `${n2.format(v)}%`;
export const label = (p) => `${MONTHS[Number(p.slice(5)) - 1]} ${p.slice(0, 4)}`;
export const IND = ['inflation_yoy', 'inflation_mom', 'inflation_ytd', 'cpi', 'inflation_yoy_regency'];

// Newest period in the saved inflation file, read without the DB so the story path can be fixed at import time.
export function latestPeriod() {
  const t = readFileSync(join(ROOT, 'data/bps-inflation.tsv'), 'utf8').trim().split('\n').slice(1);
  return t.map((l) => l.split('\t')[2]).sort().at(-1);
}

// -> { periods, latest, get(ind, code, period), provinces: [{code, name, slug}], cities(provCode) }
export function load(db) {
  const rows = db.prepare(`SELECT indicator, region_code, period, value FROM stats WHERE indicator IN (${IND.map(() => '?').join(',')})`).all(...IND);
  const m = new Map(rows.map((r) => [`${r.indicator}|${r.region_code}|${r.period}`, r.value]));
  const periods = [...new Set(rows.filter((r) => r.indicator === 'inflation_yoy').map((r) => r.period))].sort();
  const provinces = db.prepare("SELECT code, name FROM wilayah WHERE level = 'provinsi' ORDER BY code").all().map((p) => { const name = ALIAS[p.name] ?? p.name; return { code: p.code, name, slug: slug(name) }; });
  const names = new Map(db.prepare("SELECT code, name FROM wilayah WHERE level = 'kabupaten'").all().map((r) => [r.code, r.name]));
  const cityCodes = [...new Set(rows.filter((r) => r.indicator === 'inflation_yoy_regency').map((r) => r.region_code))].sort();
  return {
    periods, latest: periods.at(-1), provinces,
    get: (ind, code, p) => m.get(`${ind}|${code}|${p}`),
    cities: (prov) => cityCodes.filter((c) => c.startsWith(`${prov}.`)).map((c) => ({ code: c, name: names.get(c) }))
  };
}

// Monthly line chart: the region as the main line with the last value marked; the optional reference line (national) is dashed and muted.
export function monthChart({ pts, ref, aria }) {
  const W = 640, H = 250, L = 64, R = 18, T = 40, B = 40;
  const per = pts.map((x) => x[0]);
  const vals = [...pts.map((x) => x[1]), ...(ref ?? []).map((x) => x[1])];
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const X = (p) => L + (per.indexOf(p) / Math.max(1, per.length - 1)) * (W - L - R);
  const Y = (v) => H - B - ((v - lo) / (hi - lo || 1)) * (H - B - T);
  const f = (n) => Math.round(n * 10) / 10;
  const path = (a) => a.map(([p, v]) => `${f(X(p))},${f(Y(v))}`).join(' ');
  const ticks = [lo, (lo + hi) / 2, hi];
  const grid = ticks.map((v) => `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${f(Y(v))}" y2="${f(Y(v))}"/><text class="ch-txt" x="${L - 8}" y="${f(Y(v) + 4)}" text-anchor="end">${n1.format(v)}%</text>`).join('');
  const zero = lo < 0 && hi > 0 ? `<line class="ch-zero" x1="${L}" x2="${W - R}" y1="${f(Y(0))}" y2="${f(Y(0))}"/>` : '';
  const xl = per.filter((p, i) => p.endsWith('-01') || i === per.length - 1).map((p) => ({ p, a: p === per.at(-1) && per.length > 1 ? 'end' : p === per[0] ? 'start' : 'middle' }));
  const xs = xl.filter((x, i) => !(i === xl.length - 2 && xl.at(-1).p !== x.p && per.indexOf(xl.at(-1).p) - per.indexOf(x.p) < 5)).map((x) => `<text class="ch-txt" x="${f(X(x.p))}" y="${H - 10}" text-anchor="${x.a}">${MONTHS[Number(x.p.slice(5)) - 1].slice(0, 3)} ${x.p.slice(0, 4)}</text>`).join('');
  const last = pts.at(-1), cx = X(last[0]);
  return `<figure class="spark"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}">${grid}${zero}${ref ? `<polyline class="ch-line ch-nat" fill="none" points="${path(ref)}"/>` : ''}<polyline class="ch-line" fill="none" points="${path(pts)}"/><circle class="ch-dot" cx="${f(cx)}" cy="${f(Y(last[1]))}" r="5.5"/><text class="ch-val" x="${f(cx)}" y="${f(Y(last[1]) - 12)}" text-anchor="end">${pc(last[1])}</text>${xs}</svg>${ref ? '<figcaption>Garis penuh: wilayah ini. Garis putus-putus: Indonesia.</figcaption>' : ''}</figure>`;
}

const src = `<a href="https://webapi.bps.go.id/" rel="noopener">BPS WebAPI</a>`;
const table = (head, rows) => `<div class="table-scroll"><table class="flat"><thead><tr>${head.map(([h, c]) => `<th scope="col"${c ? ` class="${c}"` : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const apiBlock = (cmd) => `<h2>Ambil lewat API</h2><p>Angka yang sama tersedia sebagai JSON, tanpa kunci API.</p><div class="code-panel"><div class="code-panel-header"><span class="code-label">curl</span><button type="button" class="copy-btn" hidden>Salin</button></div><pre><code>${esc(cmd)}</code></pre></div>`;
export const NOTE = 'Tahun dasar 2022=100: sejak 2024 BPS menghitung IHK dari pola konsumsi hasil Survei Biaya Hidup 2022 di 38 provinsi. Deret ini dimulai Januari 2024. Diperbarui manual setiap bulan.';

export async function build({ db, origin, out }) {
  const d = load(db);
  const P = d.latest, first = d.periods[0];
  const cat = CATALOG.stats;
  const write = (path, html) => { const file = join(out, path, 'index.html'); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, html.replaceAll('__ORIGIN__', origin)); };
  const regions = [{ code: '00', name: 'Indonesia', slug: 'indonesia' }, ...d.provinces];
  const prov = regions.slice(1);
  const rank = new Map(prov.map((p) => [p.code, d.get('inflation_yoy', p.code, P)]).sort((a, b) => b[1] - a[1]).map(([c], i) => [c, i + 1]));
  const lastmod = JSON.parse(readFileSync(join(ROOT, 'data/bps-inflation-indicators.json'), 'utf8')).retrieved;
  const sitemap = [{ loc: `${origin}/inflasi/`, lastmod }];
  const nat = (ind, p) => d.get(ind, '00', p);

  for (const r of regions) {
    const isNat = r.code === '00';
    const g = (ind, p = P) => d.get(ind, r.code, p);
    const yoy = g('inflation_yoy'), mom = g('inflation_mom'), ytd = g('inflation_ytd'), cpi = g('cpi');
    const diff = yoy - nat('inflation_yoy', P);
    const path = `/inflasi/${r.slug}/`;
    const title = `Inflasi ${r.name} ${label(P)}: ${pc(yoy)} year on year`;
    const desc = `Inflasi tahunan ${r.name} ${label(P)} sebesar ${pc(yoy)} (year on year), bulanan ${pc(mom)} dan IHK ${n2.format(cpi)} (2022=100). Deret ${label(first)} sampai ${label(P)} dan sumber BPS ada di halaman.`;
    const pts = d.periods.map((p) => [p, g('inflation_yoy', p)]).filter((x) => x[1] !== undefined);
    const cmp = isNat ? '' : ` Angka ini ${Math.abs(diff) < 0.005 ? 'sama dengan' : `${n2.format(Math.abs(diff))} poin persentase ${diff > 0 ? 'di atas' : 'di bawah'}`} angka nasional (${pc(nat('inflation_yoy', P))}) dan berada di peringkat ${rank.get(r.code)} dari ${prov.length} provinsi, dari yang tertinggi.`;
    const tbl = table([['Bulan'], ['Tahunan (YoY)', 'num'], ['Bulanan (MtM)', 'num'], ['Sejak Desember (YtD)', 'num'], ['IHK', 'num'], ...(isNat ? [] : [['YoY Indonesia', 'num']])],
      [...d.periods].reverse().map((p) => `<tr><th scope="row">${label(p)}</th><td class="num">${pc(g('inflation_yoy', p))}</td><td class="num">${pc(g('inflation_mom', p))}</td><td class="num">${pc(g('inflation_ytd', p))}</td><td class="num">${n2.format(g('cpi', p))}</td>${isNat ? '' : `<td class="num">${pc(nat('inflation_yoy', p))}</td>`}</tr>`));
    const cities = isNat ? [] : d.cities(r.code).filter((c) => d.get('inflation_yoy_regency', c.code, P) !== undefined);
    const cityBlock = cities.length ? `<h2>Kota dan kabupaten yang diukur BPS</h2><p>BPS menghitung inflasi tahunan di ${cities.length} kota IHK di provinsi ini. Angkanya lebih sempit daripada angka provinsi dan hanya mencakup kota itu.</p>${table([['Kabupaten/kota'], ['Tahunan (YoY)', 'num']], cities.sort((a, b) => d.get('inflation_yoy_regency', b.code, P) - d.get('inflation_yoy_regency', a.code, P)).map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${pc(d.get('inflation_yoy_regency', c.code, P))}</td></tr>`))}` : '';
    const api = `__ORIGIN__/v1/stats/series?indicator=inflation_yoy&region_code=${r.code}`;
    const card = (href, k, t) => `<a class="ui-card rel" href="${href}"><span class="label">${k}</span><b>${t}</b></a>`;
    const body = `<h1>Inflasi ${esc(r.name)} ${label(P)}</h1>
<p class="lead">Inflasi tahunan ${esc(r.name)} pada ${label(P)} adalah <strong>${pc(yoy)}</strong> dibanding ${label(`${Number(P.slice(0, 4)) - 1}${P.slice(4)}`)}; secara bulanan ${pc(mom)}.${cmp}</p>
<section class="headline" aria-label="Angka utama"><div class="ui-card hl-fig"><span class="label">Inflasi tahunan (YoY)</span><span class="ui-figure">${pc(yoy)}</span><span class="ui-figure-note">${label(P)}</span><p class="hl-tag"><span class="ui-tag">Bulanan ${pc(mom)}</span> <span class="ui-tag">Sejak Desember ${pc(ytd)}</span></p></div>
<dl class="ui-card hl-facts"><div><dt>Indeks Harga Konsumen</dt><dd>${n2.format(cpi)} (2022=100)</dd></div><div><dt>Periode</dt><dd>${label(P)}</dd></div><div><dt>Dasar</dt><dd>${esc(NOTE)}</dd></div><div><dt>Sumber resmi</dt><dd>Badan Pusat Statistik, ${src}, variabel 2262, 2263, 2387 dan 2261</dd></div></dl></section>
<h2>Inflasi tahunan ${label(first)} sampai ${label(P)}</h2>
${monthChart({ pts, ref: isNat ? null : d.periods.map((p) => [p, nat('inflation_yoy', p)]), aria: `Grafik inflasi tahunan ${r.name}: ${pc(pts[0][1])} pada ${label(first)} dan ${pc(yoy)} pada ${label(P)}` })}
<h2>Angka per bulan</h2>${tbl}
${cityBlock}
<h2>Terkait</h2><div class="rels">${card(`/peta.html#stat/inflation_yoy/${P}`, 'Peta', 'Inflasi tahunan per provinsi')}${card(`/grafik.html#d=inflasi${isNat ? '' : `&ip=${r.code}`}`, 'Grafik', 'Bandingkan dengan provinsi lain')}${card('/inflasi/', 'Inflasi', 'Semua provinsi')}${card(`/sorotan/inflasi-${P}/`, 'Sorotan', `Inflasi ${label(P)}`)}</div>
${apiBlock(`curl "${api}"`)}`;
    write(path, pageHtml({
      path, title, desc, crumbs: [['Beranda', '/'], ['Inflasi', '/inflasi/'], [r.name, path]], body,
      graph: [{ '@type': 'Dataset', name: `Inflasi dan IHK ${r.name}, ${label(first)} sampai ${label(P)}`, description: desc, url: `__ORIGIN__${path}`, inLanguage: 'id', temporalCoverage: `${first}/${P}`, spatialCoverage: r.name, isBasedOn: 'https://webapi.bps.go.id/', creator: BPS_ORG, publisher: REFNUSA_ORG, license: licenceOf(cat), isAccessibleForFree: true, distribution: [{ '@type': 'DataDownload', name: 'API JSON', encodingFormat: 'application/json', contentUrl: api }] }]
    }));
    sitemap.push({ loc: `${origin}${path}`, lastmod });
  }

  /* ---- index ---- */
  const ord = [...prov].sort((a, b) => rank.get(a.code) - rank.get(b.code));
  const idxBody = `<h1>Inflasi per provinsi</h1>
<p class="lead">Inflasi tahunan Indonesia ${label(P)} sebesar ${pc(nat('inflation_yoy', P))}, bulanan ${pc(nat('inflation_mom', P))}. Tabel ini memuat ${prov.length} provinsi, diurutkan dari inflasi tahunan tertinggi, dengan deret ${label(first)} sampai ${label(P)} di halaman masing-masing.</p>
${table([['Peringkat', 'num'], ['Provinsi'], ['Tahunan (YoY)', 'num'], ['Bulanan (MtM)', 'num'], ['Sejak Desember (YtD)', 'num'], ['IHK', 'num']], [
    `<tr><td class="num">-</td><td><a href="/inflasi/indonesia/">Indonesia</a></td><td class="num">${pc(nat('inflation_yoy', P))}</td><td class="num">${pc(nat('inflation_mom', P))}</td><td class="num">${pc(nat('inflation_ytd', P))}</td><td class="num">${n2.format(nat('cpi', P))}</td></tr>`,
    ...ord.map((r) => `<tr><td class="num">${rank.get(r.code)}</td><td><a href="/inflasi/${r.slug}/">${esc(r.name)}</a></td><td class="num">${pc(d.get('inflation_yoy', r.code, P))}</td><td class="num">${pc(d.get('inflation_mom', r.code, P))}</td><td class="num">${pc(d.get('inflation_ytd', r.code, P))}</td><td class="num">${n2.format(d.get('cpi', r.code, P))}</td></tr>`)])}
<p class="note"><b>Catatan:</b> ${esc(NOTE)} Sumber: Badan Pusat Statistik, ${src}. <a href="/data/${cat.slug}/">Data lengkap dan unduhan: ${esc(cat.title)}</a></p>
<h2>Terkait</h2><div class="rels"><a class="ui-card rel" href="/peta.html#stat/inflation_yoy/${P}"><span class="label">Peta</span><b>Inflasi tahunan per provinsi</b></a><a class="ui-card rel" href="/grafik.html#d=inflasi"><span class="label">Grafik</span><b>Inflasi dan IHK</b></a><a class="ui-card rel" href="/sorotan/inflasi-${P}/"><span class="label">Sorotan</span><b>Inflasi ${label(P)}</b></a></div>
${apiBlock(`curl "__ORIGIN__/v1/stats/values?indicator=inflation_yoy"`)}`;
  const idxDesc = `Inflasi tahunan, bulanan dan IHK ${prov.length} provinsi pada ${label(P)} dari BPS, diurutkan dari yang tertinggi, dengan halaman deret ${label(first)} sampai ${label(P)} untuk setiap provinsi.`;
  write('/inflasi/', pageHtml({
    path: '/inflasi/', title: `Inflasi per provinsi ${label(P)} | Refnusa`, desc: idxDesc, crumbs: [['Beranda', '/'], ['Inflasi', '/inflasi/']], body: idxBody,
    graph: [{ '@type': 'Dataset', name: `Inflasi dan IHK 38 provinsi, ${label(first)} sampai ${label(P)}`, description: idxDesc, url: '__ORIGIN__/inflasi/', inLanguage: 'id', temporalCoverage: `${first}/${P}`, spatialCoverage: 'Indonesia', isBasedOn: 'https://webapi.bps.go.id/', creator: BPS_ORG, publisher: REFNUSA_ORG, license: licenceOf(cat), isAccessibleForFree: true, distribution: [{ '@type': 'DataDownload', name: 'API JSON', encodingFormat: 'application/json', contentUrl: '__ORIGIN__/v1/stats/values?indicator=inflation_yoy' }] }]
  }));
  return { inflasi: sitemap };
}

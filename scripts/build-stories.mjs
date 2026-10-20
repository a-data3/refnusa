// Sorotan data stories: /sorotan/ and five finding pages. Called by build-site.mjs as build({ db, origin, out, today });
// every figure is read from the DB passed in, so a page can never drift from the data it ships with.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageHtml, esc, rp, dateId } from './shell.mjs';
import { lineChart } from './build-pages.mjs';
import * as infl from './build-inflation.mjs';
import { unitsFor, timesFor, COMPARE_CAVEAT } from '../site/purchasing.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CATALOG = JSON.parse(readFileSync(join(ROOT, 'data/catalog.json'), 'utf8'));
const PUBLISHED = '2026-10-15';
// The five stories and the catalogue datasets each one uses: the stories link their datasets, the /data/ pages link their stories.
export const STORIES = [
  { path: '/sorotan/umk-tertinggi-2026/', title: 'UMK 2026 tertinggi di Indonesia', uses: ['wages_umk'] },
  { path: '/sorotan/kenaikan-ump-1997-2026/', title: 'Kenaikan UMP 1997 sampai 2026', uses: ['wages_ump'] },
  { path: '/sorotan/harga-beras-per-provinsi/', title: 'Harga beras per provinsi', uses: ['food_prices'] },
  { path: '/sorotan/daya-beli-ump-2026/', title: 'Daya beli UMP 2026', uses: ['wages_ump', 'food_prices', 'stats'] },
  { path: '/sorotan/selisih-umk-dalam-provinsi-2026/', title: 'Selisih UMK dalam satu provinsi, 2026', uses: ['wages_umk'] },
  // The path and title follow the newest month in data/bps-inflation.tsv, so a monthly refresh moves the story without editing this file.
  { path: `/sorotan/inflasi-${infl.latestPeriod()}/`, title: `Inflasi Indonesia ${infl.label(infl.latestPeriod())}`, uses: ['stats'], published: '2026-10-20' }
];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ALIAS = { 'Daerah Khusus Ibukota Jakarta': 'DKI Jakarta', 'Daerah Istimewa Yogyakarta': 'DI Yogyakarta' };
const nf = new Intl.NumberFormat('id-ID');
const n1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const ext = (label, url) => `<a href="${esc(url)}" rel="noopener">${esc(label)}</a>`;
const bar = (v, max) => `<td class="bar"><i class="w${Math.round((v / max) * 20)}"></i></td>`;
const table = (head, rows) => `<div class="table-scroll"><table class="flat"><thead><tr>${head.map(([h, cls]) => `<th scope="col"${cls ? ` class="${cls}"` : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const fig = (label, value, note) => `<div class="ui-card"><span class="label">${label}</span><span class="ui-figure">${value}</span><span class="ui-figure-note">${note}</span></div>`;
const figs = (...cards) => `<div class="figs">${cards.join('')}</div>`;
const apiBlock = (cmd) => `<h2>Ambil lewat API</h2><p>Angka yang sama tersedia sebagai JSON, tanpa kunci API.</p><div class="code-panel"><div class="code-panel-header"><span class="code-label">curl</span><button type="button" class="copy-btn" hidden>Salin</button></div><pre><code>${esc(cmd)}</code></pre></div>`;
const caveat = (id) => CATALOG[id].caveat;
const sourceItem = (id) => `<li>${ext(`${CATALOG[id].source_label}: ${CATALOG[id].publisher}`, CATALOG[id].source_url)}</li>`;
const notes = (...items) => `<h2>Catatan</h2><ul>${items.map((t) => `<li>${t}</li>`).join('')}</ul>`;
const method = (...paras) => `<h2>Cara menghitung</h2>${paras.map((t) => `<p>${t}</p>`).join('')}`;

export async function build({ db, origin, out, today }) {
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const provinces = all("SELECT code, name FROM wilayah WHERE level = 'provinsi' ORDER BY code").map((p) => { const name = ALIAS[p.name] ?? p.name; return { code: p.code, name, slug: slug(name) }; });
  const provBy = new Map(provinces.map((p) => [p.code, p]));
  const umpPage = (code) => `/ump/2026/${provBy.get(code).slug}/`;

  const stories = [];
  const add = (s) => stories.push(s);

  /* ---- 1. UMK 2026 tertinggi ---- */
  {
    const rows = all("SELECT u.regency_code, w.name, u.province_code, u.amount_idr, u.source_url FROM wages_umk u JOIN wilayah w ON w.code = u.regency_code WHERE u.year = 2026 ORDER BY u.amount_idr DESC, w.name").map((r) => ({ ...r, slug: slug(r.name) }));
    const hi = rows[0], lo = rows.at(-1), med = median(rows.map((r) => r.amount_idr));
    const ratio = timesFor(hi.amount_idr, lo.amount_idr);
    const body = `<h1>UMK 2026 tertinggi di Indonesia</h1>
<p class="lead">${esc(hi.name)} punya UMK 2026 tertinggi, ${rp(hi.amount_idr)} per bulan, ${n1.format(ratio)} kali ${esc(lo.name)} yang terendah (${rp(lo.amount_idr)}). Peringkat ini memuat ${rows.length} kabupaten/kota yang UMK 2026-nya tercatat dengan dokumen sumber.</p>
${figs(fig('Tertinggi', rp(hi.amount_idr), esc(hi.name)), fig('Terendah', rp(lo.amount_idr), esc(lo.name)), fig('Median', rp(med), `dari ${rows.length} kabupaten/kota`), fig('Tertinggi dibanding terendah', `${n1.format(ratio)} kali`, 'dibulatkan ke bawah'))}
<h2>Peringkat ${rows.length} kabupaten/kota</h2>
${table([['Peringkat', 'num'], ['Kabupaten/kota'], ['Provinsi'], ['UMK 2026 per bulan', 'num'], ['Skala'], ['Sumber']], rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td><a href="/umk/2026/${r.slug}/">${esc(r.name)}</a></td><td>${esc(provBy.get(r.province_code)?.name ?? r.province_code)}</td><td class="num">${rp(r.amount_idr)}</td>${bar(r.amount_idr, hi.amount_idr)}<td>${ext('Sumber resmi', r.source_url)}</td></tr>`))}
${method(`Urutan memakai UMK 2026 per bulan dari tabel kami, dari yang terbesar. Median adalah nilai tengah ${rows.length} angka (rata-rata dua nilai tengah bila jumlahnya genap, dibulatkan ke rupiah). Perbandingan tertinggi dengan terendah dibagi lalu dibulatkan ke bawah satu desimal.`)}
${notes(esc(caveat('wages_umk')), 'UMK adalah upah bruto bulanan sebelum potongan dan belum menghitung upah sektoral. Peringkat ini bukan peringkat kesejahteraan.', 'Daerah tanpa angka dalam tabel ini belum punya dokumen sumber yang kami baca; ketiadaannya bukan berarti UMK-nya rendah.')}
<h2>Sumber resmi</h2><ul>${sourceItem('wages_umk')}<li>Setiap baris di atas menaut ke dokumen sumbernya.</li></ul>
<p>Lihat juga <a href="/umk/2026/">UMK 2026 per kabupaten/kota</a> dan <a href="/peta.html#umk/2026">peta upah minimum</a>.</p>
${apiBlock('curl "__ORIGIN__/v1/wages/umk?year=2026"')}`;
    add({ path: '/sorotan/umk-tertinggi-2026/', title: 'UMK 2026 tertinggi di Indonesia', desc: `${hi.name} memimpin dengan ${rp(hi.amount_idr)} per bulan. Peringkat ${rows.length} kabupaten/kota dengan sumber resmi setiap angka.`, body, dataDate: PUBLISHED, hub: `${hi.name}: ${rp(hi.amount_idr)} per bulan, tertinggi dari ${rows.length} kabupaten/kota.` });
  }

  /* ---- 2. Kenaikan UMP 1997 sampai 2026 ---- */
  {
    const rows = all('SELECT province_code, province_name, year, amount_idr, source_url FROM wages_ump ORDER BY year, province_code');
    const years = [...new Set(rows.map((r) => r.year))];
    const byYear = new Map(years.map((y) => [y, rows.filter((r) => r.year === y)]));
    const series = years.map((y) => ({ year: y, row: { amount_idr: median(byYear.get(y).map((r) => r.amount_idr)) } }));
    const first = series[0], last = series.at(-1), nFirst = byYear.get(first.year).length, nLast = byYear.get(last.year).length;
    const grow = timesFor(last.row.amount_idr, first.row.amount_idr);
    const gap = [];
    for (let i = 1; i < years.length; i++) if (years[i] - years[i - 1] > 1) for (let y = years[i - 1] + 1; y < years[i]; y++) gap.push(y);
    const prov = provinces.map((p) => {
      const s = rows.filter((r) => r.province_code === p.code);
      return s.length ? { ...p, a: s[0], b: s.at(-1) } : null;
    }).filter(Boolean);
    const long = prov.filter((p) => p.a.year < 2026).map((p) => ({ ...p, times: timesFor(p.b.amount_idr, p.a.amount_idr) })).sort((x, y) => y.times - x.times || x.name.localeCompare(y.name));
    const only26 = prov.filter((p) => p.a.year === 2026);
    const top = long[0], bot = long.at(-1), maxT = top.times;
    const body = `<h1>Kenaikan UMP 1997 sampai 2026</h1>
<p class="lead">Median UMP provinsi naik dari ${rp(first.row.amount_idr)} pada ${first.year} (${nFirst} provinsi) menjadi ${rp(last.row.amount_idr)} pada ${last.year} (${nLast} provinsi), atau ${n1.format(grow)} kali dalam rupiah berjalan.${gap.length ? ` Angka tahun ${gap.join(', ')} tidak ada di data kami, sehingga garis grafik terputus di sana.` : ''}</p>
${figs(fig(`Median ${first.year}`, rp(first.row.amount_idr), `${nFirst} provinsi`), fig(`Median ${last.year}`, rp(last.row.amount_idr), `${nLast} provinsi`), fig('Kenaikan median', `${n1.format(grow)} kali`, 'rupiah berjalan, dibulatkan ke bawah'), fig('Kenaikan terbesar', `${n1.format(top.times)} kali`, `${esc(top.name)}, ${top.a.year} ke 2026`))}
<h2>Median UMP per tahun</h2>
${lineChart(series, 2026, 'Median UMP provinsi per bulan')}
<details><summary>Tabel median per tahun</summary>${table([['Tahun', 'num'], ['Jumlah provinsi', 'num'], ['Median UMP per bulan', 'num']], series.map((s) => `<tr><td class="num">${s.year}</td><td class="num">${byYear.get(s.year).length}</td><td class="num">${rp(s.row.amount_idr)}</td></tr>`))}</details>
<h2>Setiap provinsi: tahun pertama dibanding 2026</h2>
${table([['Provinsi'], ['Tahun awal', 'num'], ['UMP tahun awal', 'num'], ['UMP 2026', 'num'], ['Naik', 'num'], ['Skala'], ['Sumber']], long.map((p) => `<tr><td><a href="${umpPage(p.code)}">${esc(p.name)}</a></td><td class="num">${p.a.year}</td><td class="num">${rp(p.a.amount_idr)}</td><td class="num">${rp(p.b.amount_idr)}</td><td class="num">${n1.format(p.times)} kali</td>${bar(p.times, maxT)}<td>${ext(`Sumber ${p.a.year}`, p.a.source_url)} ${ext('Sumber 2026', p.b.source_url)}</td></tr>`))}
${only26.length ? `<p>Provinsi yang baru punya UMP pada 2026 tidak dihitung kenaikannya: ${only26.map((p) => `<a href="${umpPage(p.code)}">${esc(p.name)}</a>`).join(', ')}.</p>` : ''}
${method(`Median setiap tahun adalah nilai tengah UMP semua provinsi yang tercatat pada tahun itu (rata-rata dua nilai tengah bila jumlahnya genap, dibulatkan ke rupiah). Kenaikan adalah angka akhir dibagi angka awal, dibulatkan ke bawah satu desimal. Tahun awal setiap provinsi adalah tahun tertua yang ada di tabel kami.`)}
${notes(esc(caveat('wages_ump')), 'Angka nominal dalam rupiah berjalan, tidak disesuaikan inflasi. Kenaikan beberapa kali lipat tidak berarti daya beli naik sebanyak itu.', `Jumlah provinsi berubah dari ${nFirst} menjadi ${nLast}, jadi median tahun-tahun awal dan akhir dihitung dari kumpulan provinsi yang berbeda. Provinsi yang terbentuk kemudian mulai dari tahun lebih akhir, sehingga kolom Naik tidak sebanding antarprovinsi.`, ...(gap.length ? [`Tahun ${gap.join(', ')} tidak ada di data kami.`] : []))}
<h2>Sumber resmi</h2><ul>${sourceItem('wages_ump')}<li>Setiap baris menaut ke tabel atau keputusan sumbernya.</li></ul>
<p>Lihat juga <a href="/ump/">daftar UMP</a> dan <a href="/grafik.html">grafik upah per provinsi</a>.</p>
${apiBlock('curl "__ORIGIN__/v1/wages/ump/history?province_code=31"')}`;
    add({ path: '/sorotan/kenaikan-ump-1997-2026/', title: 'Kenaikan UMP 1997 sampai 2026', desc: `Median UMP provinsi naik ${n1.format(grow)} kali dari ${first.year} ke ${last.year}, dengan grafik, tabel per provinsi dan sumber setiap angka.`, body, dataDate: PUBLISHED, hub: `Median UMP naik ${n1.format(grow)} kali, ${rp(first.row.amount_idr)} ke ${rp(last.row.amount_idr)}.` });
  }

  /* ---- food + wage data shared by stories 3 and 4 ---- */
  const food = all("SELECT province_code, market, price_idr, observed_on FROM food_prices_latest WHERE commodity = 'beras'");
  const obs = food[0].observed_on;
  const price = (market, code) => food.find((f) => f.market === market && f.province_code === code)?.price_idr ?? null;
  const foodCaveat = caveat('food_prices');
  const MKT = { modern: 'pasar modern', tradisional: 'pasar tradisional' };
  const nProv = (market) => food.filter((f) => f.market === market && f.province_code !== '00').length;

  /* ---- 3. Harga beras per provinsi ---- */
  {
    const rows = provinces.filter((p) => price('modern', p.code)).map((p) => ({ ...p, m: price('modern', p.code), t: price('tradisional', p.code) })).sort((a, b) => b.m - a.m || a.name.localeCompare(b.name));
    const none = provinces.filter((p) => !price('modern', p.code) && !price('tradisional', p.code));
    const hi = rows[0], lo = rows.at(-1), natM = price('modern', '00'), natT = price('tradisional', '00');
    const body = `<h1>Harga beras per provinsi</h1>
<p class="lead">Pada ${dateId(obs)}, harga beras di pasar modern berkisar dari ${rp(lo.m)} per kg di ${esc(lo.name)} sampai ${rp(hi.m)} per kg di ${esc(hi.name)}. Rata-rata nasional PIHPS ${rp(natM)} per kg di pasar modern dan ${rp(natT)} per kg di pasar tradisional.</p>
${figs(fig('Rata-rata nasional, pasar modern', rp(natM), `per kg, ${dateId(obs)}`), fig('Rata-rata nasional, pasar tradisional', rp(natT), `per kg, ${dateId(obs)}`), fig('Termahal, pasar modern', rp(hi.m), esc(hi.name)), fig('Termurah, pasar modern', rp(lo.m), esc(lo.name)))}
<h2>Harga per provinsi</h2>
<p>Diurutkan dari yang termahal di pasar modern, yang punya data ${nProv('modern')} provinsi. Pasar tradisional hanya punya data ${nProv('tradisional')} provinsi pada hari yang sama; selebihnya ditulis tidak ada data.</p>
${table([['Provinsi'], ['Pasar modern, Rp/kg', 'num'], ['Skala'], ['Pasar tradisional, Rp/kg', 'num'], ['Halaman']], rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${rp(r.m)}</td>${bar(r.m, hi.m)}<td class="num">${r.t ? rp(r.t) : 'tidak ada data'}</td><td><a href="${umpPage(r.code)}">UMP ${esc(r.name)} 2026</a></td></tr>`))}
${none.length ? `<p>Tidak ada data PIHPS untuk ${none.map((p) => esc(p.name)).join(', ')}.</p>` : ''}
${method('Harga adalah nilai kelompok komoditas Beras di PIHPS Nasional (Bank Indonesia) untuk satu provinsi pada hari pengamatan, dalam rupiah per kilogram. Kami menyalinnya tanpa mengolah. Rata-rata nasional adalah angka yang dihitung PIHPS sendiri, bukan rata-rata dari tabel ini.')}
${notes(esc(foodCaveat), `Pasar yang dipakai: pasar modern untuk urutan (${nProv('modern')} provinsi), pasar tradisional sebagai kolom pembanding (${nProv('tradisional')} provinsi). Keduanya bukan harga yang sama dan tidak boleh dijumlahkan atau dirata-ratakan.`, 'Kode provinsi PIHPS untuk Papua dan Papua Barat mengikuti batas sebelum 2022, jadi empat provinsi Papua yang lebih baru tidak punya baris.', 'Kami tidak membandingkan dengan harga eceran tertinggi (HET) beras. HET ditetapkan per wilayah (Keputusan Kepala Bapanas 299/2025) untuk beras medium dan premium, sedangkan angka PIHPS per provinsi tidak menyebut kelas mutu yang sama, jadi keduanya tidak disandingkan di sini. Angka HET ada di halaman data harga eceran tertinggi.', 'Satu hari pengamatan tidak menunjukkan tren, dan harga di pasar tertentu dapat berbeda dari angka provinsi.')}
<h2>Sumber resmi</h2><ul>${sourceItem('food_prices')}</ul>
<p>Lihat juga <a href="/sorotan/daya-beli-ump-2026/">daya beli UMP 2026</a>.</p>
${apiBlock('curl "__ORIGIN__/v1/food-prices/latest?commodity=beras&market=modern"')}`;
    add({ path: '/sorotan/harga-beras-per-provinsi/', title: 'Harga beras per provinsi', desc: `Harga beras di pasar modern dan tradisional per provinsi pada ${dateId(obs)}, dari PIHPS Nasional Bank Indonesia.`, body, dataDate: obs, hub: `Beras pasar modern ${rp(lo.m)} sampai ${rp(hi.m)} per kg pada ${dateId(obs)}.` });
  }

  /* ---- 4. Daya beli UMP 2026 ---- */
  {
    const period = all("SELECT MAX(period) AS p FROM stats WHERE indicator = 'poverty_line_total'")[0].p;
    const pov = (code) => all("SELECT value FROM stats WHERE indicator = 'poverty_line_total' AND period = ? AND region_code = ?", period, code)[0]?.value ?? null;
    const [py, pm] = period.split('-').map(Number);
    const periodLabel = `${['Maret', 'September'][pm === 3 ? 0 : 1]} ${py}`;
    const ump = new Map(all('SELECT province_code, amount_idr, source_url FROM wages_ump WHERE year = 2026').map((r) => [r.province_code, r]));
    const rows = provinces.filter((p) => ump.has(p.code)).map((p) => {
      const w = ump.get(p.code).amount_idr, m = price('modern', p.code), t = price('tradisional', p.code), line = pov(p.code);
      return { ...p, w, kgM: m ? unitsFor(w, m) : null, kgT: t ? unitsFor(w, t) : null, times: line ? timesFor(w, line) : null, src: ump.get(p.code).source_url };
    }).sort((a, b) => (b.kgM ?? -1) - (a.kgM ?? -1) || a.name.localeCompare(b.name));
    const withData = rows.filter((r) => r.kgM !== null), none = rows.filter((r) => r.kgM === null);
    const hi = withData[0], lo = withData.at(-1);
    const tm = rows.filter((r) => r.times !== null).sort((a, b) => b.times - a.times), tHi = tm[0], tLo = tm.at(-1);
    const body = `<h1>Daya beli UMP 2026</h1>
<p class="lead">UMP 2026 per bulan setara ${nf.format(hi.kgM)} kg beras pasar modern di ${esc(hi.name)} dan ${nf.format(lo.kgM)} kg di ${esc(lo.name)}, menurut harga PIHPS ${dateId(obs)}. Sebagai kelipatan garis kemiskinan per orang (${periodLabel}), UMP berkisar dari ${n1.format(tLo.times)} kali di ${esc(tLo.name)} sampai ${n1.format(tHi.times)} kali di ${esc(tHi.name)}.</p>
${figs(fig('Beras terbanyak', `${nf.format(hi.kgM)} kg`, `${esc(hi.name)}, pasar modern`), fig('Beras tersedikit', `${nf.format(lo.kgM)} kg`, `${esc(lo.name)}, pasar modern`), fig('Kelipatan garis kemiskinan tertinggi', `${n1.format(tHi.times)} kali`, esc(tHi.name)), fig('Kelipatan terendah', `${n1.format(tLo.times)} kali`, esc(tLo.name)))}
<h2>Peringkat provinsi</h2>
<p>Diurutkan dari kilogram beras pasar modern terbanyak. Provinsi tanpa harga PIHPS ada di bagian bawah.</p>
${table([['Provinsi'], ['UMP 2026 per bulan', 'num'], ['Beras, pasar modern', 'num'], ['Skala'], ['Beras, pasar tradisional', 'num'], [`Kali garis kemiskinan (${periodLabel})`, 'num'], ['Sumber UMP']], rows.map((r) => `<tr><td><a href="${umpPage(r.code)}">${esc(r.name)}</a></td><td class="num">${rp(r.w)}</td><td class="num">${r.kgM === null ? 'tidak ada data PIHPS' : `${nf.format(r.kgM)} kg`}</td>${r.kgM === null ? '<td class="bar"></td>' : bar(r.kgM, hi.kgM)}<td class="num">${r.kgT === null ? (r.kgM === null ? 'tidak ada data PIHPS' : 'tidak ada data') : `${nf.format(r.kgT)} kg`}</td><td class="num">${r.times === null ? 'tidak ada data' : `${n1.format(r.times)} kali`}</td><td>${ext('Sumber resmi', r.src)}</td></tr>`))}
${method(`Kilogram beras adalah UMP 2026 per bulan dibagi harga beras per kilogram PIHPS Nasional (Bank Indonesia) di provinsi itu pada ${dateId(obs)}, dibulatkan ke bawah. Peringkat memakai pasar modern karena datanya mencakup ${nProv('modern')} provinsi; pasar tradisional hanya ${nProv('tradisional')} provinsi dan ditampilkan sebagai pembanding. Kelipatan garis kemiskinan adalah UMP dibagi garis kemiskinan total BPS ${periodLabel} untuk provinsi itu (rupiah per orang per bulan), dibulatkan ke bawah satu desimal.`)}
${notes(esc(foodCaveat), esc(caveat('wages_ump')), 'Ini perbandingan dua angka resmi, bukan perkiraan biaya hidup. Harga adalah angka provinsi pada satu hari, bukan harga di kabupaten atau kota tertentu, dan UMP adalah upah bruto sebelum potongan.', 'Garis kemiskinan dihitung per orang, sedangkan UMP adalah upah satu pekerja. Satu rumah tangga biasanya terdiri dari lebih dari satu orang, jadi kelipatan ini tidak berarti keluarga pekerja berada di atas garis kemiskinan.', 'Kode provinsi PIHPS untuk Papua dan Papua Barat mengikuti batas sebelum 2022. Papua Selatan, Papua Tengah, Papua Pegunungan dan Papua Barat Daya tidak punya baris PIHPS.')}
<h2>Sumber resmi</h2><ul>${sourceItem('wages_ump')}${sourceItem('food_prices')}${sourceItem('stats')}</ul>
<p>Lihat juga <a href="/sorotan/harga-beras-per-provinsi/">harga beras per provinsi</a> dan <a href="/ump/2026/">UMP 2026</a>.</p>
${apiBlock('curl "__ORIGIN__/v1/wages/ump?year=2026"')}`;
    add({ path: '/sorotan/daya-beli-ump-2026/', title: 'Daya beli UMP 2026', desc: `UMP 2026 dalam kilogram beras dan kelipatan garis kemiskinan di setiap provinsi, dari harga PIHPS ${dateId(obs)} dan data BPS.`, body, dataDate: obs, hub: `UMP 2026 setara ${nf.format(lo.kgM)} sampai ${nf.format(hi.kgM)} kg beras pasar modern.` });
  }

  /* ---- 5. Selisih UMK dalam provinsi ---- */
  {
    const umk = all("SELECT u.regency_code, w.name, u.province_code, u.amount_idr, u.source_url FROM wages_umk u JOIN wilayah w ON w.code = u.regency_code WHERE u.year = 2026").map((r) => ({ ...r, slug: slug(r.name) }));
    const rows = provinces.map((p) => {
      const k = umk.filter((r) => r.province_code === p.code).sort((a, b) => b.amount_idr - a.amount_idr || a.name.localeCompare(b.name));
      return k.length >= 3 ? { ...p, n: k.length, hi: k[0], lo: k.at(-1), gap: k[0].amount_idr - k.at(-1).amount_idr, ratio: timesFor(k[0].amount_idr, k.at(-1).amount_idr) } : null;
    }).filter(Boolean).sort((a, b) => b.gap - a.gap || a.name.localeCompare(b.name));
    const big = rows[0], small = rows.at(-1);
    const link = (r) => `<a href="/umk/2026/${r.slug}/">${esc(r.name)}</a>`;
    const body = `<h1>Selisih UMK dalam satu provinsi, 2026</h1>
<p class="lead">Selisih UMK 2026 tertinggi dan terendah dalam satu provinsi paling besar di ${esc(big.name)}: ${rp(big.gap)} per bulan, dari ${rp(big.lo.amount_idr)} di ${esc(big.lo.name)} sampai ${rp(big.hi.amount_idr)} di ${esc(big.hi.name)}. Yang paling kecil ada di ${esc(small.name)}, ${rp(small.gap)}. Hanya ${rows.length} provinsi yang punya tiga kabupaten/kota atau lebih dengan UMK 2026 tercatat.</p>
${figs(fig('Selisih terbesar', rp(big.gap), esc(big.name)), fig('Selisih terkecil', rp(small.gap), esc(small.name)), fig('Rasio terbesar', `${n1.format(Math.max(...rows.map((r) => r.ratio)))} kali`, esc(rows.reduce((a, b) => (b.ratio > a.ratio ? b : a)).name)), fig('Provinsi dibandingkan', nf.format(rows.length), 'minimal tiga kabupaten/kota'))}
<h2>Tertinggi dan terendah per provinsi</h2>
${table([['Provinsi'], ['Daerah', 'num'], ['Tertinggi'], ['Terendah'], ['Selisih per bulan', 'num'], ['Skala'], ['Tertinggi dibanding terendah', 'num'], ['Sumber']], rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${r.n}</td><td>${link(r.hi)} ${rp(r.hi.amount_idr)}</td><td>${link(r.lo)} ${rp(r.lo.amount_idr)}</td><td class="num">${rp(r.gap)}</td>${bar(r.gap, big.gap)}<td class="num">${n1.format(r.ratio)} kali</td><td>${ext('Tertinggi', r.hi.source_url)} ${ext('Terendah', r.lo.source_url)}</td></tr>`))}
${method('Untuk setiap provinsi, kami mengambil semua kabupaten/kota yang UMK 2026-nya ada di tabel kami, lalu mengurangi yang terendah dari yang tertinggi. Rasio adalah yang tertinggi dibagi yang terendah, dibulatkan ke bawah satu desimal. Provinsi dengan kurang dari tiga daerah tercatat tidak ditampilkan karena selisihnya tidak bermakna.')}
${notes(esc(caveat('wages_umk')), 'Selisih hanya antar daerah yang tercatat. Daerah yang belum kami muat bisa saja lebih tinggi atau lebih rendah, jadi angka tertinggi dan terendah di sini bukan pasti yang tertinggi dan terendah di provinsinya.', esc(COMPARE_CAVEAT), 'UMK adalah upah bruto bulanan sebelum potongan; biaya hidup tiap daerah berbeda dan tidak dihitung di sini.')}
<h2>Sumber resmi</h2><ul>${sourceItem('wages_umk')}<li>Setiap baris menaut ke dokumen sumber daerah tertinggi dan terendah.</li></ul>
<p>Lihat juga <a href="/sorotan/umk-tertinggi-2026/">UMK 2026 tertinggi</a> dan <a href="/umk/2026/">UMK 2026 per kabupaten/kota</a>.</p>
${apiBlock('curl "__ORIGIN__/v1/wages/umk?year=2026"')}`;
    add({ path: '/sorotan/selisih-umk-dalam-provinsi-2026/', title: 'Selisih UMK dalam satu provinsi, 2026', desc: `Selisih UMK 2026 tertinggi dan terendah di ${rows.length} provinsi, terbesar ${rp(big.gap)} per bulan di ${big.name}.`, body, dataDate: PUBLISHED, hub: `Selisih terbesar ${rp(big.gap)} per bulan, di ${big.name}.` });
  }

  /* ---- 6. Inflasi bulan terbaru ---- */
  {
    const d = infl.load(db), P = d.latest, first = d.periods[0], yoy = (c, p = P) => d.get('inflation_yoy', c, p);
    const path = `/sorotan/inflasi-${P}/`;
    if (STORIES.at(-1).path !== path) throw new Error(`STORIES is out of date for ${path}`);
    const prov = d.provinces.map((p) => ({ ...p, v: yoy(p.code), mom: d.get('inflation_mom', p.code, P) })).sort((a, b) => b.v - a.v || a.name.localeCompare(b.name));
    const hi = prov[0], lo = prov.at(-1), hi5 = prov.slice(0, 5), lo5 = prov.slice(-5).reverse();
    const nat = yoy('00'), natMom = d.get('inflation_mom', '00', P), natYtd = d.get('inflation_ytd', '00', P);
    const ser = d.periods.map((p) => ({ p, v: yoy('00', p) }));
    const peak = ser.reduce((a, b) => (b.v > a.v ? b : a)), low = ser.reduce((a, b) => (b.v < a.v ? b : a));
    const yearAgo = ser.find((s) => s.p === `${Number(P.slice(0, 4)) - 1}${P.slice(4)}`);
    const above = prov.filter((p) => p.v > nat).length, neg = prov.filter((p) => p.v < 0);
    const max = Math.max(...prov.map((p) => p.v));
    const pcs = infl.pc, lab = infl.label;
    const cpiF = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const body = `<h1>Inflasi Indonesia ${lab(P)}</h1>
<p class="lead">Inflasi tahunan Indonesia ${lab(P)} sebesar ${pcs(nat)}, dengan ${pcs(natMom)} dari bulan sebelumnya. Yang tertinggi di ${esc(hi.name)} (${pcs(hi.v)}) dan yang terendah di ${esc(lo.name)} (${pcs(lo.v)}); ${above} dari ${prov.length} provinsi berada di atas angka nasional.</p>
${figs(fig('Nasional, tahunan', pcs(nat), `${lab(P)}, year on year`), fig('Nasional, bulanan', pcs(natMom), `${lab(P)}, month to month`), fig('Tertinggi', pcs(hi.v), esc(hi.name)), fig('Terendah', pcs(lo.v), esc(lo.name)))}
<h2>Arah inflasi nasional</h2>
<p>Inflasi tahunan nasional bergerak dari ${pcs(ser[0].v)} pada ${lab(first)} ke ${pcs(nat)} pada ${lab(P)}. Puncaknya ${pcs(peak.v)} pada ${lab(peak.p)}, titik terendahnya ${pcs(low.v)} pada ${lab(low.p)}${yearAgo ? `, dan setahun sebelumnya ${pcs(yearAgo.v)}` : ''}. Sejak Desember ${Number(P.slice(0, 4)) - 1} harga naik ${pcs(natYtd)} (year to date).</p>
${infl.monthChart({ pts: ser.map((s) => [s.p, s.v]), aria: `Grafik inflasi tahunan nasional ${lab(first)} sampai ${lab(P)}: dari ${pcs(ser[0].v)} ke ${pcs(nat)}` })}
<details><summary>Tabel inflasi nasional per bulan</summary>${table([['Bulan'], ['Tahunan (YoY)', 'num'], ['Bulanan (MtM)', 'num'], ['IHK', 'num']], [...d.periods].reverse().map((p) => `<tr><td>${lab(p)}</td><td class="num">${pcs(yoy('00', p))}</td><td class="num">${pcs(d.get('inflation_mom', '00', p))}</td><td class="num">${cpiF.format(d.get('cpi', '00', p))}</td></tr>`))}</details>
<h2>Lima provinsi tertinggi dan terendah</h2>
${table([['Peringkat', 'num'], ['Provinsi'], ['Tahunan (YoY)', 'num'], ['Bulanan (MtM)', 'num']], [...hi5.map((p, i) => `<tr><td class="num">${i + 1}</td><td><a href="/inflasi/${p.slug}/">${esc(p.name)}</a></td><td class="num">${pcs(p.v)}</td><td class="num">${pcs(p.mom)}</td></tr>`), ...lo5.map((p, i) => `<tr><td class="num">${prov.length - i}</td><td><a href="/inflasi/${p.slug}/">${esc(p.name)}</a></td><td class="num">${pcs(p.v)}</td><td class="num">${pcs(p.mom)}</td></tr>`)])}
<h2>Semua ${prov.length} provinsi</h2>
${table([['Peringkat', 'num'], ['Provinsi'], ['Tahunan (YoY)', 'num'], ['Skala'], ['Selisih dari nasional', 'num']], prov.map((p, i) => `<tr><td class="num">${i + 1}</td><td><a href="/inflasi/${p.slug}/">${esc(p.name)}</a></td><td class="num">${pcs(p.v)}</td>${bar(Math.max(p.v, 0), max)}<td class="num">${p.v - nat > 0 ? '+' : p.v - nat < 0 ? '-' : ''}${infl.pc(Math.abs(p.v - nat)).replace('%', '')} poin</td></tr>`))}
${method('Angka tahunan (year on year) adalah perubahan Indeks Harga Konsumen (IHK) dibanding bulan yang sama setahun sebelumnya; angka bulanan dibanding bulan sebelumnya; year to date dibanding Desember tahun lalu. Semuanya angka BPS yang kami salin tanpa diolah. Peringkat mengurutkan provinsi dari inflasi tahunan tertinggi; selisih dari nasional adalah angka provinsi dikurangi angka nasional BPS, dalam poin persentase. Yang kami hitung sendiri hanya peringkat, jumlah provinsi di atas nasional, serta puncak dan titik terendah dalam deret.')}
${notes(esc(infl.NOTE), 'Angka provinsi mencerminkan keranjang konsumsi provinsi itu sendiri, jadi inflasi tinggi di satu provinsi tidak berarti harga di sana paling mahal.', `Angka nasional adalah baris INDONESIA dari BPS, bukan rata-rata provinsi. ${neg.length ? `Ada ${neg.length} provinsi dengan inflasi tahunan negatif (deflasi) pada ${lab(P)}.` : 'Tidak ada provinsi dengan deflasi tahunan pada bulan ini.'}`, esc(caveat('stats')))}
<h2>Sumber resmi</h2><ul>${sourceItem('stats')}<li>Variabel 2262, 2263, 2387 dan 2261 pada WebAPI BPS, dibaca 20 Oktober 2026.</li></ul>
<p>Lihat juga <a href="/inflasi/">inflasi per provinsi</a>, <a href="/peta.html#stat/inflation_yoy/${P}">peta inflasi</a> dan <a href="/grafik.html#d=inflasi">grafik inflasi</a>.</p>
${apiBlock('curl "__ORIGIN__/v1/stats/values?indicator=inflation_yoy"')}`;
    add({ path, title: `Inflasi Indonesia ${lab(P)}`, desc: `Inflasi tahunan nasional ${lab(P)} sebesar ${pcs(nat)}; ${hi.name} tertinggi (${pcs(hi.v)}) dan ${lo.name} terendah (${pcs(lo.v)}). Tren ${lab(first)} sampai ${lab(P)} dengan sumber BPS.`, body, dataDate: '2026-10-20', published: '2026-10-20', hub: `Nasional ${pcs(nat)}; tertinggi ${hi.name} ${pcs(hi.v)}, terendah ${lo.name} ${pcs(lo.v)}.` });
  }

  /* ---- write ---- */
  const write = (path, html) => { const file = join(out, path, 'index.html'); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, html.replaceAll('__ORIGIN__', origin)); };
  const crumbs = (s) => [['Beranda', '/'], ['Sorotan data', '/sorotan/'], ...(s ? [[s.title, s.path]] : [])];
  for (const s of stories) {
    const meta = STORIES.find((x) => x.path === s.path);
    if (meta?.title !== s.title) throw new Error(`STORIES is out of date for ${s.path}`);
    s.body = s.body.replace('<h2>Ambil lewat API</h2>', `<h2>Data yang dipakai</h2><p>${meta.uses.map((id) => `<a href="/data/${CATALOG[id].slug}/">${esc(CATALOG[id].title)}</a>`).join(', ')}. Semua dataset ada di <a href="/data/">katalog data</a>.</p><h2>Ambil lewat API</h2>`);
    const modified = s.dataDate > (s.published ?? PUBLISHED) ? s.dataDate : (s.published ?? PUBLISHED);
    const article = { '@type': 'Article', headline: s.title, description: s.desc, inLanguage: 'id', datePublished: s.published ?? PUBLISHED, dateModified: modified, mainEntityOfPage: `__ORIGIN__${s.path}`, author: { '@type': 'Organization', name: 'Refnusa' }, publisher: { '@type': 'Organization', name: 'Refnusa', url: '__ORIGIN__/' } };
    s.html = pageHtml({ path: s.path, title: `${s.title} | Refnusa`, desc: s.desc, crumbs: crumbs(s), body: s.body, graph: [article], head: '<link rel="stylesheet" href="/sorotan.css">' });
    write(s.path, s.html);
  }
  const hubBody = `<h1>Sorotan data</h1>
<p class="lead">Enam temuan dari data resmi di Refnusa: upah minimum, harga pangan, garis kemiskinan dan inflasi. Setiap angka punya sumber, cara hitung dan catatan keterbatasannya.</p>
<div class="rels">${stories.map((s) => `<a class="ui-card rel" href="${s.path}"><span class="label">Sorotan</span><b>${esc(s.title)}</b><span class="muted">${esc(s.hub)}</span></a>`).join('')}</div>
<p>Data lengkapnya tersedia di <a href="/data/">katalog data</a>, <a href="/ump/">UMP</a>, <a href="/umk/">UMK</a> dan <a href="/peta.html">peta upah</a>.</p>`;
  write('/sorotan/', pageHtml({ path: '/sorotan/', title: 'Sorotan data | Refnusa', desc: 'Enam temuan dari data upah minimum, harga pangan, garis kemiskinan dan inflasi, dengan cara hitung dan sumber resmi.', crumbs: crumbs(), body: hubBody, graph: [{ '@type': 'CollectionPage', name: 'Sorotan data', inLanguage: 'id', url: '__ORIGIN__/sorotan/' }], head: '<link rel="stylesheet" href="/sorotan.css">' }));
  return { sorotan: [{ loc: `${origin}/sorotan/`, lastmod: today }, ...stories.map((s) => ({ loc: `${origin}${s.path}`, lastmod: s.dataDate > PUBLISHED ? s.dataDate : PUBLISHED }))] };
}

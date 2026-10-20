// node scripts/build-wage-history.mjs [sourcesDir]
// Writes data/ump-history.json and data/umk-history.json from the gathered tables under
// _local_state/sources/ (default: ../_local_state/sources next to the repo). Run again after the
// sources change; the two data files are committed, the sources are not.
//
// UMP: BPS yearly tables (table 220 for 1997-2020, table 2824 for 2021-2026). 2017 and Jawa Barat 2016 come
// from the committed data/ump-yearbook-2018.csv (BPS Statistik Indonesia 2018, Tabel 3.2.23, hlm. 129).
// UMK: BPS provincial-office tables (data/umk-bps-tables.csv, written by scripts/extract-bps-umk.mjs from the saved
// WebAPI responses, key-free) fill the region-years no decree or portal row covers; BPS 2026 rows go to data/umk-2026.json.
// UMK: governor decrees saved as .go.id PDFs; each row's digits were checked against the PDF text or
// the rendered page image (see HANDOVER/verify-wage-history.md).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = process.argv[2] ?? `${ROOT}../_local_state/sources`;
const read = (p) => readFileSync(p, 'utf8');
const json = (p) => JSON.parse(read(p));
const wil = read(`${ROOT}data/wilayah.tsv`).split('\n').map((l) => l.replace(/\r$/, '').split('\t'));
const provinces = wil.filter(([c]) => /^\d{2}$/.test(c));
const regencies = wil.filter(([c]) => /^\d{2}\.\d{2}$/.test(c));

/* ---------------- UMP ---------------- */
const BPS_NAME = { 'KEP BANGKA BELITUNG': 'KEPULAUAN BANGKA BELITUNG', 'KEP RIAU': 'KEPULAUAN RIAU', 'DKI JAKARTA': 'DAERAH KHUSUS IBUKOTA JAKARTA', 'DI YOGYAKARTA': 'DAERAH ISTIMEWA YOGYAKARTA' };
const provCode = (n) => {
  const k = n.toUpperCase().replace(/\./g, '').trim();
  const hit = provinces.find(([, name]) => name.toUpperCase() === (BPS_NAME[k] ?? k));
  return hit ? { code: hit[0], name: hit[1] } : null;
};
// First year each province existed (UU or Perpres creating it). BPS back-fills its parent's figure
// before that; those rows are dropped.
const EXISTS_FROM = { 82: 1999, 19: 2000, 36: 2000, 75: 2000, 21: 2002, 76: 2004, 92: 2003, 65: 2012, 93: 2022, 94: 2022, 95: 2022, 96: 2022 };
// Values the BPS table prints but that fail the checks in the verification note.
const DROP = {
  '96|2024': 'Papua Barat Daya 2024 prints the Papua value 4,024,270 and then falls 10% in 2025; not traceable'
};
// The 2016 web table prints Jawa Barat 2,250,000 (a transcription error); the yearbook figure replaces it.
const YEARBOOK_FIXES = new Set(['32|2016']);
const YEARBOOK = { instrument: 'BPS, Statistik Indonesia 2018, Tabel 3.2.23, hlm. 129', url: 'https://www.bps.go.id/id/publication/2018/07/03/5a963c1ea9b0fed6497d0845/statistik-indonesia-2018.html' };
const T220 = { id: 220, title: 'Upah Minimum Regional/Propinsi (Rupiah)', url: 'https://www.bps.go.id/id/statistics-table/2/MjIwIzI=/upah-minimum-regional-propinsi.html' };
const T2824 = { id: 2824, title: 'Upah Minimum Provinsi (UMP) per Bulan Menurut Provinsi di Indonesia (rupiah)', url: 'https://jateng.bps.go.id/id/statistics-table/2/MjgyNCMy/upah-minimum-provinsi--ump--per-bulan-menurut-provinsi-di-indonesia.html' };
const bpsAmount = (s) => (/^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '')) : s === '-' ? null : NaN);

export function buildUmp() {
  const decree = json(`${ROOT}data/ump-2026.json`);
  const have2026 = new Set(decree.rows.map((r) => r.province_code));
  const rows = [], dropped = [], disagreements = [];
  const files = [];
  for (let y = 1997; y <= 2025; y++) if (y !== 2017) files.push([y, `bps_ump_${y}.csv`]);
  files.push([2026, 'bps_ump_per_bulan_jateng_host_2026.csv']);
  for (const [year, file] of files) {
    const seen = new Set();
    for (const line of read(`${SRC}/wages_ump_history/bps/${file}`).split(/\r?\n/).slice(1).filter(Boolean)) {
      const m = line.match(/^(.*?),(\d{4}),"?([^"]*)"?$/);
      if (!m || Number(m[2]) !== year) throw new Error(`${file}: bad line ${line}`);
      if (m[1].toUpperCase() === 'INDONESIA') continue;
      const p = provCode(m[1]);
      if (!p) throw new Error(`${file}: unknown province ${m[1]}`);
      if (seen.has(p.code)) throw new Error(`${file}: ${p.code} twice`);
      seen.add(p.code);
      const amount = bpsAmount(m[3]);
      if (Number.isNaN(amount)) throw new Error(`${file}: unparsable amount ${line}`);
      if (amount === null) continue; // the table has no value
      const key = `${p.code}|${year}`;
      if (year < (EXISTS_FROM[p.code] ?? 0)) { dropped.push({ province_code: p.code, year, amount_idr: amount, reason: `${p.name} did not exist before ${EXISTS_FROM[p.code]}; BPS back-fills the parent province figure` }); continue; }
      if (YEARBOOK_FIXES.has(key)) continue;
      if (DROP[key]) { dropped.push({ province_code: p.code, year, amount_idr: amount, reason: DROP[key] }); continue; }
      if (year === 2026 && have2026.has(p.code)) {
        const d = decree.rows.find((r) => r.province_code === p.code).amount_idr;
        if (Math.abs(d - amount) >= 1) disagreements.push({ province_code: p.code, year, decree_idr: d, bps_idr: amount });
        continue; // the decree row stays primary
      }
      const t = year >= 2021 ? T2824 : T220;
      rows.push({
        province_code: p.code, province_name: p.name, year, amount_idr: amount,
        source_instrument: `BPS table ${t.id}, "${t.title}", year ${year}. BPS reports one amount per year; the effective date is taken as 1 January.`,
        effective_date: `${year}-01-01`, source_url: t.url
      });
    }
  }
  for (const line of read(`${ROOT}data/ump-yearbook-2018.csv`).trim().split('\n').slice(1).map((l) => l.trim())) {
    const [code, year, amount] = line.split(',');
    const p = provinces.find(([c]) => c === code);
    if (!p || !/^\d+$/.test(amount)) throw new Error(`ump-yearbook-2018.csv: bad line ${line}`);
    if (rows.some((r) => r.province_code === code && r.year === Number(year))) throw new Error(`ump-yearbook-2018.csv: ${code} ${year} already loaded`);
    rows.push({ province_code: code, province_name: p[1], year: Number(year), amount_idr: Number(amount), source_instrument: YEARBOOK.instrument, effective_date: `${year}-01-01`, source_url: YEARBOOK.url });
  }
  rows.sort((a, b) => a.province_code.localeCompare(b.province_code) || a.year - b.year);
  return { rows, dropped, disagreements };
}

/* ---------------- UMK ---------------- */
export const parseCsv = (t, min = 5) => {
  const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n') { r.push(f); rows.push(r); r = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || r.length) { r.push(f); rows.push(r); }
  return rows.slice(1).filter((x) => x.length > min);
};
// "Rp2.479.106,00", "4,725,479,00", "Rp. 3.867.295,41,-", "5.999.443": a final group of 1-2 digits is the sen.
export function parseAmount(s) {
  const t = s.replace(/Rp\.?/g, '').replace(/[\s]/g, '').replace(/,-$/, '');
  const m = t.match(/^(\d{1,3}(?:[.,]\d{3})*)(?:[.,](\d{1,2}))?$/);
  if (!m) return NaN;
  return Number(m[1].replace(/[.,]/g, '') + (m[2] ? `.${m[2]}` : ''));
}
const PROV = { 'Jawa Barat': { code: '32', gov: 'Jawa Barat' }, 'Jawa Tengah': { code: '33', gov: 'Jawa Tengah' }, 'Jawa Timur': { code: '35', gov: 'Jawa Timur' }, Riau: { code: '14', gov: 'Riau' }, Bali: { code: '51', gov: 'Bali' } };
// Decree number and signing/effect facts as printed in the saved document, per province and year.
const DECREE = {
  'Jawa Barat|2026': 'Nomor 561.7/Kep.862-Kesra/2025', 'Jawa Barat|2025': 'Nomor 561.7/Kep.798-Kesra/2024', 'Jawa Barat|2024': 'Nomor 561.7/Kep.804-Kesra/2023', 'Jawa Barat|2023': 'Nomor 561.7/Kep.776-Kesra/2022',
  'Jawa Tengah|2025': 'Nomor 561/45 Tahun 2024', 'Jawa Tengah|2024': 'Nomor 561/57 Tahun 2023', 'Jawa Tengah|2023': 'Nomor 561/54 Tahun 2022', 'Jawa Tengah|2022': 'Nomor 561/39 Tahun 2021',
  'Jawa Timur|2025': 'Nomor 100.3.3.1/775/KPTS/013/2024', 'Jawa Timur|2024': 'Nomor 188/656/KPTS/013/2023',
  'Riau|2024': 'Nomor Kpts.7618/XI/2023 (30 November 2023)'
};
const INSTRUMENT_OVERRIDE = { 'Bali|2024': 'Keputusan Gubernur Bali Nomor 999/03-M/HK/2023 tentang Upah Minimum Kabupaten/Kota Tahun 2024, ditetapkan 28 November 2023, Lampiran' };
const URL_OVERRIDE = { 'Riau|2024': 'https://jdih.riau.go.id/downloadProdukhukum/1702356693sk-no-7618-november-2023-umk-salin.pdf', 'Bali|2024': 'https://cloud-ng.baliprov.go.id/diskominfos/2023/11/UMP-Kab-Kota.pdf' };

export function buildUmk() {
  const dir = `${SRC}/wages_umk_history`;
  const raw = [];
  for (const r of parseCsv(read(`${dir}/umk-history-rows.csv`))) raw.push({ prov: r[0], year: +r[1], name: r[4], amt: r[5], url: r[6] });
  for (const r of parseCsv(read(`${dir}/umk-history-rows-2.csv`))) raw.push({ prov: r[1], year: +r[0], name: r[2], amt: r[3], url: r[5] });
  // rows-3 has unquoted commas inside the decree text: the amount is field 3, the URL is second from last.
  for (const r of parseCsv(read(`${dir}/umk-history-rows-3.csv`))) raw.push({ prov: r[1], year: +r[0], name: r[2], amt: r[3], url: r[r.length - 2] });
  const existing = new Map(json(`${ROOT}data/umk-2026.json`).rows.filter((r) => !/^BPS table/.test(r.source_instrument)).map((r) => [r.regency_code, r.amount_idr]));
  const out = new Map(), dropped = [], disagreements = [];
  for (const r of raw) {
    const k = `${r.prov}|${r.year}`;
    const p = PROV[r.prov];
    if (!p || (!DECREE[k] && !INSTRUMENT_OVERRIDE[k])) { dropped.push({ ...r, reason: 'no decree number recorded' }); continue; }
    const hit = regencies.filter(([c, n]) => c.startsWith(`${p.code}.`) && n.toLowerCase() === r.name.toLowerCase().replace(/\s+/g, ' ').trim());
    if (hit.length !== 1) throw new Error(`cannot map ${k} ${r.name}`);
    const amount = parseAmount(r.amt);
    if (Number.isNaN(amount)) throw new Error(`cannot parse ${k} ${r.name} ${r.amt}`);
    const key = `${hit[0][0]}|${r.year}`;
    if (out.has(key)) { if (out.get(key).amount_idr !== amount) throw new Error(`two readings of ${key}`); continue; }
    if (r.year === 2026) {
      if (existing.get(hit[0][0]) !== amount) disagreements.push({ regency_code: hit[0][0], year: 2026, decree_file_idr: existing.get(hit[0][0]), history_idr: amount });
      continue; // data/umk-2026.json stays primary
    }
    out.set(key, {
      regency_code: hit[0][0], regency_name: hit[0][1], province_code: p.code, year: r.year, amount_idr: amount,
      source_instrument: INSTRUMENT_OVERRIDE[k] ?? `Keputusan Gubernur ${p.gov} ${DECREE[k]}, Upah Minimum Kabupaten/Kota Tahun ${r.year}`,
      effective_date: `${r.year}-01-01`, source_url: URL_OVERRIDE[k] ?? r.url
    });
  }
  // Portal rows (provincial and kab/kota open-data portals on .go.id hosts), checked by hand and extracted by
  // _local_state/sources/opendata/extract-umk.py. A decree-sourced row for the same region and year always wins.
  const portalFile = `${SRC}/opendata/verified-umk-rows.csv`;
  if (!existsSync(portalFile)) throw new Error(`missing ${portalFile}`);
  {
    const names = new Map(regencies);
    for (const r of parseCsv(read(portalFile))) {
      const [code, year, amt, url] = [r[0], +r[1], r[2], r[4]];
      let instr = r[3];
      if (code.startsWith('36.')) instr += '; BPS rounds to whole rupiah, so a move of Rp1 between years is rounding, not a change';
      if (!names.has(code)) throw new Error(`portal row: unknown regency ${code}`);
      const amount = Number(amt);
      if (!(amount >= 5e5 && amount < 2e7) || !/^https?:\/\/\S+\.go\.id\//.test(url)) throw new Error(`portal row: bad amount or url ${code} ${year}`);
      const key = `${code}|${year}`;
      if (year === 2026) { if (existing.get(code) !== amount) disagreements.push({ regency_code: code, year, decree_file_idr: existing.get(code), history_idr: amount }); continue; }
      if (out.has(key)) { if (out.get(key).amount_idr !== amount) disagreements.push({ regency_code: code, year, decree_idr: out.get(key).amount_idr, portal_idr: amount }); continue; }
      out.set(key, { regency_code: code, regency_name: names.get(code), province_code: code.slice(0, 2), year, amount_idr: amount, source_instrument: instr, effective_date: `${year}-01-01`, source_url: url });
    }
    const dropFile = `${SRC}/opendata/verified-umk-dropped.csv`;
    if (existsSync(dropFile)) for (const r of parseCsv(read(dropFile), 4)) dropped.push({ prov: r[0], year: r[1], amt: r[2], file: r[3], reason: r[4] });
  }
  // BPS provincial-office tables fill what decrees and portals do not cover (data/umk-bps-tables.csv, from scripts/extract-bps-umk.mjs).
  const bps = bpsFill(out, existing, dropped);
  const rows = [...out.values()].sort((a, b) => a.regency_code.localeCompare(b.regency_code) || a.year - b.year);
  return { rows, dropped, disagreements, bps_overlap: bps.overlap, bps2026: bps.rows2026, bps_excluded: bps.excluded };
}


/* ---------------- UMK from BPS provincial tables ---------------- */
const bpsT = (id, pc, host, title) => [id, { pc, title, url: `https://${host}.bps.go.id/` }];
const BPS_TABLES = new Map([
  bpsT('1200-188', '12', 'sumut', 'Upah Minimum Provinsi (UMP) dan Upah Minimum Kabupaten/Kota (UMK) menurut Kabupaten/Kota'),
  bpsT('2100-427', '21', 'kepri', 'Upah Minimum menurut Kabupaten/Kota'),
  bpsT('3300-708', '33', 'jateng', 'Upah Minimum Kabupaten/Kota Menurut Kabupaten/Kota di Provinsi Jawa Tengah'),
  bpsT('3600-491', '36', 'banten', 'Upah Minimum Menurut Kabupaten/Kota di Provinsi Banten'),
  bpsT('5300-1419', '53', 'ntt', 'Upah Minimum Regional (UMR) Sebulan Menurut Kabupaten/Kota'),
  bpsT('1800-687', '18', 'lampung', 'UMP dan UMK di Provinsi Lampung'),
  bpsT('3400-272', '34', 'yogyakarta', 'Upah Minimum Kabupaten/Upah Minimum Provinsi di DI Yogyakarta')
]);
// Tables not loaded: more than 2% disagreement with the decree rows they overlap, or labels shifted by a year.
const BPS_REJECT = new Set();
const BPS_EQ_UMP = "Tabel BPS mencatat angka sama dengan UMP; daerah ini kemungkinan tidak menetapkan UMK";
const SAME = 1; // within Rp1 is sen rounding

function bpsFill(out, existing, dropped) {
  const regNames = new Map(regencies);
  const ump = new Map(buildUmp().rows.map((r) => [`${r.province_code}|${r.year}`, r.amount_idr]));
  for (const r of json(`${ROOT}data/ump-2026.json`).rows) ump.set(`${r.province_code}|2026`, r.amount_idr);
  const prior = new Map(out);
  for (const [c, a] of existing) prior.set(`${c}|2026`, { amount_idr: a, source_instrument: 'Keputusan Gubernur' });
  const isDecree = (r) => !/^Portal/.test(r.source_instrument);
  const bpsRows = parseCsv(read(`${ROOT}data/umk-bps-tables.csv`), 3).map((r) => ({ table: r[0], code: r[1], year: +r[2], amount: Number(r[3]) }));
  // Year labels: a BPS province row for year Y must equal that year's UMP, not the year before or after.
  const shift = {};
  for (const r of parseCsv(read(`${ROOT}data/umk-bps-tables-province-rows.csv`), 2)) {
    const pc = BPS_TABLES.get(r[0]).pc, y = +r[1], a = Number(r[2]);
    const s = (shift[r[0]] ??= { same: 0, shifted: 0, off: [] });
    const eq = (yy) => Math.abs((ump.get(`${pc}|${yy}`) ?? -1e9) - a) < 2;
    if (eq(y)) s.same++; else { if (eq(y - 1) || eq(y + 1)) s.shifted++; s.off.push(y); }
  }
  for (const [id, s] of Object.entries(shift)) if (s.shifted > s.same) throw new Error(`BPS table ${id} looks shifted by a year: ${JSON.stringify(s)}`);
  const overlap = {};
  for (const id of BPS_TABLES.keys()) overlap[id] = { overlap: 0, agree: 0, decree_overlap: 0, decree_agree: 0, province_row_matches_ump: shift[id]?.same ?? 0, province_row_off_years: shift[id]?.off ?? [], disagreements: [] };
  for (const r of bpsRows) {
    const t = BPS_TABLES.get(r.table), o = overlap[r.table], key = `${r.code}|${r.year}`;
    if (!t || !regNames.has(r.code) || !r.code.startsWith(`${t.pc}.`)) throw new Error(`bps row: bad table or region ${r.table} ${r.code}`);
    const p = prior.get(key);
    if (!p) continue;
    const ok = Math.abs(p.amount_idr - r.amount) <= SAME;
    o.overlap++; if (ok) o.agree++;
    if (isDecree(p)) { o.decree_overlap++; if (ok) o.decree_agree++; }
    if (!ok) o.disagreements.push({ regency_code: r.code, year: r.year, kept_idr: p.amount_idr, kept_source: isDecree(p) ? 'decree' : 'portal', bps_idr: r.amount });
  }
  for (const [id, o] of Object.entries(overlap)) {
    const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
    o.agree_pct = pct(o.agree, o.overlap);
    o.decree_agree_pct = pct(o.decree_agree, o.decree_overlap);
    if (o.decree_overlap && o.decree_agree / o.decree_overlap < 0.98 && !BPS_REJECT.has(id)) throw new Error(`BPS table ${id}: only ${o.decree_agree_pct}% agrees with the decree rows; add it to BPS_REJECT or fix the source`);
  }
  const rows2026 = [], excluded = [];
  for (const r of bpsRows) {
    if (BPS_REJECT.has(r.table)) continue;
    const t = BPS_TABLES.get(r.table), key = `${r.code}|${r.year}`;
    if (prior.has(key)) continue; // the decree or portal row wins
    const u = ump.get(`${t.pc}|${r.year}`);
    // A BPS "UMK" cell equal to the province UMP means the kabupaten most likely sets no UMK and BPS lists the UMP.
    if (u && Math.abs(r.amount - u) <= SAME) { excluded.push({ regency_code: r.code, regency_name: regNames.get(r.code), year: r.year, amount_idr: r.amount, bps_table: r.table, reason: BPS_EQ_UMP }); continue; }
    if (!(r.amount > 0) || (u && r.amount < u - SAME)) { dropped.push({ prov: t.pc, year: r.year, amt: String(r.amount), file: `BPS table ${r.table}`, reason: `${regNames.get(r.code)}: amount is below the UMP of the year (${u})` }); continue; }
    const row = {
      regency_code: r.code, regency_name: regNames.get(r.code), province_code: t.pc, year: r.year, amount_idr: r.amount,
      source_instrument: `BPS table ${r.table}, "${t.title}", year ${r.year}. BPS reports one amount per year; the effective date is taken as 1 January.`,
      effective_date: `${r.year}-01-01`, source_url: t.url
    };
    if (r.year === 2026) rows2026.push(row); else out.set(key, row);
  }
  return { overlap, rows2026, excluded };
}

/* ---------------- write ---------------- */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const today = new Date().toISOString().slice(0, 10);
  const ump = buildUmp(), umk = buildUmk();
  writeFileSync(`${ROOT}data/ump-history.json`, JSON.stringify({
    retrieved: today,
    scope: 'Provincial minimum wage per year from BPS yearly tables (1997 to 2026; 2017 and Jawa Barat 2016 from BPS Statistik Indonesia 2018, Tabel 3.2.23). Where data/ump-2026.json holds a governor decree for 2026, the decree row is primary and is not repeated here.',
    rows: ump.rows, dropped: ump.dropped, disagreements: ump.disagreements
  }, null, 2) + '\n');
  const d26 = json(`${ROOT}data/umk-2026.json`);
  d26.rows = [...d26.rows.filter((r) => !/^BPS table/.test(r.source_instrument)), ...umk.bps2026.sort((a, b) => a.regency_code.localeCompare(b.regency_code))];
  d26.scope = 'Every kabupaten/kota whose 2026 UMK is confirmed on an official document; regions without one are left out. Regions with no decree row yet but a figure in a BPS provincial table (three in Lampung and Nusa Tenggara Timur) carry that figure, labelled BPS table; a decree row always wins. BPS cells equal to the provincial UMP are left out: those regions most likely set no UMK and UMP applies there.';
  d26.retrieved = today;
  writeFileSync(`${ROOT}data/umk-2026.json`, JSON.stringify(d26, null, 2) + String.fromCharCode(10));
  writeFileSync(`${ROOT}data/umk-history.json`, JSON.stringify({
    retrieved: today,
    scope: 'Kabupaten/kota minimum wage in earlier years, only where a governor decree saved from a .go.id host names the number and the amount: Jawa Barat 2023-2025, Jawa Tengah 2022-2025, Jawa Timur 2024-2025, Riau 2024 (10 of 12), Bali 2024 (4 of 9). Portal rows follow (provincial and kab/kota open-data portals on .go.id hosts, tabulated by the publishing agency, most without a decree number): Kalimantan Barat 2019, 2022 and 2025, Banten 2020-2024, Sumatera Selatan 2024 (7 regions), Kalimantan Timur Penajam Paser Utara 2007-2025, Berau 2019-2025, Kutai Barat 2021-2025, Kutai Timur 2022-2025, Samarinda 2020-2025, Magelang area 2014-2020, Kota Tegal 2021, Rembang 2010 and 2019. Held back: Kalimantan Tengah 2020 (year label not confirmed). Regions not listed use the provincial figure or are not sourced yet. BPS rows (provincial BPS offices, one amount per year, no decree number) fill only the region-years above that have no decree or portal row: Sumatera Utara 2015-2024, Kepulauan Riau 2016-2025, Jawa Tengah 2017-2021, Banten 2014-2019, Nusa Tenggara Timur 2016-2025 (2019 is not in the BPS table), Lampung 2017-2025, DI Yogyakarta 2016-2025. bps_overlap reports how each table compares with the rows it overlaps. bps_excluded_equal_ump lists BPS cells left out because they equal the UMP of that year.',
    rows: umk.rows, dropped: umk.dropped, disagreements: umk.disagreements, bps_overlap: umk.bps_overlap, bps_excluded_equal_ump: umk.bps_excluded
  }, null, 2) + '\n');
  console.log(`ump-history: ${ump.rows.length} rows, ${ump.dropped.length} dropped, ${ump.disagreements.length} 2026 disagreements`);
  console.log(`umk-history: ${umk.rows.length} rows, ${umk.dropped.length} dropped, ${umk.disagreements.length} 2026 disagreements`);
}

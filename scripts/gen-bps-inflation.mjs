// Generator order (each rewrites data files from its own indicator set): gen-bps-stats.mjs, then gen-bps-econ.mjs, then gen-bps-inflation.mjs (separate files, no overlap). Run: npm run gen-bps
// node scripts/gen-bps-inflation.mjs [sourcesDir] -> data/bps-inflation.tsv, data/bps-inflation-indicators.json, build/bps-inflation-report.json
// Developer tool, not part of the build: reads the saved BPS WebAPI responses (no network, no key inside the files)
// and writes the monthly inflation indicators the stats loader reads. Each datacontent key = vervar + var + turvar + tahun id + turtahun id,
// decoded with the lists in the same response. Rows that fail a check are dropped and counted in the report.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = (process.argv[2] ?? 'D:/!! Claude/MONEY MAKING/06 - Refnusa/_local_state/sources').replace(/\\/g, '/') + '/bps-api/inflasi/';
const RETRIEVED = '2026-10-20';
const API = 'https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/0000/var/';
const YEARS = [124, 125, 126];

const wil = readFileSync(`${ROOT}data/wilayah.tsv`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).filter(([c]) => /^\d{2}(\.\d{2})?$/.test(c));
const letters = (s) => s.toUpperCase().replace(/[^A-Z]/g, '');
const provKey = new Map(); const regKey = new Map(); // letters-only name -> codes
for (const [c, n] of wil) {
  if (c.length === 2) provKey.set(letters(n), c);
  else (regKey.get(letters(n)) ?? regKey.set(letters(n), []).get(letters(n))).push(c);
}
provKey.set('DKIJAKARTA', '31'); provKey.set('DIYOGYAKARTA', '34');
const provCode = (label) => (/INDONESIA/.test(label) ? '00' : provKey.get(letters(label.replace(/^PROV\s+/i, '').replace(/^KEP\.\s*/i, 'KEPULAUAN '))) ?? null);
// The IHK cities BPS names without KAB or KOTA; each is the seat of the kabupaten shown.
const CITY = { MEULABOH: 'Kabupaten Aceh Barat', TEMBILAHAN: 'Kabupaten Indragiri Hilir', 'MUARA BUNGO': 'Kabupaten Bungo', 'TANJUNG PANDAN': 'Kabupaten Belitung', CILACAP: 'Kabupaten Cilacap', PURWOKERTO: 'Kabupaten Banyumas', KUDUS: 'Kabupaten Kudus', JEMBER: 'Kabupaten Jember', BANYUWANGI: 'Kabupaten Banyuwangi', SUMENEP: 'Kabupaten Sumenep', SINGARAJA: 'Kabupaten Buleleng', WAINGAPU: 'Kabupaten Sumba Timur', MAUMERE: 'Kabupaten Sikka', SINTANG: 'Kabupaten Sintang', SAMPIT: 'Kabupaten Kotawaringin Timur', KOTABARU: 'Kabupaten Kotabaru', TANJUNG: 'Kabupaten Tabalong', 'TANJUNG SELOR': 'Kabupaten Bulungan', LUWUK: 'Kabupaten Banggai', BULUKUMBA: 'Kabupaten Bulukumba', WATAMPONE: 'Kabupaten Bone', MAMUJU: 'Kabupaten Mamuju', MANOKWARI: 'Kabupaten Manokwari', MERAUKE: 'Kabupaten Merauke', TIMIKA: 'Kabupaten Mimika' };
const regCode = (label) => {
  const l = label.trim();
  const full = CITY[l] ?? (/^KAB /.test(l) ? `Kabupaten ${l.slice(4)}` : /^KOTA /.test(l) ? `Kota ${l.slice(5)}` : null);
  if (!full) return { why: 'name has no KAB/KOTA prefix and is not in the city list' };
  const hit = regKey.get(letters(full));
  if (!hit) return { why: 'no wilayah kabupaten/kota with that name' };
  if (hit.length > 1) return { why: 'name matches several wilayah codes' };
  return { code: hit[0] };
};

const report = { dropped: {}, notes: [], checks: [] };
const drop = (k, ex) => { const d = report.dropped[k] ?? (report.dropped[k] = { count: 0, examples: [] }); d.count++; if (d.examples.length < 3) d.examples.push(ex); };

const IND = {};
const def = (id, varId, title, unit, level, note, rng) => { IND[id] = { id, varId, title, unit, level, rng, note }; };
const BASE = 'Base year 2022=100: from 2024 BPS computes the CPI from the 2022 consumption survey (SBH) of the 38 provinces; the base year is stated on the BPS variable and every series here begins January 2024. ';
const NOTE = 'Monthly, period YYYY-MM. Read from the BPS WebAPI (domain 0000) on 2026-10-20; values as BPS returns them, two decimals. The monthly refresh is manual. ';
def('inflation_mom', 2262, 'Inflation, month to month, provinces', 'percent', 'provinsi', BASE + NOTE + 'Change of the CPI from the previous month. The national row (00) is the BPS INDONESIA row. Province split: the new Papua provinces are listed by BPS under their own names; BPS ids differ from Kemendagri codes, so regions are matched by name.', [-5, 5]);
def('inflation_yoy', 2263, 'Inflation, year on year, provinces', 'percent', 'provinsi', BASE + NOTE + 'Change of the CPI from the same month a year earlier. The national row (00) is the BPS INDONESIA row.', [-5, 20]);
def('inflation_ytd', 2387, 'Inflation, calendar year to date, provinces', 'percent', 'provinsi', BASE + NOTE + 'Change of the CPI from December of the previous year. The national row (00) is the BPS INDONESIA row.', [-5, 20]);
def('cpi', 2261, 'Consumer price index (IHK), provinces, 2022=100', 'index, 2022=100', 'provinsi', BASE + NOTE + 'General CPI level. The national row (00) is the BPS INDONESIA row.', [90, 200]);
def('inflation_yoy_regency', 2249, 'Inflation, year on year, 150 kabupaten and kota', 'percent', 'kabupaten', BASE + NOTE + 'BPS measures 150 CPI cities; each is matched by name to its kabupaten/kota code and 149 of them map (the Kota Jakarta row covers the whole of DKI Jakarta and has no kabupaten/kota code; use the province series for it). Only year on year is published per city here.', [-10, 30]);

const rows = []; const seen = new Set();
const lastUpdate = {};
for (const [id, d] of Object.entries(IND)) {
  for (const th of YEARS) {
    const f = `data-var${d.varId}-th${th}.json`;
    const j = JSON.parse(readFileSync(SRC + f, 'utf8'));
    if (j.status !== 'OK' || j['data-availability'] !== 'available') { report.notes.push(`${f}: status ${j.status}`); continue; }
    lastUpdate[d.varId] = j.last_update;
    const v = j.var[0];
    if (v.val !== d.varId) { report.notes.push(`${f}: var id ${v.val}`); continue; }
    if (!/2022=100/.test(v.label)) report.notes.push(`${f}: label lacks 2022=100`);
    const wantUnit = id === 'cpi' ? ['', 'none', 'None'] : ['Persen'];
    if (!wantUnit.includes(v.unit ?? '')) report.notes.push(`${f}: unit ${v.unit}`);
    d.label = v.label; d.bpsUnit = v.unit;
    const tv = j.turvar[0].val;
    for (const vv of j.vervar) {
      let code;
      if (d.level === 'provinsi') { code = provCode(vv.label); if (!code) { drop(`${id}: region does not map to a wilayah code`, `${f} ${vv.val} ${vv.label}`); continue; } }
      else {
        if (vv.val === 151 || /INDONESIA/.test(vv.label)) { drop(`${id}: national row (kabupaten indicator has none)`, vv.label); continue; }
        const r = regCode(vv.label);
        if (!r.code) { drop(`${id}: ${r.why}`, `${vv.val} ${vv.label}`); continue; }
        code = r.code;
      }
      for (const y of j.tahun) for (const m of j.turtahun) {
        if (m.val < 1 || m.val > 12) continue; // 13 = Tahunan
        const raw = j.datacontent[`${vv.val}${d.varId}${tv}${y.val}${m.val}`];
        if (raw === undefined || raw === null || raw === '') continue; // month not yet published
        const val = Number(raw);
        if (typeof raw !== 'number' && !Number.isFinite(val)) { drop(`${id}: malformed number`, `${f} ${vv.val} ${raw}`); continue; }
        const period = `${y.label}-${String(m.val).padStart(2, '0')}`;
        if (!/^20\d{2}-\d{2}$/.test(period)) { drop(`${id}: unexpected period`, period); continue; }
        if (val < d.rng[0] || val > d.rng[1]) { drop(`${id}: value outside plausible range ${d.rng.join('..')}`, `${code} ${period} = ${val}`); continue; }
        const key = `${id}|${code}|${period}`;
        if (seen.has(key)) { drop(`${id}: repeated key`, key); continue; }
        seen.add(key); rows.push([id, code, period, val]);
      }
    }
  }
}
const g = new Map(rows.map((r) => [`${r[0]}|${r[1]}|${r[2]}`, r[3]]));
const prev = (p, n) => { const [y, m] = p.split('-').map(Number); const t = y * 12 + (m - 1) - n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const periods = [...new Set(rows.map((r) => r[2]))].sort();
report.periods = { first: periods[0], last: periods.at(-1), count: periods.length };

// Cross-checks: IHK level against the three inflation series, every region. Tolerance: CPI is rounded to 2 decimals, so a
// percentage derived from two CPI values is off by up to ~0.01 plus the rounding of the published percentage (0.005).
const regions = [...new Set(rows.filter((r) => r[0] === 'cpi').map((r) => r[1]))];
const xc = (name, fn, tol) => {
  let n = 0; const bad = []; let maxd = 0;
  for (const c of regions) for (const p of periods) {
    const r = fn(c, p); if (!r) continue;
    n++; const d = Math.abs(r[0] - r[1]); maxd = Math.max(maxd, d);
    if (d > tol) bad.push(`${c} ${p}: published ${r[0]} vs from CPI ${r[1].toFixed(3)}`);
  }
  report.checks.push({ name, compared: n, outside: bad.length, max_difference: Number(maxd.toFixed(3)), tolerance: tol, examples: bad.slice(0, 5) });
};
const pct = (a, b) => (a / b - 1) * 100;
xc('CPI month-over-month vs inflation_mom (all regions; Jan 2024 cannot be checked, December 2023 is not in the 2022-base series)', (c, p) => { const a = g.get(`cpi|${c}|${p}`), b = g.get(`cpi|${c}|${prev(p, 1)}`), m = g.get(`inflation_mom|${c}|${p}`); return a && b && m !== undefined ? [m, pct(a, b)] : null; }, 0.02);
xc('CPI vs same month a year earlier against inflation_yoy (2025 onward)', (c, p) => { const a = g.get(`cpi|${c}|${p}`), b = g.get(`cpi|${c}|${prev(p, 12)}`), m = g.get(`inflation_yoy|${c}|${p}`); return a && b && m !== undefined ? [m, pct(a, b)] : null; }, 0.02);
xc('CPI vs December of the previous year against inflation_ytd (2025 onward)', (c, p) => { const y = Number(p.slice(0, 4)); const a = g.get(`cpi|${c}|${p}`), b = g.get(`cpi|${c}|${y - 1}-12`), m = g.get(`inflation_ytd|${c}|${p}`); return a && b && m !== undefined ? [m, pct(a, b)] : null; }, 0.02);
// A 'national only' summary the note asks for
const nat = [];
for (const p of periods) { const a = g.get(`cpi|00|${p}`), b = g.get(`cpi|00|${prev(p, 1)}`), m = g.get(`inflation_mom|00|${p}`); if (a && b && m !== undefined) nat.push(Math.abs(m - pct(a, b))); }
report.nationalMomMaxDiff = Number(Math.max(...nat).toFixed(3)); report.nationalMomChecked = nat.length;
// Regency yoy vs province: sanity only, count of cities and periods
const cityCodes = new Set(rows.filter((r) => r[0] === 'inflation_yoy_regency').map((r) => r[1]));
report.regencyCities = cityCodes.size;
// coverage per indicator and period
report.coverage = {};
for (const id of Object.keys(IND)) { const per = {}; for (const r of rows) if (r[0] === id) per[r[2]] = (per[r[2]] ?? 0) + 1; const v = Object.values(per); report.coverage[id] = { periods: v.length, min_regions: Math.min(...v), max_regions: Math.max(...v) }; }
report.rows = rows.length;
report.rowsPerIndicator = Object.fromEntries(Object.keys(IND).map((i) => [i, rows.filter((r) => r[0] === i).length]));
report.lastUpdate = lastUpdate;

rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[1] < b[1] ? -1 : 1));
writeFileSync(`${ROOT}data/bps-inflation.tsv`, 'indicator\tregion_code\tperiod\tvalue\n' + rows.map((r) => r.join('\t')).join('\n') + '\n');
writeFileSync(`${ROOT}data/bps-inflation-indicators.json`, JSON.stringify({
  retrieved: RETRIEVED,
  source: 'Badan Pusat Statistik (BPS) WebAPI, domain 0000, variables 2262, 2263, 2387, 2261 and 2249, read on 2026-10-20 and saved as JSON (no key inside the files).',
  indicators: Object.values(IND).map((d) => ({ id: d.id, title: d.title, unit: d.unit, level: d.level, source_instrument: `Badan Pusat Statistik, WebAPI variable ${d.varId}, "${d.label}"`, source_url: API + d.varId, source_files: `bps-api/inflasi/data-var${d.varId}-th124.json, -th125.json, -th126.json (BPS WebAPI var ${d.varId}, read ${RETRIEVED}, last_update ${lastUpdate[d.varId]})`, note: d.note }))
}, null, 1) + '\n');
mkdirSync(`${ROOT}build`, { recursive: true });
writeFileSync(`${ROOT}build/bps-inflation-report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));

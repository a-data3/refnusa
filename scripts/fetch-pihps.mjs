// PIHPS Nasional (Bank Indonesia) refresh. Not scheduled here; run by hand or by scripts/weekly-pihps.mjs.
//
// Monthly series (data/food-prices.tsv, the 10 groups, traditional markets, the 1st of each month):
//   node scripts/fetch-pihps.mjs <rawDir> [from YYYY-MM] [to YYYY-MM] [--no-fetch] [--fetch-only]
// Latest snapshot (data/food-prices-latest.tsv + data/food-prices.meta.json: 31 ids, traditional and modern markets):
//   node scripts/fetch-pihps.mjs <rawRoot> --latest [--no-fetch] [--fetch-only]
//
// Raw files are the exact GetGridData1 responses. Latest: <rawRoot>/<YYYY-MM-DD>/ (written to <date>.part/, renamed when
// complete); monthly: <rawDir>/<group>_<YYYY-MM-01>.json. --no-fetch only rebuilds the data files, --fetch-only only fetches.
// Exit codes: 0 written, 3 valid but nothing newer (nothing written), 1 failure (nothing written).
// Env: PIHPS_BASE (default https://www.bi.go.id/hargapangan), PIHPS_PACE_MS (2000), PIHPS_BACKOFF_MS (10000), FOOD_DATA_DIR.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FOOD_GROUPS, FOOD_ITEMS } from '../server/handlers/food.mjs';

const DATA = process.env.FOOD_DATA_DIR ?? fileURLToPath(new URL('../data/', import.meta.url));
const BASE = (process.env.PIHPS_BASE ?? 'https://www.bi.go.id/hargapangan').replace(/\/$/, '');
const ENDPOINT = `${BASE}/WebSite/Home/GetGridData1`;
const PACE = Number(process.env.PIHPS_PACE_MS ?? 2000);
const BACKOFF = Number(process.env.PIHPS_BACKOFF_MS ?? 10000);
const UA = 'Refnusa data refresh (https://refnusa.dev)';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
const EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CODES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const IDS = [...FOOD_GROUPS.map((g) => g[1]), ...FOOD_ITEMS.map((i) => i[1])];
const CODE_OF = new Map([...FOOD_GROUPS, ...FOOD_ITEMS].map((c) => [c[1], c[0]]));
const MARKET_TYPE = { tradisional: 1, modern: 2 };
// PIHPS ProvID -> Kemendagri province code (data/wilayah.tsv). PIHPS still uses the pre-2022 Papua boundaries.
export const PROV = { 1: '11', 2: '12', 3: '13', 4: '14', 5: '21', 6: '15', 7: '17', 8: '16', 9: '19', 10: '18', 11: '36', 12: '32', 13: '31', 14: '33', 15: '34', 16: '35', 17: '51', 18: '52', 19: '53', 20: '61', 21: '63', 22: '62', 23: '64', 24: '65', 25: '75', 26: '73', 27: '74', 28: '72', 29: '71', 30: '76', 31: '81', 32: '82', 33: '91', 34: '92' };

export const parseTanggal = (t) => { // "01 Okt 26" -> "2026-10-01"
  const m = /^(\d{2}) (\p{L}+) (\d{2})$/u.exec(t ?? '');
  const i = m ? MON.indexOf(m[2]) : -1;
  if (i < 0) throw new Error(`unreadable Tanggal ${JSON.stringify(t)}`);
  return `20${m[3]}-${String(i + 1).padStart(2, '0')}-${m[1]}`;
};

const months = (from, to) => {
  const out = [];
  for (let [y, m] = from.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= to; m === 12 ? (y++, m = 1) : m++) out.push(`${y}-${String(m).padStart(2, '0')}`);
  return out;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wibToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const tanggalParam = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${EN[m - 1]} ${String(d).padStart(2, '0')}, ${y}`; };

// One paced GET with 2 retries; three failed requests in a row abort the run.
let failedInARow = 0;
async function get(url) {
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(BACKOFF);
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      const body = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      JSON.parse(body);
      failedInARow = 0;
      await sleep(PACE);
      return body;
    } catch (err) { last = err; }
  }
  await sleep(PACE);
  if (++failedInARow >= 3) throw new Error(`3 requests failed in a row, last: ${last.message}`);
  throw last;
}
const gridUrl = (tanggal, id, priceType) => `${ENDPOINT}?${new URLSearchParams({ tanggal, commodity: id, priceType: String(priceType), isPasokan: '1', jenis: '1', periode: '1', provId: '0' })}`;

// ---------- latest snapshot ----------
const isDay = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f);
const SNAP_FILES = ['pricetypes.json', 'tree.json', ...IDS.flatMap((id) => Object.values(MARKET_TYPE).map((p) => `pt${p}_${id}.json`))];

async function fetchSnapshot(root, day) {
  const part = `${root}/${day}.part`;
  rmSync(part, { recursive: true, force: true });
  mkdirSync(part, { recursive: true });
  try {
    writeFileSync(`${part}/pricetypes.json`, await get(`${BASE}/WebSite/TabelHarga/GetRefPriceType`));
    writeFileSync(`${part}/tree.json`, await get(`${BASE}/WebSite/Home/GetCommoditiesTree`));
    for (const id of IDS) for (const p of Object.values(MARKET_TYPE)) writeFileSync(`${part}/pt${p}_${id}.json`, await get(gridUrl(tanggalParam(day), id, p)));
  } catch (err) { rmSync(part, { recursive: true, force: true }); throw err; }
  return part;
}

// Reads one snapshot folder and returns { rows, meta } or throws. previous = what data/ holds now.
export function buildLatest(dir, folder, previous) {
  const rows = [];
  const per = new Map(); // "id|market" -> province count
  const today = wibToday();
  for (const f of SNAP_FILES) if (!existsSync(`${dir}/${f}`)) throw new Error(`missing ${f}`);
  for (const id of IDS) {
    for (const [market, p] of Object.entries(MARKET_TYPE)) {
      const data = JSON.parse(readFileSync(`${dir}/pt${p}_${id}.json`, 'utf8')).data;
      if (!Array.isArray(data)) throw new Error(`pt${p}_${id}.json: no data array`);
      let nat = null;
      for (const r of data) {
        if (!PROV[r.ProvID]) throw new Error(`pt${p}_${id}.json: unknown ProvID ${r.ProvID}`);
        const price = Number(r.Nilai);
        if (!Number.isInteger(price) || price <= 0) throw new Error(`pt${p}_${id}.json: bad price ${JSON.stringify(r.Nilai)}`);
        const observed = parseTanggal(r.Tanggal);
        if (observed > today) throw new Error(`pt${p}_${id}.json: Tanggal ${observed} is in the future`);
        rows.push([observed, PROV[r.ProvID], id, market, price]);
        const avg = Number(r.SemuaProvinsi);
        if (!Number.isInteger(avg) || avg <= 0) throw new Error(`pt${p}_${id}.json: bad national average`);
        if (!nat || observed > nat[0]) nat = [observed, '00', id, market, avg];
      }
      if (nat) rows.push(nat);
      per.set(`${id}|${market}`, data.length);
      if (!id.includes('_') && data.length < (market === 'modern' ? 25 : 10)) throw new Error(`group ${id} ${market}: only ${data.length} provinces`);
      const before = previous.per.get(`${id}|${market}`);
      if (before && data.length < before / 2) throw new Error(`pt${p}_${id}.json: ${data.length} rows, was ${before}`);
    }
  }
  if (new Set(rows.map((r) => r.slice(1, 4).join('|'))).size !== rows.length) throw new Error('duplicate province, item and market');
  const observed_on_max = rows.reduce((m, r) => (r[0] > m ? r[0] : m), '');
  if (previous.observed_on_max && observed_on_max < previous.observed_on_max) throw new Error(`snapshot ${observed_on_max} is older than the data held (${previous.observed_on_max})`);
  rows.sort((a, b) => a.join('\t').localeCompare(b.join('\t')));
  const items = [...FOOD_GROUPS, ...FOOD_ITEMS].map((c) => {
    const markets = Object.keys(MARKET_TYPE).filter((m) => per.get(`${c[1]}|${m}`));
    return { pihps_id: c[1], code: c[0], name_id: c[2], unit: 'kg', markets, provinces: Object.fromEntries(markets.map((m) => [m, per.get(`${c[1]}|${m}`)])) };
  });
  return {
    observed_on_max, text: `observed_on\tprovince_code\tpihps_id\tmarket\tprice_idr\n${rows.map((r) => r.join('\t')).join('\n')}\n`,
    meta: {
      retrieved: folder, snapshot_dir: folder, observed_on_max, markets: Object.keys(MARKET_TYPE).filter((m) => items.some((i) => i.markets.includes(m))), items,
      request: { endpoint: 'WebSite/Home/GetGridData1', params: { tanggal: 'the fetch day', commodity: 'pihps_id', priceType: { tradisional: 1, modern: 2 }, isPasokan: 1, jenis: 1, periode: 1, provId: 0 }, national_province_code: '00 = SemuaProvinsi (PIHPS national average)', note: 'Each province value is the latest on or before the fetch day; observed_on is the day PIHPS priced it.' }
    }
  };
}

function previousLatest() {
  const f = `${DATA}/food-prices-latest.tsv`;
  const per = new Map();
  let observed_on_max = '';
  if (existsSync(f)) {
    for (const line of readFileSync(f, 'utf8').split('\n').slice(1).filter(Boolean)) {
      const [d, prov, id, market] = line.split('\t');
      if (d > observed_on_max) observed_on_max = d;
      if (prov !== '00') per.set(`${id}|${market}`, (per.get(`${id}|${market}`) ?? 0) + 1);
    }
  }
  return { per, observed_on_max };
}

async function runLatest(root, { noFetch, fetchOnly }) {
  mkdirSync(root, { recursive: true });
  let dir, folder;
  if (noFetch) {
    folder = readdirSync(root).filter((f) => isDay(f) && SNAP_FILES.every((n) => existsSync(`${root}/${f}/${n}`))).sort().at(-1);
    if (!folder) throw new Error(`no complete snapshot folder in ${root}`);
    dir = `${root}/${folder}`;
  } else {
    folder = wibToday();
    dir = await fetchSnapshot(root, folder);
  }
  const finish = () => { if (dir.endsWith('.part')) { rmSync(`${root}/${folder}`, { recursive: true, force: true }); renameSync(dir, `${root}/${folder}`); } };
  if (fetchOnly) { finish(); console.log(`fetched snapshot ${folder}`); return 0; }
  let built;
  try { built = buildLatest(dir, folder, previousLatest()); } catch (err) { if (dir.endsWith('.part')) rmSync(dir, { recursive: true, force: true }); throw err; }
  const prev = previousLatest().observed_on_max;
  if (prev && built.observed_on_max <= prev) {
    if (dir.endsWith('.part')) rmSync(dir, { recursive: true, force: true });
    console.log(`nothing newer: snapshot ${built.observed_on_max}, data holds ${prev}`);
    return 3;
  }
  finish();
  mkdirSync(DATA, { recursive: true });
  writeFileSync(`${DATA}/food-prices-latest.tsv`, built.text);
  writeFileSync(`${DATA}/food-prices.meta.json`, `${JSON.stringify(built.meta, null, 2)}\n`);
  console.log(`wrote snapshot ${built.observed_on_max} (folder ${folder}) to data/food-prices-latest.tsv`);
  return 0;
}

// ---------- monthly series ----------
async function runMonthly(rawDir, rest, { noFetch, fetchOnly }) {
  mkdirSync(rawDir, { recursive: true });
  if (!noFetch) {
    const now = new Date().toISOString().slice(0, 7);
    let got = 0, failed = 0;
    for (const mo of months(rest[0] ?? '2017-05', rest[1] ?? now)) {
      for (const c of CODES) {
        const file = `${rawDir}/${c}_${mo}-01.json`;
        if (existsSync(file) && JSON.parse(readFileSync(file, 'utf8')).data?.length) continue;
        const [y, m] = mo.split('-').map(Number);
        // The 1st can be a day without data (a holiday); then try the next days of the same month, up to the 7th.
        for (let day = 1; day <= 7; day++) {
          let body = null;
          try { body = await get(gridUrl(`${EN[m - 1]} ${String(day).padStart(2, '0')}, ${y}`, String(c), 1)); } catch (err) { failed++; console.error(`${c} ${mo}-0${day}: ${err.message}`); if (/in a row/.test(err.message)) throw err; }
          if (!body) break;
          if (JSON.parse(body).data?.length) { writeFileSync(file, body); got++; break; }
          if (!existsSync(file)) writeFileSync(file, body); // keep the empty answer so the gap is on record
        }
      }
    }
    console.log(`fetched ${got}, failed ${failed}`);
  }
  if (fetchOnly) return 0;

  // Rebuild the TSV: month (the requested 1st), obs_date (the day PIHPS actually priced), province, commodity, Rp/kg.
  // The existing file is the base; a raw file wins on the same key; a row with no raw file is kept.
  const out = `${DATA}/food-prices.tsv`;
  const rows = new Map();
  if (existsSync(out)) for (const line of readFileSync(out, 'utf8').split('\n').slice(1).filter(Boolean)) { const c = line.split('\t'); rows.set(`${c[0]}|${c[2]}|${c[3]}`, line); }
  const before = rows.size;
  for (const f of readdirSync(rawDir).filter((f) => /^\d+_\d{4}-\d{2}-01\.json$/.test(f)).sort()) {
    const [code, mo] = f.replace('.json', '').split('_');
    for (const r of JSON.parse(readFileSync(`${rawDir}/${f}`, 'utf8')).data ?? []) {
      if (!PROV[r.ProvID]) throw new Error(`${f}: unknown ProvID ${r.ProvID}`);
      rows.set(`${mo.slice(0, 7)}|${PROV[r.ProvID]}|${code}`, [mo.slice(0, 7), parseTanggal(r.Tanggal), PROV[r.ProvID], Number(code), r.Nilai].join('\t'));
    }
  }
  const lines = [...rows.values()].sort();
  mkdirSync(DATA, { recursive: true });
  writeFileSync(out, `month\tobs_date\tprovince_code\tcommodity\tprice_idr_per_kg\n${lines.join('\n')}\n`);
  console.log(`wrote ${lines.length} rows to data/food-prices.tsv (${before} before)`);
  return 0;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const [rawDir, ...rest] = args.filter((a) => !a.startsWith('--'));
  const flags = { noFetch: args.includes('--no-fetch'), fetchOnly: args.includes('--fetch-only') };
  if (!rawDir) { console.error('usage: node scripts/fetch-pihps.mjs <rawDir> [from YYYY-MM] [to YYYY-MM] [--latest] [--no-fetch] [--fetch-only]'); process.exit(1); }
  try { process.exitCode = args.includes('--latest') ? await runLatest(rawDir, flags) : await runMonthly(rawDir, rest, flags); } catch (err) { console.error(`failed: ${err.message}`); process.exitCode = 1; }
}

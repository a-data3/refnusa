// node scripts/fetch-pihps.mjs <rawDir> [fromYYYY-MM] [toYYYY-MM] [--no-fetch]
// Monthly refresh of data/food-prices.tsv from PIHPS Nasional (Bank Indonesia). Not scheduled; run by hand.
// Fetches, for each month and each of the 10 commodities, the page-internal GetGridData1 endpoint for the
// 1st of the month (the endpoint answers with the latest day on or before it), saves the raw JSON as
// <rawDir>/<code>_<YYYY-MM-01>.json, skips files that already hold rows, paces 1 request per 2 s, then
// rebuilds the TSV from every raw file. --no-fetch only rebuilds the TSV.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../data/food-prices.tsv', import.meta.url));
const ENDPOINT = 'https://www.bi.go.id/hargapangan/WebSite/Home/GetGridData1';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
const EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CODES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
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

if (import.meta.main) {
  const [rawDir, ...rest] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const noFetch = process.argv.includes('--no-fetch');
  if (!rawDir) { console.error('usage: node scripts/fetch-pihps.mjs <rawDir> [from YYYY-MM] [to YYYY-MM] [--no-fetch]'); process.exit(1); }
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
          const q = new URLSearchParams({ tanggal: `${EN[m - 1]} ${String(day).padStart(2, '0')}, ${y}`, commodity: String(c), priceType: '1', isPasokan: '1', jenis: '1', periode: '1', provId: '0' });
          let body = null;
          try {
            const res = await fetch(`${ENDPOINT}?${q}`);
            body = await res.text();
            JSON.parse(body);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
          } catch (err) { failed++; body = null; console.error(`${c} ${mo}-0${day}: ${err.message}`); }
          await new Promise((r) => setTimeout(r, 2000));
          if (!body) break;
          if (JSON.parse(body).data?.length) { writeFileSync(file, body); got++; break; }
          if (!existsSync(file)) writeFileSync(file, body); // keep the empty answer so the gap is on record
        }
      }
    }
    console.log(`fetched ${got}, failed ${failed}`);
  }

  // Rebuild the TSV: month (the requested 1st), obs_date (the day PIHPS actually priced), province, commodity, Rp/kg.
  const rows = [];
  for (const f of readdirSync(rawDir).filter((f) => /^\d+_\d{4}-\d{2}-01\.json$/.test(f)).sort()) {
    const [code, mo] = f.replace('.json', '').split('_');
    for (const r of JSON.parse(readFileSync(`${rawDir}/${f}`, 'utf8')).data ?? []) {
      if (!PROV[r.ProvID]) throw new Error(`${f}: unknown ProvID ${r.ProvID}`);
      rows.push([mo.slice(0, 7), parseTanggal(r.Tanggal), PROV[r.ProvID], Number(code), r.Nilai].join('\t'));
    }
  }
  rows.sort();
  writeFileSync(OUT, `month\tobs_date\tprovince_code\tcommodity\tprice_idr_per_kg\n${rows.join('\n')}\n`);
  console.log(`wrote ${rows.length} rows to data/food-prices.tsv`);
}

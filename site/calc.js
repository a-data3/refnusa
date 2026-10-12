// Salary calculator: PPh 21 (TER and the December recalculation) and BPJS. A pure module with no
// DOM, no fetch and no Node imports, so the browser pages, the REST route, the MCP tool and the
// tests all run this same code. Rows come in as `data`, with the column names of the database
// tables: { ter: tax_pph21_ter rows, ptkp: tax_ptkp rows, bpjs: bpjs_rates rows }.
// Money is whole rupiah. Percentages are turned into basis points before multiplying so no
// float touches a rupiah figure.

export const PTKP_STATUSES = ['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'];
export const JKK_BANDS = ['sangat_rendah', 'rendah', 'sedang', 'tinggi', 'sangat_tinggi'];

// PP 58/2023 Pasal 2 ayat (4); the same mapping is in data/tax-ter.json (a test keeps them equal).
export const TER_CATEGORY = {
  'TK/0': 'A', 'TK/1': 'A', 'K/0': 'A',
  'TK/2': 'B', 'TK/3': 'B', 'K/1': 'B', 'K/2': 'B',
  'K/3': 'C'
};

// Tarif Pasal 17 ayat (1) huruf a UU PPh, as printed in PMK 168/2023 (slide "Tarif Pasal 17").
export const PASAL_17 = [
  { upto: 60_000_000, rate_percent: 5 },
  { upto: 250_000_000, rate_percent: 15 },
  { upto: 500_000_000, rate_percent: 25 },
  { upto: 5_000_000_000, rate_percent: 30 },
  { upto: Infinity, rate_percent: 35 }
];
export const BIAYA_JABATAN = { rate_percent: 5, max_year_idr: 6_000_000 };

const PMK168 = {
  source_instrument: 'Peraturan Menteri Keuangan Nomor 168 Tahun 2023 tentang Pelaksanaan Pemotongan Pajak Penghasilan Pasal 21',
  source_url: 'https://pajak.go.id/sites/default/files/2024-02/PMK%20168%20Tahun%202023%20Tentang%20PPh%20Pasal%2021%20TER.pdf'
};

export class CalcError extends Error {
  constructor(message) { super(message); this.name = 'CalcError'; }
}

const bp = (percent) => Math.round(percent * 100);
const pct = (base, percent) => Math.round((base * bp(percent)) / 10000);
const pctFloor = (base, percent) => Math.floor((base * bp(percent)) / 10000);

function bpjsRow(rows, program, payer, risk = null) {
  const r = rows.find((x) => x.program === program && x.payer === payer && (x.risk_level ?? null) === risk && (x.status ?? 'current') === 'current');
  if (!r) throw new CalcError(`no current ${program} rate for ${payer}${risk ? ` ${risk}` : ''} in the data`);
  return r;
}
const cite = (r) => ({ source_instrument: r.source_instrument, source_url: r.source_url, effective_date: r.effective_date ?? null });

export function terBracket(ter, category, income) {
  const r = ter.find((x) => x.ter_category === category && x.income_lower_idr <= income && (x.income_upper_idr === null || x.income_upper_idr === undefined || x.income_upper_idr >= income));
  if (!r) throw new CalcError('no TER bracket covers that income');
  return r;
}

// Annual tax under Pasal 17, on a PKP already rounded down to whole thousands.
export function pasal17Tax(pkp) {
  let tax = 0;
  let lower = 0;
  const layers = [];
  for (const l of PASAL_17) {
    if (pkp <= lower) break;
    const slice = Math.min(pkp, l.upto) - lower;
    const amount = pctFloor(slice, l.rate_percent);
    tax += amount;
    layers.push({ rate_percent: l.rate_percent, base_idr: slice, amount_idr: amount });
    lower = l.upto;
  }
  return { tax_idr: tax, layers };
}

// The December (masa pajak terakhir) figure: tax for the whole year less what Jan to Nov withheld.
export function annualPph21({ annualGross, annualPension, ptkpAmount, paidJanNov }) {
  const biayaJabatan = Math.min(pctFloor(annualGross, BIAYA_JABATAN.rate_percent), BIAYA_JABATAN.max_year_idr);
  const neto = annualGross - biayaJabatan - annualPension;
  const pkp = Math.max(0, Math.floor((neto - ptkpAmount) / 1000) * 1000);
  const { tax_idr, layers } = pasal17Tax(pkp);
  return { annual_gross_idr: annualGross, biaya_jabatan_idr: biayaJabatan, pension_contribution_idr: annualPension, net_income_idr: neto, ptkp_idr: ptkpAmount, pkp_idr: pkp, layers, annual_tax_idr: tax_idr, paid_jan_nov_idr: paidJanNov, december_tax_idr: tax_idr - paidJanNov };
}

function checkBpjs(input) {
  const gross = input.gross;
  if (!Number.isInteger(gross) || gross < 0) throw new CalcError('gross must be a whole number of rupiah, zero or more');
  if (!JKK_BANDS.includes(input.jkk_band)) throw new CalcError(`jkk_band must be one of ${JKK_BANDS.join(', ')}`);
  const jpCap = input.jp_cap ?? null;
  if (jpCap !== null && (!Number.isInteger(jpCap) || jpCap <= 0)) throw new CalcError('jp_cap must be a positive whole number of rupiah');
  return { gross, jp: input.jp !== false, jkn: input.jkn !== false, jpCap };
}

// BPJS Ketenagakerjaan and Kesehatan on one monthly wage. input: { gross, jkk_band, jp = true, jkn = true, jp_cap }
export function calcBpjs(input, data) {
  const { gross, jp, jkn, jpCap } = checkBpjs(input);
  const warnings = [];
  const bpjs = data.bpjs;
  const line = (code, label, payer, row, cap) => {
    const base = cap ? Math.min(gross, cap) : gross;
    return { code, label, payer, base_idr: base, cap_idr: cap ?? null, capped: Boolean(cap) && gross > cap, rate_percent: row.rate_percent, amount_idr: pct(base, row.rate_percent), ...cite(row) };
  };
  const jpRow = { w: bpjsRow(bpjs, 'JP', 'worker'), e: bpjsRow(bpjs, 'JP', 'employer') };
  const cap = jpCap ?? jpRow.w.wage_cap_idr ?? null; // the user's own cap wins over the stored 2026 one
  const worker = [line('JHT', 'Jaminan Hari Tua (JHT)', 'worker', bpjsRow(bpjs, 'JHT', 'worker'), null)];
  const employer = [line('JHT', 'Jaminan Hari Tua (JHT)', 'employer', bpjsRow(bpjs, 'JHT', 'employer'), null)];
  if (jp) {
    worker.push(line('JP', 'Jaminan Pensiun (JP)', 'worker', jpRow.w, cap));
    employer.push(line('JP', 'Jaminan Pensiun (JP)', 'employer', jpRow.e, cap));
  }
  employer.push(line('JKK', `Jaminan Kecelakaan Kerja (JKK), risiko ${input.jkk_band.replace('_', ' ')}`, 'employer', bpjsRow(bpjs, 'JKK', 'employer', input.jkk_band), null));
  employer.push(line('JKM', 'Jaminan Kematian (JKM)', 'employer', bpjsRow(bpjs, 'JKM', 'employer'), null));
  if (jkn) {
    const w = bpjsRow(bpjs, 'JKN', 'worker');
    const e = bpjsRow(bpjs, 'JKN', 'employer');
    worker.push(line('JKN', 'BPJS Kesehatan (JKN)', 'worker', w, w.wage_cap_idr));
    employer.push(line('JKN', 'BPJS Kesehatan (JKN)', 'employer', e, e.wage_cap_idr));
  }
  const sum = (ls) => ls.reduce((a, l) => a + l.amount_idr, 0);
  return { gross_idr: gross, worker_deductions: worker, worker_deductions_total_idr: sum(worker), employer_contributions: employer, employer_contributions_total_idr: sum(employer), warnings };
}

// PPh 21 of a permanent employee. input: { bruto (penghasilan bruto sebulan), ptkp, month = 'monthly'|'december', pension = 0 (worker JHT+JP a month) }
export function calcPph21(input, data) {
  const { bruto, ptkp } = input;
  const month = input.month ?? 'monthly';
  if (!Number.isInteger(bruto) || bruto < 0) throw new CalcError('bruto must be a whole number of rupiah, zero or more');
  if (!PTKP_STATUSES.includes(ptkp)) throw new CalcError(`ptkp must be one of ${PTKP_STATUSES.join(', ')}`);
  if (month !== 'monthly' && month !== 'december') throw new CalcError('month must be monthly or december');
  const category = TER_CATEGORY[ptkp];
  const bracket = terBracket(data.ter, category, bruto);
  const monthlyTax = pctFloor(bruto, bracket.rate_percent);
  const ptkpRow = data.ptkp.find((r) => r.status_code === ptkp);
  if (!ptkpRow) throw new CalcError('no PTKP amount for that status in the data');
  const out = {
    method: month === 'monthly' ? 'ter' : 'december', ter_category: category, taxable_gross_idr: bruto,
    ter_rate_percent: bracket.rate_percent, ter_bracket: { lower_idr: bracket.income_lower_idr, upper_idr: bracket.income_upper_idr ?? null },
    ter_tax_idr: monthlyTax, ...cite(bracket), amount_idr: monthlyTax, warnings: []
  };
  if (month === 'december') {
    const d = annualPph21({ annualGross: bruto * 12, annualPension: (input.pension ?? 0) * 12, ptkpAmount: ptkpRow.amount_idr, paidJanNov: monthlyTax * 11 });
    out.december = { ...d, ptkp_source_instrument: ptkpRow.source_instrument, ptkp_source_url: ptkpRow.source_url, ...PMK168 };
    out.amount_idr = d.december_tax_idr;
    if (d.december_tax_idr < 0) out.warnings.push('december_overpaid');
  }
  return out;
}

// input: { gross, ptkp, jkk_band, jp = true, jkn = true, jp_cap, month = 'monthly'|'december', jkn_employer_taxable = true }
export function calcNetSalary(input, data) {
  if (!PTKP_STATUSES.includes(input.ptkp)) throw new CalcError(`ptkp must be one of ${PTKP_STATUSES.join(', ')}`);
  const month = input.month ?? 'monthly';
  const b = calcBpjs(input, data);
  const jknTaxable = input.jkn_employer_taxable !== false;
  // Penghasilan bruto for PPh 21 = pay + the premiums the employer pays for JKK, JKM and (by default) JKN.
  const premiums = b.employer_contributions.filter((l) => l.code === 'JKK' || l.code === 'JKM' || (l.code === 'JKN' && jknTaxable)).reduce((a, l) => a + l.amount_idr, 0);
  const pension = b.worker_deductions.filter((l) => l.code === 'JHT' || l.code === 'JP').reduce((a, l) => a + l.amount_idr, 0);
  const pph21 = calcPph21({ bruto: input.gross + premiums, ptkp: input.ptkp, month, pension }, data);
  pph21.employer_premiums_in_gross_idr = premiums;
  return {
    month,
    gross_idr: input.gross,
    ptkp: input.ptkp,
    worker_deductions: b.worker_deductions,
    worker_deductions_total_idr: b.worker_deductions_total_idr,
    pph21,
    take_home_idr: input.gross - b.worker_deductions_total_idr - pph21.amount_idr,
    employer_contributions: b.employer_contributions,
    employer_contributions_total_idr: b.employer_contributions_total_idr,
    employer_total_cost_idr: input.gross + b.employer_contributions_total_idr,
    assumptions: [
      'Gaji bruto dianggap sama setiap bulan dan seluruhnya menjadi dasar iuran BPJS.',
      month === 'december' ? 'Januari sampai November dipotong dengan tarif efektif bulanan pada gaji yang sama.' : 'Hanya satu bulan antara Januari dan November yang dihitung, dengan tarif efektif bulanan.',
      jknTaxable ? 'Premi JKK, JKM dan JKN yang dibayar pemberi kerja dihitung sebagai penghasilan bruto untuk PPh 21.' : 'Premi JKK dan JKM yang dibayar pemberi kerja dihitung sebagai penghasilan bruto; premi JKN tidak.'
    ],
    warnings: [...b.warnings, ...pph21.warnings]
  };
}

// Rows -> the `data` object calcNetSalary reads. The site build and the route both use it.
export const calcData = ({ ter, ptkp, bpjs }) => ({ ter, ptkp, bpjs: bpjs.filter((r) => r.status === 'current') });

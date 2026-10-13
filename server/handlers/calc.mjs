import { ApiError, requireLoaded } from '../core.mjs';
import { calcData, calcNetSalary, CalcError } from '../../site/calc.js';

// The rows calc.js reads, straight from the database. The static site gets the same rows as calc-data.json.
export function calcRows(db) {
  requireLoaded(db, 'tax_pph21_ter');
  requireLoaded(db, 'tax_ptkp');
  requireLoaded(db, 'bpjs_rates');
  return {
    ter: db.prepare('SELECT ter_category, income_lower_idr, income_upper_idr, rate_percent, source_instrument, effective_date, source_url FROM tax_pph21_ter ORDER BY id').all(),
    ptkp: db.prepare('SELECT status_code, amount_idr, source_instrument, effective_date, source_url FROM tax_ptkp ORDER BY id').all(),
    bpjs: db.prepare("SELECT program, component, payer, risk_level, rate_percent, wage_cap_idr, status, source_instrument, effective_date, source_url FROM bpjs_rates WHERE status = 'current' ORDER BY id").all()
  };
}

export function netSalary(db, args) {
  const { gross, regency_code } = args;
  if (gross === undefined && !regency_code) throw new ApiError(400, 'invalid_parameter', 'give gross, or regency_code to use that kabupaten/kota UMK as the gross');
  if (gross !== undefined && regency_code) throw new ApiError(400, 'invalid_parameter', 'give gross or regency_code, not both');
  let umk = null;
  let g = gross;
  if (regency_code) {
    requireLoaded(db, 'wages_umk');
    umk = db.prepare('SELECT regency_code, regency_name, year, amount_idr, source_instrument, effective_date, source_url FROM wages_umk WHERE regency_code = ? ORDER BY year DESC LIMIT 1').get(regency_code);
    if (!umk) throw new ApiError(404, 'not_found', 'that kabupaten/kota has no confirmed UMK in the data');
    g = umk.amount_idr;
  }
  try {
    const out = calcNetSalary({
      gross: g, ptkp: args.ptkp, jkk_band: args.jkk_band ?? 'sangat_rendah', jp: args.jp !== 'false', jkn: args.jkn !== 'false',
      jp_cap: args.jp_cap, month: args.month, jkn_employer_taxable: args.jkn_employer_taxable !== 'false'
    }, calcData(calcRows(db)));
    return umk ? { umk, ...out } : out;
  } catch (e) {
    if (e instanceof CalcError) throw new ApiError(400, 'invalid_parameter', e.message);
    throw e;
  }
}

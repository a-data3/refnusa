import { ApiError, requireLoaded } from '../core.mjs';

export function ptkp(db, { status }) {
  requireLoaded(db, 'tax_ptkp');
  const r = db.prepare('SELECT status_code, amount_idr, source_instrument, effective_date, source_url FROM tax_ptkp WHERE status_code = ? ORDER BY effective_date DESC LIMIT 1').get(status);
  if (!r) throw new ApiError(404, 'not_found', 'no PTKP amount is recorded for that status');
  return { status: r.status_code, amount_idr: r.amount_idr, period: 'annual', source_instrument: r.source_instrument, effective_date: r.effective_date, source_url: r.source_url };
}

export function ter(db, { category, income_idr }) {
  requireLoaded(db, 'tax_pph21_ter');
  const r = db.prepare('SELECT income_lower_idr, income_upper_idr, rate_percent, source_instrument, effective_date, source_url FROM tax_pph21_ter WHERE ter_category = ? AND income_lower_idr <= ? AND (income_upper_idr IS NULL OR income_upper_idr >= ?)').get(category, income_idr, income_idr);
  if (!r) throw new ApiError(404, 'not_found', 'no bracket covers that income');
  return {
    category, income_idr, rate_percent: r.rate_percent,
    bracket: { lower_idr: r.income_lower_idr, upper_idr: r.income_upper_idr },
    source_instrument: r.source_instrument, effective_date: r.effective_date, source_url: r.source_url
  };
}

// Every bracket of one TER category (or all three), so a chart needs one request, not one per step.
export function terBrackets(db, { category }) {
  requireLoaded(db, 'tax_pph21_ter');
  const rows = db.prepare('SELECT ter_category, income_lower_idr, income_upper_idr, rate_percent, source_instrument, effective_date, source_url FROM tax_pph21_ter WHERE (? IS NULL OR ter_category = ?) ORDER BY ter_category, income_lower_idr').all(category ?? null, category ?? null);
  return {
    brackets: rows.map((r) => ({ category: r.ter_category, lower_idr: r.income_lower_idr, upper_idr: r.income_upper_idr, rate_percent: r.rate_percent })),
    source_instrument: rows[0]?.source_instrument, effective_date: rows[0]?.effective_date, source_url: rows[0]?.source_url
  };
}

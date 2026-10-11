import { ApiError, requireLoaded } from '../core.mjs';

export function rates(db, { program, status = 'current' }) {
  requireLoaded(db, 'bpjs_rates');
  const where = [];
  const args = [];
  if (program) { where.push('program = ?'); args.push(program); }
  if (status !== 'all') { where.push('status = ?'); args.push(status); }
  const rows = db.prepare(`SELECT program, component, payer, risk_level, rate_percent, wage_cap_idr, status, source_instrument, effective_date, source_url, note FROM bpjs_rates ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id`).all(...args);
  if (!rows.length) throw new ApiError(404, 'not_found', 'no rate rows match that program and status');
  return { rates: rows };
}

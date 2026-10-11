import { ApiError, requireLoaded } from '../core.mjs';

export function fees(db, { category, fee_code }) {
  requireLoaded(db, 'passport_fees');
  const where = [];
  const args = [];
  if (category) { where.push('category = ?'); args.push(category); }
  if (fee_code) { where.push('fee_code = ?'); args.push(fee_code); }
  const rows = db.prepare(`SELECT fee_code, category, item, unit, amount_idr, location, source_instrument, effective_date, source_url FROM passport_fees ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id`).all(...args);
  if (!rows.length) throw new ApiError(404, 'not_found', 'no fee matches that category and fee_code');
  return { fees: rows };
}

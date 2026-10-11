import { ApiError, requireLoaded } from '../core.mjs';

export function codes(db, { code, name }) {
  requireLoaded(db, 'bank_codes');
  const where = [];
  const args = [];
  if (code) { where.push('bank_code = ?'); args.push(code); }
  // instr, not LIKE: a percent or underscore in the search text is an ordinary character.
  if (name) { where.push('instr(upper(bank_name), upper(?)) > 0'); args.push(name); }
  const rows = db.prepare(`SELECT bank_code, bank_name, category, note, source_instrument, effective_date, source_url FROM bank_codes ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY bank_code`).all(...args);
  if (!rows.length) throw new ApiError(404, 'not_found', 'no bank in the OJK list matches that code or name');
  return { banks: rows };
}

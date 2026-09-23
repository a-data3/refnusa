import { ApiError, requireLoaded } from '../core.mjs';

export function forRegion(db, { wilayah_code }) {
  requireLoaded(db, 'postal_codes');
  if (wilayah_code.length !== 13) throw new ApiError(400, 'invalid_parameter', 'wilayah_code must be a kelurahan or desa code of 13 characters, like 31.71.01.1001');
  const rows = db.prepare('SELECT postal_code, source_instrument, effective_date FROM postal_codes WHERE wilayah_code = ? ORDER BY postal_code').all(wilayah_code);
  if (!rows.length) throw new ApiError(404, 'not_found', 'no postal code is recorded for that wilayah code');
  return { wilayah_code, postal_codes: rows.map((r) => r.postal_code), source_instrument: rows[0].source_instrument, effective_date: rows[0].effective_date };
}

// REST passes `code`, the MCP tool passes `postal_code`.
export function reverse(db, { code, postal_code }) {
  requireLoaded(db, 'postal_codes');
  const pc = postal_code ?? code;
  const rows = db.prepare('SELECT w.code, w.name, w.level, p.source_instrument, p.effective_date FROM postal_codes p JOIN wilayah w ON w.code = p.wilayah_code WHERE p.postal_code = ? ORDER BY w.code').all(pc);
  if (!rows.length) throw new ApiError(404, 'not_found', 'no region carries that postal code');
  return { postal_code: pc, wilayah: rows.map(({ code: c, name, level }) => ({ code: c, name, level })), source_instrument: rows[0].source_instrument, effective_date: rows[0].effective_date };
}

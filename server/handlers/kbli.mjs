import { ApiError, requireLoaded } from '../core.mjs';

const LIST = 'code, level, parent, title, source_instrument, effective_date, source_url';

// Search by part of the code (prefix) or of the title, optionally one level. instr, not LIKE:
// a percent or underscore in the search text is an ordinary character.
export function search(db, { q, level, limit = 50 }) {
  requireLoaded(db, 'kbli');
  const where = [];
  const args = [];
  if (q) { where.push("(code LIKE ? ESCAPE '\\' OR instr(upper(title), upper(?)) > 0 OR (? = 0 AND instr(upper(coalesce(description, '')), upper(?)) > 0))"); args.push(`${q.toUpperCase().replace(/[\\%_]/g, '\\$&')}%`, q, /^\d+$/.test(q) ? 1 : 0, q); }
  if (level) { where.push('level = ?'); args.push(level); }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT count(*) AS n FROM kbli ${clause}`).get(...args).n;
  if (!total) throw new ApiError(404, 'not_found', 'no KBLI entry matches that query and level');
  // title or code matches first, description-only matches after
  const rank = q ? "CASE WHEN code LIKE ? ESCAPE '\\' OR instr(upper(title), upper(?)) > 0 THEN 0 ELSE 1 END, " : '';
  const rankArgs = q ? [args[0], args[1]] : [];
  const items = db.prepare(`SELECT ${LIST} FROM kbli ${clause} ORDER BY ${rank}CASE WHEN length(code) = 1 THEN 0 ELSE 1 END, code LIMIT ?`).all(...args, ...rankArgs, limit);
  return { total, returned: items.length, items };
}

export function one(db, { code }) {
  requireLoaded(db, 'kbli');
  const get = db.prepare('SELECT code, level, parent, title, description, source_instrument, effective_date, source_url FROM kbli WHERE code = ?');
  const item = get.get(code);
  if (!item) throw new ApiError(404, 'not_found', 'no KBLI entry has that code');
  const ancestors = [];
  for (let p = item.parent; p; ) {
    const a = db.prepare('SELECT code, level, parent, title FROM kbli WHERE code = ?').get(p);
    if (!a) break;
    ancestors.unshift(a);
    p = a.parent;
  }
  const children = db.prepare('SELECT code, level, title FROM kbli WHERE parent = ? ORDER BY code').all(code);
  return { item, ancestors, children };
}

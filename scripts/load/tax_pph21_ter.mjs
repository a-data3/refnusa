import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/tax-ter.json', import.meta.url));

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: 'not loaded yet' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!doc[k]) throw new Error(`data/tax-ter.json: missing ${k}`);
  for (const cat of ['A', 'B', 'C']) {
    const rows = doc.rows.filter((r) => r.ter_category === cat).sort((a, b) => a.income_lower_idr - b.income_lower_idr);
    if (!rows.length || rows[0].income_lower_idr !== 0) throw new Error(`TER ${cat}: must start at 0`);
    rows.forEach((r, i) => {
      const last = i === rows.length - 1;
      if (last !== (r.income_upper_idr === null)) throw new Error(`TER ${cat}: only the top bracket is open-ended`);
      if (i && r.income_lower_idr !== rows[i - 1].income_upper_idr + 1) throw new Error(`TER ${cat}: gap or overlap at ${r.income_lower_idr}`);
      if (i && r.rate_percent < rows[i - 1].rate_percent) throw new Error(`TER ${cat}: rate falls at ${r.income_lower_idr}`);
    });
  }
  const ins = db.prepare('INSERT INTO tax_pph21_ter (ter_category, income_lower_idr, income_upper_idr, rate_percent, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const r of doc.rows) ins.run(r.ter_category, r.income_lower_idr, r.income_upper_idr, r.rate_percent, doc.source_instrument, doc.effective_date, doc.source_url);
  return { status: 'loaded', row_count: doc.rows.length, source_instrument: doc.source_instrument, effective_date: doc.effective_date, note: `${doc.rows.length} monthly brackets in categories A, B and C.` };
}

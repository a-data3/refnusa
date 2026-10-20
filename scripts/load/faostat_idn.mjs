import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));

export function load(db) {
  if (!existsSync(`${DATA}faostat-idn.tsv`) || !existsSync(`${DATA}faostat-idn.json`)) return { status: 'not_loaded', row_count: 0, note: '' };
  const doc = JSON.parse(readFileSync(`${DATA}faostat-idn.json`, 'utf8'));
  const meta = new Map(doc.series.map((s) => [s.id, s]));
  const lines = readFileSync(`${DATA}faostat-idn.tsv`, 'utf8').split('\n').filter(Boolean);
  if (lines[0] !== 'series\tperiod\tvalue\tflag') throw new Error('data/faostat-idn.tsv: unexpected header');
  const ins = db.prepare('INSERT INTO faostat_idn (series, source, item, element, unit, period, value, flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (const line of lines.slice(1)) {
    const [series, period, raw, flag] = line.split('\t');
    const m = meta.get(series);
    if (!m) throw new Error(`data/faostat-idn.tsv: unknown series ${series}`);
    if (!/^\d{4}(-\d{4})?$/.test(period)) throw new Error(`data/faostat-idn.tsv: bad period ${period}`);
    if (raw === '' || !Number.isFinite(Number(raw)) || !flag) throw new Error(`data/faostat-idn.tsv: bad value or flag in ${series} ${period}`);
    ins.run(series, m.source, m.item, m.element, m.unit, period, Number(raw), flag); // the primary key rejects a repeated series/period
  }
  return {
    status: 'partial', row_count: lines.length - 1, source_instrument: 'FAOSTAT bulk files: Suite of Food Security Indicators (FS) and Food Balances 2010- (FBS), area code 101', effective_date: doc.retrieved,
    note: `${meta.size} FAO series for Indonesia, a selected set: FS indicators and FBS supply of main staples. FAO methodology; do not mix with BPS figures.`
  };
}

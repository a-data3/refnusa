import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const NATIONAL = '00';

// Two data sets feed one table: the saved BPS tables, and the monthly inflation series from the BPS WebAPI (scripts/gen-bps-inflation.mjs).
const PARTS = [['bps-stats.tsv', 'bps-indicators.json'], ['bps-inflation.tsv', 'bps-inflation-indicators.json']];

export function load(db) {
  if (!existsSync(`${DATA}bps-stats.tsv`) || !existsSync(`${DATA}bps-indicators.json`)) return { status: 'not_loaded', row_count: 0, note: '' };
  const ind = new Map();
  const insInd = db.prepare('INSERT INTO stats_indicators (id, title, unit, level, source_instrument, source_url, source_files, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const level = db.prepare('SELECT level FROM wilayah WHERE code = ?');
  const ins = db.prepare('INSERT INTO stats (indicator, period, region_code, value) VALUES (?, ?, ?, ?)');
  const used = new Set();
  let rows = 0; let retrieved = '';
  for (const [tsv, json] of PARTS) {
  const doc = JSON.parse(readFileSync(`${DATA}${json}`, 'utf8'));
  if (doc.retrieved > retrieved) retrieved = doc.retrieved;
  for (const i of doc.indicators) {
    for (const k of ['id', 'title', 'unit', 'level', 'source_instrument', 'source_url', 'source_files', 'note']) if (!i[k]) throw new Error(`data/${json}: ${i.id} lacks ${k}`);
    if (ind.has(i.id)) throw new Error(`data/${json}: duplicate indicator ${i.id}`);
    ind.set(i.id, i);
    insInd.run(i.id, i.title, i.unit, i.level, i.source_instrument, i.source_url, i.source_files, i.note);
  }
  const lines = readFileSync(`${DATA}${tsv}`, 'utf8').split('\n').map((l) => l.replace(/\r$/, '')).filter(Boolean);
  if (lines[0] !== 'indicator\tregion_code\tperiod\tvalue') throw new Error(`data/${tsv}: unexpected header`);
  for (const line of lines.slice(1)) {
    const [indicator, code, period, raw] = line.split('\t');
    const i = ind.get(indicator);
    if (!i) throw new Error(`data/${tsv}: unknown indicator ${indicator}`);
    if (!/^\d{4}(-\d{2})?$/.test(period)) throw new Error(`data/${tsv}: bad period ${period}`);
    const value = Number(raw);
    if (raw === '' || !Number.isFinite(value)) throw new Error(`data/${tsv}: bad value ${indicator} ${code} ${period}`);
    if (code !== NATIONAL) {
      const w = level.get(code);
      if (!w) throw new Error(`data/${tsv}: unknown region ${code}`);
      if (w.level !== i.level) throw new Error(`data/${tsv}: ${indicator} is ${i.level}-level, ${code} is ${w.level}`);
    } else if (i.level !== 'provinsi') throw new Error(`data/${tsv}: ${indicator} has no national row`);
    ins.run(indicator, period, code, value); // the primary key rejects a repeated indicator/period/region
    used.add(indicator);
  }
  rows += lines.length - 1;
  }
  for (const id of ind.keys()) if (!used.has(id)) throw new Error(`data/bps-stats: no rows for ${id}`);
  return {
    status: 'partial', row_count: rows, source_instrument: 'BPS statistics tables, one per indicator (see /v1/stats/indicators)', effective_date: retrieved,
    note: `${ind.size} indicators from BPS tables read on 2026-10-12 to ${retrieved} (inflation from the BPS WebAPI). Coverage differs by indicator: periods and gaps are listed per indicator. National rows use region code ${NATIONAL}.`
  };
}

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/fuel-prices.json', import.meta.url));
const CODES = ['kerosene', 'gas_oil', 'ron90'];

export function validateRows(head, rows) {
  for (const k of ['source_instrument', 'effective_date', 'source_url']) if (!head[k]) throw new Error(`data/fuel-prices.json: missing ${k}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(head.effective_date)) throw new Error('data/fuel-prices.json: effective_date must be YYYY-MM-DD');
  const seen = new Set();
  for (const r of rows) {
    if (!CODES.includes(r.fuel_code)) throw new Error(`data/fuel-prices.json: unknown fuel_code ${JSON.stringify(r.fuel_code)}`);
    if (seen.has(r.fuel_code)) throw new Error(`data/fuel-prices.json: duplicate fuel_code ${r.fuel_code}`);
    seen.add(r.fuel_code);
    if (!r.fuel_name || !r.category || !r.taxes_included) throw new Error(`data/fuel-prices.json: ${r.fuel_code} lacks a name, category or tax statement`);
    if (!Number.isInteger(r.price_idr_per_litre) || r.price_idr_per_litre < 1000 || r.price_idr_per_litre > 100000) throw new Error(`data/fuel-prices.json: implausible price for ${r.fuel_code}`);
  }
}

export function load(db) {
  if (!existsSync(FILE)) return { status: 'not_loaded', row_count: 0, note: '' };
  const doc = JSON.parse(readFileSync(FILE, 'utf8'));
  validateRows(doc, doc.rows);
  const ins = db.prepare('INSERT INTO fuel_prices (fuel_code, fuel_name, category, price_idr_per_litre, taxes_included, note, source_instrument, effective_date, source_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const r of doc.rows) ins.run(r.fuel_code, r.fuel_name, r.category, r.price_idr_per_litre, r.taxes_included, r.note ?? null, doc.source_instrument, doc.effective_date, doc.source_url);
  return {
    status: 'partial', row_count: doc.rows.length, source_instrument: doc.source_instrument, effective_date: doc.effective_date,
    note: 'Subsidised and special-assignment fuels only (Solar, minyak tanah, RON 90), from the decree as printed on the ESDM Migas page; the JDIH PDF was unavailable. Non-subsidised prices (Pertamax and others, per province) are left out: the published table carries an unreliable validity date.'
  };
}

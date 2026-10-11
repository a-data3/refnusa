import { ApiError, requireLoaded } from '../core.mjs';

export function prices(db, { fuel }) {
  requireLoaded(db, 'fuel_prices');
  const rows = db.prepare(`SELECT fuel_code, fuel_name, category, price_idr_per_litre, taxes_included, note, source_instrument, effective_date, source_url FROM fuel_prices ${fuel ? 'WHERE fuel_code = ?' : ''} ORDER BY id`).all(...(fuel ? [fuel] : []));
  if (!rows.length) throw new ApiError(404, 'not_found', 'no fuel price is recorded for that fuel');
  return { fuel_prices: rows };
}

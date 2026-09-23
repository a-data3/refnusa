// Records the calculation method; prayer times themselves are computed per request.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../data/prayer-method.json', import.meta.url));

export function load(db) {
  const m = JSON.parse(readFileSync(FILE, 'utf8'));
  db.prepare('INSERT INTO prayer_method (id, method_name, fajr_angle, isha_angle, asr_factor, ihtiyat_minutes, dhuhr_offset_minutes, source_instrument, effective_date, notes) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(m.method_name, m.fajr_angle, m.isha_angle, m.asr_factor, m.ihtiyat_minutes, m.dhuhr_offset_minutes, m.source_instrument, m.effective_date, m.notes);
  const cities = db.prepare("SELECT COUNT(*) AS n FROM wilayah WHERE level = 'kabupaten' AND latitude IS NOT NULL").get().n;
  if (!cities) return { status: 'not_loaded', row_count: 0, note: 'needs wilayah coordinates first' };
  return { status: 'loaded', row_count: cities, source_instrument: m.source_instrument, effective_date: m.effective_date, note: `Computed for ${cities} kabupaten/kota by ${m.method_name}; not an official Kemenag feed.` };
}

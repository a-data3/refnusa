import { ApiError, requireLoaded } from '../core.mjs';
import { prayerTimes } from '../prayer.mjs';

const ZONE = { 7: 'WIB', 8: 'WITA', 9: 'WIT' };

export function times(db, { city_code, date }) {
  requireLoaded(db, 'prayer_times');
  if (city_code.length < 5) throw new ApiError(400, 'invalid_parameter', 'city_code must be a kabupaten/kota code of 5 characters, like 31.71, or a code below one');
  const city = db.prepare('SELECT code, name, latitude, longitude, elevation_m, utc_offset FROM wilayah WHERE code = ?').get(city_code.slice(0, 5));
  if (!city) throw new ApiError(404, 'not_found', 'no kabupaten/kota has that code');
  if (city.latitude === null) throw new ApiError(404, 'not_found', 'no coordinates are recorded for that kabupaten/kota');
  const m = db.prepare('SELECT * FROM prayer_method WHERE id = 1').get();
  return {
    city_code: city.code,
    city_name: city.name,
    date,
    timezone: ZONE[city.utc_offset],
    utc_offset: city.utc_offset,
    ...prayerTimes(date, city.latitude, city.longitude, city.utc_offset, city.elevation_m, m),
    method: 'computed, not an official Kemenag feed',
    parameters: { fajr_angle: m.fajr_angle, isha_angle: m.isha_angle, asr_factor: m.asr_factor, ihtiyat_minutes: m.ihtiyat_minutes, dhuhr_offset_minutes: m.dhuhr_offset_minutes },
    source_instrument: m.source_instrument,
    effective_date: m.effective_date
  };
}

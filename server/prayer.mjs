// Solar-position hisab, the approach of open-source libraries such as PrayTimes: the sun's declination
// and the equation of time for the date, Dzuhur at solar transit, Subuh and Isya at fixed twilight
// angles below the horizon, Ashar at a shadow ratio, Terbit and Maghrib at the horizon (0.833 degrees
// for refraction and the sun's radius, plus a dip for elevation). One refinement pass per time.
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const fix = (a, m) => ((a % m) + m) % m;

function julian(year, month, day) {
  if (month <= 2) { year -= 1; month += 12; }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5;
}

// Declination in degrees and equation of time in hours, at Julian date jd.
function sun(jd) {
  const d = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * d, 360);
  const q = fix(280.459 + 0.98564736 * d, 360);
  const l = fix(q + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g)), 360);
  const e = 23.439 - 0.00000036 * d;
  const ra = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(l)), Math.cos(rad(l)))) / 15, 24);
  return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(l)))), eqt: q / 15 - ra };
}

const hhmm = (hours, roundUp) => {
  const m = fix(roundUp ? Math.ceil(hours * 60 - 1e-9) : Math.floor(hours * 60 + 1e-9), 1440);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export function prayerTimes(date, lat, lng, utcOffset, elevation, method) {
  const [y, mo, d] = date.split('-').map(Number);
  const jd = julian(y, mo, d) - lng / (15 * 24);
  const noon = (t) => fix(12 - sun(jd + t).eqt, 24);
  const atAngle = (angle, t, before) => {
    const { decl } = sun(jd + t);
    const cos = (-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat)));
    const h = deg(Math.acos(Math.min(1, Math.max(-1, cos)))) / 15;
    return noon(t) + (before ? -h : h);
  };
  const asr = (factor, t) => {
    const { decl } = sun(jd + t);
    return atAngle(-deg(Math.atan(1 / (factor + Math.tan(rad(Math.abs(lat - decl)))))), t, false);
  };
  const horizon = 0.833 + 0.0347 * Math.sqrt(Math.max(elevation ?? 0, 0));
  const p = (h) => h / 24;
  const raw = {
    fajr: atAngle(method.fajr_angle, p(5), true),
    sunrise: atAngle(horizon, p(6), true),
    dzuhur: noon(p(12)) + (method.dhuhr_offset_minutes ?? 0) / 60,
    ashr: asr(method.asr_factor, p(13)),
    maghrib: atAngle(horizon, p(18), false),
    isha: atAngle(method.isha_angle, p(18), false)
  };
  const zone = utcOffset - lng / 15;
  const ih = (method.ihtiyat_minutes ?? 0) / 60;
  return Object.fromEntries(Object.entries(raw).map(([k, h]) => [k, k === 'sunrise' ? hhmm(h + zone - ih, false) : hhmm(h + zone + ih, true)]));
}

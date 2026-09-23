// NIK: 16 digits, PP KK CC DD MM YY SSSS. Province, kabupaten/kota and kecamatan codes, birth day
// (plus 40 for women), month, two-digit year, then a sequence number. Returns what the digits say,
// never the NIK itself.
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function parseNik(value) {
  const nik = String(value);
  if (!/^\d{16}$/.test(nik)) return { format_valid: false, reason: 'a NIK has exactly 16 digits' };
  const num = (from, len) => Number(nik.slice(from, from + len));
  const raw = num(6, 2);
  const month = num(8, 2);
  const yy = nik.slice(10, 12);
  const sex = raw > 40 ? 'female' : 'male';
  const day = raw > 40 ? raw - 40 : raw;
  if (month < 1 || month > 12) return { format_valid: false, reason: 'digits 9 and 10 are not a month' };
  const last = month === 2 ? (Number(yy) % 4 === 0 ? 29 : 28) : DAYS[month - 1];
  if (day < 1 || day > last) return { format_valid: false, reason: 'digits 7 and 8 are not a day of that month' };
  if (num(12, 4) === 0) return { format_valid: false, reason: 'digits 13 to 16 cannot be 0000' };
  return { format_valid: true, kecamatan_code: `${nik.slice(0, 2)}.${nik.slice(2, 4)}.${nik.slice(4, 6)}`, sex, birth: { day, month, year_2digit: yy } };
}

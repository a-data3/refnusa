// Indonesian plate format: one or two letters, one to four digits, up to three letters.
export function parsePlate(value) {
  const s = String(value).toUpperCase().replace(/\s+/g, ' ').trim();
  const m = /^([A-Z]{1,2}) ?(\d{1,4}) ?([A-Z]{0,3})$/.exec(s);
  if (!m) return { valid: false, reason: 'a plate is one or two letters, one to four digits, then up to three letters' };
  return { valid: true, plate: [m[1], m[2], m[3]].filter(Boolean).join(' '), prefix: m[1] };
}

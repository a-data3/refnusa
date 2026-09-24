import { requireLoaded } from '../core.mjs';
import { parseNik } from '../nik.mjs';
import { parsePlate } from '../plate.mjs';

// Literal built from data/nik-source.json (source_instrument, article, source_url): scout task D5's
// verified instrument for the NIK digit layout. A literal, not a data/ read, because the deploy
// ships server/ and build/ only; the server must never read data/ at runtime.
const NIK_STRUCTURE_SOURCE = 'Peraturan Pemerintah Republik Indonesia Nomor 40 Tahun 2019 tentang Pelaksanaan Undang-Undang Nomor 23 Tahun 2006 tentang Administrasi Kependudukan sebagaimana telah diubah dengan Undang-Undang Nomor 24 Tahun 2013 tentang Perubahan atas Undang-Undang Nomor 23 Tahun 2006 tentang Administrasi Kependudukan, Pasal 31 ayat (1) (https://peraturan.bpk.go.id/Details/108801/pp-no-40-tahun-2019)';

export function nik(db, { nik: value }) {
  requireLoaded(db, 'wilayah');
  const src = db.prepare("SELECT source_instrument, effective_date FROM datasets WHERE dataset = 'wilayah'").get();
  const p = parseNik(value);
  const base = { ...(NIK_STRUCTURE_SOURCE ? { structure_source: NIK_STRUCTURE_SOURCE } : {}), ...src };
  if (!p.format_valid) return { format_valid: false, reason: p.reason, region_found: false, ...base };
  const name = (code) => db.prepare('SELECT name FROM wilayah WHERE code = ?').get(code)?.name;
  const kec = name(p.kecamatan_code);
  const kab = name(p.kecamatan_code.slice(0, 5));
  const prov = name(p.kecamatan_code.slice(0, 2));
  return {
    format_valid: true,
    region_found: Boolean(kec),
    ...(prov ? { province: prov } : {}),
    ...(kab ? { kabupaten_kota: kab } : {}),
    ...(kec ? { kecamatan: kec } : { note: 'The region digits match no current wilayah code. A NIK issued before a regency split can still be genuine.' }),
    sex: p.sex,
    birth: p.birth,
    ...base
  };
}

export function plate(db, { plate: value }) {
  const p = parsePlate(value);
  if (!p.valid) {
    const src = db.prepare("SELECT source_instrument, effective_date FROM datasets WHERE dataset = 'plate_prefixes'").get();
    return { ...p, ...src };
  }
  const table = db.prepare("SELECT status FROM datasets WHERE dataset = 'plate_prefixes'").get();
  if (!table || table.status === 'not_loaded') return { ...p, note: 'plate_prefixes: not loaded yet, so only the format was checked' };
  const row = db.prepare('SELECT region_name, source_instrument, effective_date FROM plate_prefixes WHERE prefix = ?').get(p.prefix);
  return row ? { ...p, ...row } : { ...p, note: 'the prefix is not in the loaded table' };
}

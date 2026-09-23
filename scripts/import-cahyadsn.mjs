// node scripts/import-cahyadsn.mjs [sourceDir]
// Converts the cached cahyadsn dumps (default ../_local_state/sources/cahyadsn) into committed files:
//   data/wilayah.tsv         code, name                                   every level, from db/wilayah.sql
//   data/wilayah-coords.tsv  code, latitude, longitude, elevation_m, utc_offset   provinces and kab/kota
//   data/postal-codes.tsv    wilayah_code, postal_code                    from json/wilayah_kodepos.json
// Re-run after every Kemendagri wilayah reissue (WORKBOOK section 5), then update data/wilayah.meta.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = process.argv[2] || fileURLToPath(new URL('../../_local_state/sources/cahyadsn/', import.meta.url));
const name = (s) => {
  const v = s.replace(/''/g, "'");
  if (/[\t\r\n]/.test(v) || !v.trim()) throw new Error(`unusable name: ${JSON.stringify(v)}`);
  return v;
};

const wilayah = [...readFileSync(`${SRC}/wilayah.sql`, 'utf8').matchAll(/^\('([0-9.]+)','((?:[^']|'')*)'\)[,;]\s*$/gm)]
  .map((m) => `${m[1]}\t${name(m[2])}`);
const coords = [...readFileSync(`${SRC}/wilayah_level_1_2.sql`, 'utf8').matchAll(/^\('([0-9.]+)','(?:[^']|'')*','(?:[^']|'')*', *(-?[0-9.]+), *(-?[0-9.]+), *(-?[0-9.]+), *([0-9]+),/gm)]
  .map((m) => [m[1], Number(m[2]).toFixed(6), Number(m[3]).toFixed(6), m[4], m[5]].join('\t'));
const postal = Object.entries(JSON.parse(readFileSync(`${SRC}/wilayah_kodepos.json`, 'utf8'))).map(([c, p]) => `${c}\t${p}`);

if (wilayah.length < 90000 || coords.length < 500 || postal.length < 80000) {
  throw new Error(`unexpected counts: wilayah ${wilayah.length}, coords ${coords.length}, postal ${postal.length}`);
}
writeFileSync(`${ROOT}data/wilayah.tsv`, `code\tname\n${wilayah.join('\n')}\n`);
writeFileSync(`${ROOT}data/wilayah-coords.tsv`, `code\tlatitude\tlongitude\televation_m\tutc_offset\n${coords.join('\n')}\n`);
writeFileSync(`${ROOT}data/postal-codes.tsv`, `wilayah_code\tpostal_code\n${postal.join('\n')}\n`);
console.log(`wilayah ${wilayah.length}, coordinates ${coords.length}, postal ${postal.length}`);

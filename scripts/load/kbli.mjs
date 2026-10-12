import { loadRows } from './_rows.mjs';

const LEN = { kategori: /^[A-U]$/, golongan_pokok: /^\d{2}$/, golongan: /^\d{3}$/, subgolongan: /^\d{4}$/, kelompok: /^\d{5}$/ };
const PARENT_LEN = { golongan_pokok: 'kategori', golongan: 'golongan_pokok', subgolongan: 'golongan', kelompok: 'subgolongan' };

export function load(db) {
  const codes = new Map();
  const r = loadRows(db, {
    file: 'kbli-2020.json', table: 'kbli', columns: ['code', 'level', 'parent', 'title', 'description', 'source_instrument', 'effective_date', 'source_url'],
    check: (row) => {
      if (!LEN[row.level]?.test(row.code)) throw new Error(`data/kbli-2020.json: ${row.code} does not fit level ${row.level}`);
      if (!row.title || !row.description) throw new Error(`data/kbli-2020.json: ${row.code} lacks title or description`);
      codes.set(row.code, row);
    },
    note: 'KBLI 2020 (Peraturan BPS 2/2020), all five levels parsed from the BPS PDF: 21 kategori, 88 golongan pokok, 245 golongan, 567 subgolongan, 1,789 kelompok. Descriptions are the PDF text joined into one line; line-break artefacts remain in a few of them. Post-2020 revisions and errata are not applied.'
  });
  for (const row of r.rows ?? []) {
    if (row.level === 'kategori') continue;
    const p = codes.get(row.parent);
    if (!p || p.level !== PARENT_LEN[row.level]) throw new Error(`data/kbli-2020.json: ${row.code} has no valid parent`);
  }
  delete r.rows;
  return r;
}

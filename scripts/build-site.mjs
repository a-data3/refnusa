// node scripts/build-site.mjs <origin> [outDir]
// Copies site/ to outDir (default build/site), replaces __ORIGIN__ with <origin>, and fills the
// <!--DATASETS-->, <!--ROUTES--> and <!--TOOLS--> markers from build/refnusa.db and the route
// table, so the page states the coverage of the database it ships with and never drifts from the code.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { ROUTES } from '../server/routes.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const STATUS = { loaded: 'Loaded', partial: 'Partial', not_loaded: 'Not loaded yet' };
const LABEL = {
  holidays: 'Public holidays and cuti bersama',
  wages_ump: 'Provincial minimum wage (UMP)',
  wages_umk: 'Regency and city minimum wage (UMK), starter set',
  wilayah: 'Administrative region codes, province to kelurahan',
  postal_codes: 'Postal codes per kelurahan and desa',
  tax_pph21_ter: 'PPh 21 effective average rates (TER)',
  tax_ptkp: 'Non-taxable income (PTKP)',
  prayer_times: 'Prayer times, computed',
  plate_prefixes: 'Vehicle plate prefixes'
};

export function buildSite(origin, out = join(ROOT, 'build/site'), dbPath = join(ROOT, 'build/refnusa.db')) {
  if (!/^https?:\/\/[a-z0-9.:-]+$/i.test(origin)) throw new Error('origin must look like https://host');
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const datasets = db.prepare('SELECT dataset, status, row_count, source_instrument, note FROM datasets').all();
  db.close();
  // data-label feeds td::before on narrow viewports (site.css), where the table lays out as
  // stacked rows instead of columns and each value needs its column name shown inline.
  const cell = (s, label) => `<td data-label="${esc(label)}">${s}</td>`;
  const blocks = {
    '<!--DATASETS-->': datasets.map((d) => `<tr>${cell(`<code>${esc(d.dataset)}</code>`, 'Dataset')}${cell(`${esc(LABEL[d.dataset] ?? d.dataset)}${d.note ? `<span class="note">${esc(d.note)}</span>` : ''}`, 'What it holds')}${cell(d.source_instrument ? esc(d.source_instrument) : 'Not sourced yet', 'Source instrument')}${cell(d.row_count.toLocaleString('en-US'), 'Rows')}${cell(`<span class="status">${STATUS[d.status]}</span>`, 'Status')}</tr>`).join('\n'),
    '<!--ROUTES-->': ROUTES.filter((r) => r.method).map((r) => `<tr>${cell(`<code>${r.method} ${esc(r.path)}</code>`, 'Route')}${cell(Object.entries(r.params).map(([k, p]) => `<code>${esc(k)}</code>${p.required ? '' : ' (optional)'}`).join(', ') || 'None', 'Parameters')}${cell(esc(r.description), 'Returns')}</tr>`).join('\n'),
    '<!--TOOLS-->': ROUTES.filter((r) => r.tool).map((r) => `<dt><code>${esc(r.tool)}</code></dt><dd>${esc(r.description)}</dd>`).join('\n')
  };
  rmSync(out, { recursive: true, force: true });
  cpSync(join(ROOT, 'site'), out, { recursive: true });
  for (const f of readdirSync(out).filter((n) => n.endsWith('.html'))) {
    let text = readFileSync(join(out, f), 'utf8').replaceAll('__ORIGIN__', origin);
    for (const [marker, value] of Object.entries(blocks)) text = text.replace(marker, value);
    writeFileSync(join(out, f), text);
  }
  return out;
}

if (import.meta.main) {
  if (!process.argv[2]) { console.error('usage: node scripts/build-site.mjs https://HOST [outDir]'); process.exit(2); }
  console.log(`wrote ${buildSite(process.argv[2], process.argv[3])}`);
}

// Purchasing power, in-province comparison, caveats and source links on the static region pages (built by npm pretest).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, TEST_SITE } from './helpers.mjs';

const page = (p) => readFileSync(join(TEST_SITE, p, 'index.html'), 'utf8');
const tsv = (f) => readFileSync(join(ROOT, 'data', f), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split('\t'));
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const nfk = (n) => new Intl.NumberFormat('id-ID').format(n);
const umk = JSON.parse(readFileSync(join(ROOT, 'data/umk-2026.json'), 'utf8')).rows.find((r) => r.regency_code === '32.73');
const meta = JSON.parse(readFileSync(join(ROOT, 'data/food-prices.meta.json'), 'utf8'));
const latest = tsv('food-prices-latest.tsv');

test('Kota Bandung UMK 2026 shows five rows equal to floor(UMK / price) with dates', () => {
  const h = page('umk/2026/kota-bandung'), body = h.slice(h.indexOf('Daya beli UMK'));
  const rows = [...body.slice(0, body.indexOf('</table>')).matchAll(/<tr><td>([^<]+)<\/td><td class="num">[^<]+<\/td><td>([^<]+)<\/td><td class="num">([\d.]+) kg<\/td><\/tr>/g)];
  assert.equal(rows.length, 5);
  const code = { Beras: 'beras', 'Telur ayam': 'telur_ayam', 'Daging ayam': 'daging_ayam', 'Gula pasir': 'gula_pasir', 'Minyak goreng': 'minyak_goreng' };
  for (const [, name, mk, kg] of rows) {
    const id = meta.items.find((i) => i.code === code[name]).pihps_id;
    const want = ['tradisional', 'modern'].map((m) => latest.find(([, pc, i, mm]) => pc === '32' && i === id && mm === m)).find(Boolean);
    assert.equal(Number(kg.replaceAll('.', '')), Math.floor(umk.amount_idr / Number(want[4])), name);
    assert.match(mk, /\d{4}$/, 'date shown');
    assert.ok(mk.startsWith(want[3] === 'modern' ? 'Modern' : 'Tradisional'));
  }
  assert.match(body, /kali<\/strong> garis kemiskinan/);
  assert.match(body, /Cara menghitung/);
  assert.match(text(body), /bukan perkiraan biaya hidup/);
});

test('UMP Papua Pegunungan 2026 says PIHPS has no figures and shows no kg figure', () => {
  const h = page('ump/2026/papua-pegunungan');
  assert.match(h, /PIHPS \(Bank Indonesia\) belum punya harga pangan untuk Papua Pegunungan/);
  assert.doesNotMatch(h, /\d kg</);
});

test('older years carry the in-province table and no purchasing block', () => {
  const h = page('umk/2024/kota-palembang');
  assert.doesNotMatch(h, /Daya beli/);
  assert.match(h, /Dibanding daerah lain di Sumatera Selatan \(2024\)/);
  assert.match(h, /aria-current="page"><td>Kota Palembang/);
  assert.match(h, /href="\/peta\.html#umk\/2024\/banding\/16\.71"/);
  assert.match(h, /Selisih upah bukan saran/);
  assert.match(page('ump/2026/jawa-barat'), /peringkat \d+ dari \d+ provinsi[\s\S]*#ump\/2026\/banding\/32/);
});

test('every UMP and UMK page has a caveat line and a source link; year indexes have one link per row', () => {
  for (const kind of ['ump', 'umk']) {
    for (const y of readdirSync(join(TEST_SITE, kind)).filter((d) => /^\d{4}$/.test(d))) {
      for (const r of readdirSync(join(TEST_SITE, kind, y), { withFileTypes: true }).filter((e) => e.isDirectory())) {
        const h = page(`${kind}/${y}/${r.name}`);
        assert.match(h, /<b>Catatan:<\/b>/, `${kind}/${y}/${r.name}`);
        assert.match(h, /<dt>Sumber resmi<\/dt><dd><a href="https?:[^"]+" rel="noopener">/, `${kind}/${y}/${r.name}`);
      }
    }
  }
  const idx = page('ump/2026');
  const body = idx.slice(idx.indexOf('<tbody>'), idx.indexOf('</tbody>'));
  const trs = body.split('<tr>').slice(1);
  assert.ok(trs.length >= 30);
  for (const tr of trs) assert.equal((tr.match(/rel="noopener"/g) || []).length, 1);
  assert.match(page('umk/2026'), /<th scope="col">Sumber<\/th>/);
});

test('other families show their dataset caveat', () => {
  for (const p of ['jadwal-sholat/kota-bandung', 'jadwal-sholat', 'libur-nasional/2026', 'libur-nasional', 'kode-pos', 'kode-pos/jawa-barat/kota-bandung', 'ump', 'umk']) {
    assert.ok(existsSync(join(TEST_SITE, p, 'index.html')), p);
    assert.match(page(p), /<p class="note"><b>Catatan:<\/b> [^<]{20,}/, p);
  }
  assert.ok(nfk(1) === '1');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, inflateRawSync } from 'node:zlib';
import { xlsx } from '../scripts/xlsx.mjs';

// Reads the central directory and inflates every part, checking each CRC.
function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), size = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const data = inflateRawSync(buf.subarray(start, start + csize));
    assert.equal(data.length, size, name);
    assert.equal(crc32(data), crc, name);
    out[name] = data.toString('utf8');
    p += 46 + nl;
  }
  return out;
}

test('xlsx writes a readable package with numbers, escaped strings and two sheets', () => {
  const parts = unzip(xlsx([
    { name: 'Data', columns: ['kode', 'nama', 'nilai'], rows: [['31', 'A & B <c>', 1234], ['32', 'x\u0001y', null]] },
    { name: 'Sumber', columns: ['kunci', 'nilai'], rows: [['sumber', 'BPS']] }
  ]));
  assert.deepEqual(Object.keys(parts).sort(), ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']);
  const s1 = parts['xl/worksheets/sheet1.xml'];
  assert.match(s1, /<c r="C2"><v>1234<\/v><\/c>/);
  assert.match(s1, />A &amp; B &lt;c&gt;</);
  assert.match(s1, />xy</);
  assert.doesNotMatch(s1, /r="C3"/);
  assert.match(parts['xl/workbook.xml'], /name="Sumber" sheetId="2"/);
});

test('xlsx column letters pass Z and a bad sheet name is refused', () => {
  const wide = Array.from({ length: 28 }, (_, i) => `c${i}`);
  const parts = unzip(xlsx([{ name: 'Data', columns: wide, rows: [] }]));
  assert.match(parts['xl/worksheets/sheet1.xml'], /r="AB1"/);
  assert.throws(() => xlsx([{ name: 'a/b', columns: [], rows: [] }]));
});

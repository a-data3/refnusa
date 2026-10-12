// node scripts/build-map.mjs
// Reads the cahyadsn boundary GeoJSON from _local_state/sources/boundaries/cahyadsn/ (not shipped),
// simplifies it (Douglas-Peucker, written here, no dependency), projects it (equirectangular, the
// distortion across Indonesia is under 1 percent), and writes compact SVG path data to site/map/:
//   provinsi.json   the 38 provinces in one viewBox
//   kab-<kode>.json the kabupaten/kota of one province, each in its own viewBox
//   kab-all.json    all 514 kabupaten/kota in one national viewBox
// The output is committed, so deploy needs no _local_state.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join('_local_state', 'sources', 'boundaries', 'cahyadsn');
function join(...p) { return p.join('/'); }
const SRC_DIR = fileURLToPath(new URL(`../../${SRC}/`, import.meta.url));
const OUT = ROOT + 'site/map/';

const NATIONAL = { size: 2000, tol: 0.45, minArea: 1 };   // units of the 2000-wide box
const REGIONAL = { size: 1600, tol: 0.5, minArea: 0.5 };

// Douglas-Peucker on a closed ring: anchor on the first point and the point farthest from it.
function dp(pts, tol) {
  const n = pts.length - 1; // ring is closed, last == first
  if (n < 3) return pts;
  let far = 1, fd = -1;
  for (let i = 1; i < n; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n + 1);
  keep[0] = keep[far] = keep[n] = 1;
  const stack = [[0, far], [far, n]];
  const t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len2 = dx * dx + dy * dy;
    let m = -1, md = t2;
    for (let i = a + 1; i < b; i++) {
      let d;
      if (len2 === 0) d = (pts[i][0] - ax) ** 2 + (pts[i][1] - ay) ** 2;
      else { const cr = dx * (pts[i][1] - ay) - dy * (pts[i][0] - ax); d = cr * cr / len2; }
      if (d > md) { md = d; m = i; }
    }
    if (m >= 0) { keep[m] = 1; stack.push([a, m], [m, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = (r) => { let s = 0; for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return Math.abs(s) / 2; };

function rings(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  return polys.flatMap((p) => p); // outer and holes; holes use even-odd fill below
}

// Builds {viewBox, regions} for a FeatureCollection subset with one scale and the given settings.
function build(features, { size, tol, minArea }) {
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const f of features) for (const r of rings(f.geometry)) for (const [x, y] of r) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  const s = size / Math.max(maxX - minX, maxY - minY);
  const W = Math.ceil((maxX - minX) * s), H = Math.ceil((maxY - minY) * s);
  const proj = ([x, y]) => [Math.round((x - minX) * s), Math.round((maxY - y) * s)];
  const regions = features.map((f) => {
    const out = [];
    let biggest = null, biggestA = -1;
    for (const r of rings(f.geometry)) {
      let p = r.map(proj);
      p = p.filter((q, i) => i === 0 || q[0] !== p[i - 1][0] || q[1] !== p[i - 1][1]);
      if (p[0][0] !== p[p.length - 1][0] || p[0][1] !== p[p.length - 1][1]) p.push(p[0]);
      const a = area(p);
      const q = dp(p, tol);
      if (q.length >= 4 && area(q) > 0) {
        if (a > biggestA) { biggestA = a; biggest = q; }
        if (a >= minArea) out.push(q);
      }
    }
    if (!out.length && biggest) out.push(biggest);
    let d = '';
    for (const q of out) {
      d += `M${q[0][0]} ${q[0][1]}l`;
      let prev = q[0], first = true, buf = '';
      for (let i = 1; i < q.length - 1; i++) {
        const dx = q[i][0] - prev[0], dy = q[i][1] - prev[1];
        const sx = String(dx), sy = String(dy);
        buf += (first || dx < 0 ? '' : ' ') + sx + (dy < 0 ? '' : ' ') + sy;
        first = false; prev = q[i];
      }
      d += buf + 'z';
    }
    const [cx, cy] = proj([f.properties.lng, f.properties.lat]);
    return { c: f.properties.kode, n: f.properties.nama, d, x: cx, y: cy };
  });
  return { viewBox: [0, 0, W, H], regions };
}

const read = (f) => JSON.parse(readFileSync(SRC_DIR + f, 'utf8')).features;
mkdirSync(OUT, { recursive: true });

const prov = read('cahyadsn-prov-38.geojson');
const pj = JSON.stringify(build(prov, NATIONAL));
writeFileSync(OUT + 'provinsi.json', pj);
console.log('provinsi.json', pj.length, 'bytes,', prov.length, 'provinces');

const kab = read('cahyadsn-kabkota-514.geojson');
const byProv = new Map();
for (const f of kab) { const k = f.properties.kode.slice(0, 2); (byProv.get(k) ?? byProv.set(k, []).get(k)).push(f); }
let total = 0;
for (const [k, fs] of byProv) {
  const s = JSON.stringify(build(fs, REGIONAL));
  writeFileSync(`${OUT}kab-${k}.json`, s);
  total += s.length;
}
console.log('kab-*.json', total, 'bytes in', byProv.size, 'files,', kab.length, 'kabupaten/kota');

// All 514 kabupaten/kota in one national viewBox, for the national UMK map.
const ka = JSON.stringify(build(kab, { size: 2000, tol: 0.4, minArea: 0.4 }));
writeFileSync(OUT + 'kab-all.json', ka);
console.log('kab-all.json', ka.length, 'bytes');

// Map URL hash <-> state. Pure, no DOM; the grammar is Appendix C of the plan:
//   ump|umk/<year>[/<prov>]   stat/<id>/<period>[/<region>]   pangan/<commodity>/<YYYY-MM|terbaru>[/<tradisional|modern>]
//   any form without the drill segment + /banding/<A>[/<B>] (compare); /tabel anywhere after the dataset (table view).
// parseHash returns only the fields it recognised; malformed input yields {} (the default view) and never throws.
const REGION = /^\d{2}(\.\d{2})?$/;

export function parseHash(hash) {
  try {
    let segs = String(hash ?? '').replace(/^#/, '').split('/').filter(Boolean);
    const out = {};
    if (segs.includes('tabel')) { out.view = 'table'; segs = segs.filter((s) => s !== 'tabel'); }
    const bi = segs.indexOf('banding');
    if (bi >= 0) {
      const [a, b] = segs.slice(bi + 1);
      if (REGION.test(a ?? '')) out.cmp = { a, b: REGION.test(b ?? '') && b !== a ? b : null };
      segs = segs.slice(0, bi);
    }
    const [ds, x, y, z] = segs;
    if (ds === 'ump' || ds === 'umk') {
      out.dataset = ds;
      if (/^\d{4}$/.test(x ?? '')) out.year = Number(x);
      if (/^\d{2}$/.test(y ?? '') && !out.cmp) out.prov = y;
    } else if (ds === 'stat') {
      out.dataset = 'stat';
      if (/^[a-z0-9_]+$/.test(x ?? '')) out.stat = x;
      if (/^\d{4}(-\d{2})?$/.test(y ?? '')) out.period = y;
      if (/^\d{2}$/.test(z ?? '') && !out.cmp) out.prov = z;
    } else if (ds === 'pangan') {
      out.dataset = 'pangan';
      if (/^[a-z0-9_]+$/.test(x ?? '')) out.commodity = x;
      if (/^(\d{4}-\d{2}|terbaru)$/.test(y ?? '')) out.month = y;
      if (z === 'tradisional' || z === 'modern') out.market = z;
    } else return {};
    return out;
  } catch { return {}; }
}

export function formatHash(s) {
  let path;
  if (s.dataset === 'stat') path = `stat/${s.stat}/${s.period}`;
  else if (s.dataset === 'pangan') path = `pangan/${s.commodity}/${s.month}${s.market === 'modern' ? '/modern' : ''}`;
  else path = `${s.dataset}/${s.year}`;
  if (s.cmp) path += `/banding/${s.cmp.a}${s.cmp.b ? `/${s.cmp.b}` : ''}`;
  else if (s.prov && s.dataset !== 'pangan') path += `/${s.prov}`;
  if (s.view === 'table') path += '/tabel';
  return `#${path}`;
}

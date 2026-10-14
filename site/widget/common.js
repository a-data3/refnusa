// Shared by the widget pages: theme from ?tema=, JSON fetch, and height reports to the embedding page.
export const q = new URLSearchParams(location.search);
export const $ = (s) => document.querySelector(s);
if (q.get('tema') === 'terang' || q.get('tema') === 'gelap') document.documentElement.dataset.tema = q.get('tema');

export async function api(path) {
  const r = await fetch(path, { headers: { accept: 'application/json' } });
  const b = await r.json().catch(() => null);
  if (!r.ok) throw new Error(b?.message || 'Data tidak dapat dimuat saat ini.');
  return b;
}

export const el = (tag, attrs = {}, text) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
};

export const rupiah = (n) => 'Rp ' + new Intl.NumberFormat('id-ID').format(n);

export function credit() {
  const p = el('p', { class: 'credit' });
  p.append('Data: ', el('a', { href: 'https://refnusa.dev', target: '_blank', rel: 'noopener' }, 'Refnusa'));
  return p;
}

// Footer row of every widget: the source line on the left, the backlink on the right.
export function foot(text) {
  const d = el('div', { class: 'foot' });
  d.append(el('span', { class: 'src' }, text), credit());
  return d;
}

// The parent checks the sender, so '*' only means "any embedder may read my height".
let last = 0;
function report() {
  const h = Math.ceil(document.body.getBoundingClientRect().height) + 8;
  if (h !== last && parent !== window) { last = h; parent.postMessage({ refnusa: 'resize', height: h }, '*'); }
}
new ResizeObserver(report).observe(document.body);
addEventListener('load', report);

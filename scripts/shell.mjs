// Shared page shell: head links, header, footer, social meta. Used by build-site (static pages, via markers)
// and build-pages (generated pages), so every page type carries the same brand frame.
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Number and date formatters shared by every page family (id-ID).
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
export const rp = (n) => `Rp${nf.format(n)}`;
export const pct = (a, b) => `${nf.format(Math.round(((a - b) / b) * 1000) / 10)}%`;
export const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const dateId = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

// Section tabs under the title band of a generated page.
export const SECTIONS = [['/ump/', 'UMP'], ['/umk/', 'UMK'], ['/jadwal-sholat/', 'Jadwal sholat'], ['/libur-nasional/', 'Libur nasional'], ['/kode-pos/', 'Kode pos'], ['/inflasi/', 'Inflasi'], ['/peta.html', 'Peta upah'], ['/', 'API']];

export const NAV = [['peta', '/peta.html', 'Peta'], ['grafik', '/grafik.html', 'Grafik'], ['kalkulator', '/kalkulator-gaji.html', 'Kalkulator'], ['data', '/data/', 'Data'], ['widget', '/widget/', 'Widget'], ['api', '/', 'Dokumentasi API']];

// Favicon set, manifest, theme colour, brand fonts (the two most used, preloaded) and the token sheet. Goes before site.css.
export function headLinks() {
  return `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/favicon-16.png" type="image/png" sizes="16x16">
<link rel="apple-touch-icon" href="/apple-touch-icon-180.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#F5FAFE" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#07203D" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<link rel="preload" href="/fonts/red-hat-text-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/red-hat-display-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/tokens.css">`;
}

// og + twitter card for a page; the image is the 1200x630 brand card.
export function social({ title, desc, path, lang = 'id' }) {
  const url = `__ORIGIN__${path}`;
  return `<meta property="og:type" content="website">
<meta property="og:site_name" content="Refnusa">
<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'id_ID'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="__ORIGIN__/brand/og-1200x630.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="__ORIGIN__/brand/og-1200x630.png">`;
}

// Lockup on desktop, mark alone on phones; light and dark artwork swap with the theme in site.css.
export function header(active = '') {
  const img = (cls, file, extra = '') => `<img class="${cls}" src="/brand/${file}.svg" alt="${extra ? '' : 'Refnusa'}"${extra} width="${cls.startsWith('lockup') ? 154 : 32}" height="${cls.startsWith('lockup') ? 40 : 32}">`;
  return `<header class="appbar">
  <div class="appbar-row">
    <a class="brand" href="/" aria-label="Refnusa, beranda">${img('lockup lt', 'refnusa-lockup-h-light')}${img('lockup dk', 'refnusa-lockup-h-dark', ' aria-hidden="true"')}${img('mark lt', 'refnusa-mark-light', ' aria-hidden="true"')}${img('mark dk', 'refnusa-mark-dark', ' aria-hidden="true"')}</a>
    <nav class="topnav" aria-label="Utama">${NAV.map(([id, href, text]) => `<a href="${href}"${id === active ? ' aria-current="page"' : ''}>${text}</a>`).join('')}</nav>
  </div>
<script src="/nav.js" defer></script>
</header>`;
}

export function footer(lang = 'id') {
  const t = lang === 'en'
    ? 'Sources: Indonesian government instruments and the open datasets named beside each figure. Code: MIT licence. Built and run with AI assistance.'
    : 'Sumber: instrumen pemerintah Indonesia dan dataset terbuka yang disebut di setiap angka. Kode: lisensi MIT. Dibangun dan dijalankan dengan bantuan AI.';
  return `<footer class="site-footer">
  <div class="site-footer-row">
    <p>${t}</p>
    <ul class="footer-links"><li><a href="/peta.html">Peta</a></li><li><a href="/grafik.html">Grafik</a></li><li><a href="/kalkulator-gaji.html">Kalkulator</a></li><li><a href="/widget/">Widget</a></li><li><a href="/data/">Katalog data</a></li><li><a href="/sorotan/">Sorotan data</a></li><li><a href="/changelog.xml">Feed perubahan</a></li>${lang === 'en' ? '<li><a href="/openapi.json"><code>/openapi.json</code></a></li><li><a href="/changelog.json"><code>/changelog.json</code></a></li>' : ''}</ul>
  </div>
</footer>`;
}

// Replace the shell markers in a static page: <!--HEAD-->, <!--SOCIAL-->, <!--HEADER:id-->, <!--FOOTER-->.
export function applyShell(html, lang, path) {
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1];
  const desc = /<meta name="description" content="([^"]*)"/.exec(html)?.[1];
  const un = (s) => s.replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"');
  return html
    .replace('<!--HEAD-->', headLinks())
    .replace('<!--SOCIAL-->', title && desc ? social({ title: un(title), desc: un(desc), path, lang }) : '')
    .replace(/<!--HEADER(?::(\w+))?-->/, (_, id) => header(id))
    .replace('<!--FOOTER-->', footer(lang));
}

// A whole generated page: head, brand frame, title band (the h1 and optional .lead paragraph that open body), section
// tabs, main, footer. graph = extra JSON-LD nodes beside the breadcrumb list; head = extra head markup; script goes after pages.js.
export function pageHtml({ path, title, desc, crumbs, body, graph = [], head = '', script = '', lang = 'id' }) {
  const bc = { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `__ORIGIN__${href}` })) };
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': [bc, ...graph] }).replaceAll('<', '\u003c');
  const crumbHtml = crumbs.map(([name, href], i) => (i === crumbs.length - 1 ? `<li aria-current="page">${esc(name)}</li>` : `<li><a href="${href}">${esc(name)}</a></li>`)).join('');
  // The H1 and the one-line summary go into the dark title band; everything after them is the page body.
  const m = /^(<h1>[\s\S]*?<\/h1>)\s*(<p class="lead">[\s\S]*?<\/p>)?/.exec(body);
  const band = m[1] + (m[2] ?? '');
  const rest = body.slice(m[0].length);
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="__ORIGIN__${path}">
${headLinks()}
${social({ title, desc, path, lang })}
<link rel="stylesheet" href="/site.css">
<link rel="stylesheet" href="/pages.css">
${head ? `${head}\n` : ''}<script type="application/ld+json">${ld}</script>
</head>
<body>
<a class="skip" href="#main">Lewati ke isi</a>
${header(/^\/(data|sorotan)\//.test(path) ? 'data' : '')}
<div class="pgband"><div class="pgband-in">
<nav class="crumbs" aria-label="Jejak halaman"><ol>${crumbHtml}</ol></nav>
${band}
<nav class="pgtabs" aria-label="Bagian situs"><ul>${SECTIONS.map(([h, t]) => `<li><a href="${h}"${h === `/${path.split('/')[1]}/` ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul></nav>
</div></div>
<main id="main" class="pg">
${rest}
<p class="pg-api">Data yang sama tersedia lewat <a href="/">API REST dan server MCP</a>.</p>
</main>
${footer(lang)}
<script src="/pages.js" defer></script>
${script}</body>
</html>
`.replaceAll('—', '-');
}

// Dataset JSON-LD helpers. Creator = original publisher; license = the source's licence URL when one exists,
// otherwise our own catalogue page section (#lisensi) that states the source's terms as checked.
export const orgLd = (name, url) => ({ '@type': 'Organization', name, ...(url ? { url } : {}) });
export const REFNUSA_ORG = orgLd('Refnusa', '__ORIGIN__/');
export const BPS_ORG = orgLd('Badan Pusat Statistik', 'https://www.bps.go.id/');
export const originOf = (u) => { try { return `${new URL(u).origin}/`; } catch { return undefined; } };
export const licenceOf = (e) => e.licence_url || `__ORIGIN__/data/${e.slug}/#lisensi`;

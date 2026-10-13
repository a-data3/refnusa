// Shared page shell: head links, header, footer, social meta. Used by build-site (static pages, via markers)
// and build-pages (generated pages), so every page type carries the same brand frame.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const NAV = [['peta', '/peta.html', 'Peta'], ['grafik', '/grafik.html', 'Grafik'], ['kalkulator', '/kalkulator-gaji.html', 'Kalkulator'], ['widget', '/widget/', 'Widget'], ['api', '/', 'Dokumentasi API']];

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
    <ul class="footer-links"><li><a href="/peta.html">Peta</a></li><li><a href="/grafik.html">Grafik</a></li><li><a href="/kalkulator-gaji.html">Kalkulator</a></li><li><a href="/widget/">Widget</a></li>${lang === 'en' ? '<li><a href="/openapi.json"><code>/openapi.json</code></a></li><li><a href="/changelog.json"><code>/changelog.json</code></a></li>' : ''}</ul>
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

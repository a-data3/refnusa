// Loader: <div data-refnusa="sholat" data-kota="3273"></div><script src="https://refnusa.dev/widget/embed.js" async></script>
// Replaces each div with a sized iframe and follows the height the widget reports.
(function () {
  if (window.__refnusaEmbed) return;
  window.__refnusaEmbed = true;
  var script = document.currentScript;
  if (!script || !script.src) return;
  var origin = new URL(script.src).origin;
  var PAGES = { sholat: ['sholat.html', ['kota', 'tema'], 380], ump: ['ump.html', ['provinsi', 'tahun', 'peta', 'tema'], 210] };
  var frames = [];

  function mount(box) {
    var page = PAGES[box.getAttribute('data-refnusa')];
    if (!page || box.getAttribute('data-ready')) return;
    box.setAttribute('data-ready', '1');
    var qs = new URLSearchParams();
    page[1].forEach(function (k) { var v = box.getAttribute('data-' + k); if (v) qs.set(k, v); });
    var f = document.createElement('iframe');
    f.src = origin + '/widget/' + page[0] + '?' + qs;
    f.title = box.getAttribute('data-refnusa') === 'sholat' ? 'Jadwal sholat, data Refnusa' : 'Upah minimum, data Refnusa';
    f.width = '100%';
    f.height = qs.get('peta') ? 420 : page[2];
    f.setAttribute('frameborder', '0');
    f.setAttribute('loading', 'lazy');
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    box.appendChild(f);
    frames.push(f);
  }

  window.addEventListener('message', function (e) {
    if (e.origin !== origin || !e.data || e.data.refnusa !== 'resize') return;
    var h = Number(e.data.height);
    if (!isFinite(h)) return;
    for (var i = 0; i < frames.length; i++) {
      if (frames[i].contentWindow === e.source) frames[i].height = Math.min(Math.max(Math.ceil(h), 60), 1200);
    }
  });

  function run() { document.querySelectorAll('[data-refnusa]').forEach(mount); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();

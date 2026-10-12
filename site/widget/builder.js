import { $, api, el } from './common.js';

const origin = location.origin;
const prov = $('#prov'), kota = $('#kota'), w = $('#w'), tema = $('#tema');
$('#form').addEventListener('submit', (e) => e.preventDefault());

const fill = (sel, items) => sel.replaceChildren(...items.map((i) => el('option', { value: i.code }, i.name)));

async function loadKota() {
  fill(kota, (await api(`/v1/wilayah?parent_code=${prov.value}`)).items);
  update();
}

function update() {
  const sholat = w.value === 'sholat';
  $('#f-prov').hidden = w.value === 'peta';
  $('#f-kota').hidden = !sholat;
  const attrs = [];
  let page;
  if (sholat) { page = 'sholat'; attrs.push(['kota', kota.value.replace('.', '')]); }
  else if (w.value === 'ump') { page = 'ump'; attrs.push(['provinsi', prov.value]); }
  else { page = 'ump'; attrs.push(['peta', '1']); }
  if (tema.value) attrs.push(['tema', tema.value]);
  const div = `<div data-refnusa="${page}"${attrs.map(([k, v]) => ` data-${k}="${v}"`).join('')}></div>`;
  $('#code').value = `${div}\n<script src="${origin}/widget/embed.js" async></script>`;
  $('#copied').textContent = '';
  const qs = new URLSearchParams(attrs.map(([k, v]) => [k, k === 'kota' ? kota.value : v]));
  const f = $('#preview');
  const src = `/widget/${page === 'sholat' ? 'sholat' : 'ump'}.html?${qs}`;
  if (f.getAttribute('src') !== src) f.setAttribute('src', src);
}

$('#copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#code').value); $('#copied').textContent = 'Kode disalin.'; }
  catch { $('#code').select(); $('#copied').textContent = 'Tekan Ctrl+C untuk menyalin kode yang terpilih.'; }
});

addEventListener('message', (e) => {
  if (e.origin === origin && e.source === $('#preview').contentWindow && e.data?.refnusa === 'resize') $('#preview').height = Math.min(Math.max(e.data.height, 60), 1200);
});

w.addEventListener('change', update);
tema.addEventListener('change', update);
kota.addEventListener('change', update);
prov.addEventListener('change', loadKota);

try {
  fill(prov, (await api('/v1/wilayah')).items);
  prov.value = '31';
  await loadKota();
  kota.value = '31.71';
  update();
} catch { $('#copied').textContent = 'Daftar wilayah tidak dapat dimuat saat ini.'; }

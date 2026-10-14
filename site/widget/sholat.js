import { $, q, api, el, credit, foot } from './common.js';

// Terbit is shown but is not a prayer, so it is never "next".
const ROWS = [['fajr', 'Subuh', true], ['sunrise', 'Terbit', false], ['dzuhur', 'Dzuhur', true], ['ashr', 'Ashar', true], ['maghrib', 'Maghrib', true], ['isha', 'Isya', true]];
const root = $('#root');
const m = /^(\d{2})\.?(\d{2})$/.exec(q.get('kota') || '');
let today, tomorrow, offset = 7;

// "Now" in the city's own zone, read back through the UTC fields.
function cityNow() {
  const d = new Date(Date.now() + offset * 3600e3);
  return { date: d.toISOString().slice(0, 10), secs: d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds() };
}
const toSecs = (t) => Number(t.slice(0, 2)) * 3600 + Number(t.slice(3)) * 60;
const plusDay = (iso) => new Date(Date.parse(iso) + 864e5).toISOString().slice(0, 10);
const get = (date) => api(`/v1/prayer-times?city_code=${m[1]}.${m[2]}&date=${date}`);
// Footer: the method note plus a link to the Kemenag page that sets the Subuh angle (new tab, no opener).
const srcFoot = () => { const f = foot('Hasil hisab, bukan jadwal resmi Kemenag. Dasar metode:'); f.querySelector('.src').append(' ', el('a', { href: 'https://kemenag.go.id/nasional/kriteria-waktu-subuh-20-derajat-benar-secara-fikih-dan-sains-qq3pfh', target: '_blank', rel: 'noopener' }, 'Kemenag')); return f; };
const p2 = (x) => String(x).padStart(2, '0');

async function load() {
  let r = await get(cityNow().date);
  if (r.utc_offset !== offset) { offset = r.utc_offset; const again = cityNow().date; if (again !== r.date) r = await get(again); }
  today = r; tomorrow = null;
}

function build() {
  const card = el('div', { id: 'frame', 'data-date': today.date });
  const day = new Date(today.date + 'T00:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const nx = el('p', { class: 'next' });
  const lead = el('span'); lead.append(el('span', { class: 'label' }, 'Berikutnya'), el('b'));
  nx.append(lead, el('span', { class: 't' }));
  const ul = el('ul', { class: 'times' });
  for (const [k, name, pray] of ROWS) {
    const li = el('li', { 'data-k': k, class: pray ? '' : 'minor' });
    li.append(el('span', {}, name), el('span', {}, today[k]));
    ul.append(li);
  }
  card.append(el('p', { class: 'label' }, 'Jadwal sholat'), el('h1', {}, today.city_name), el('p', { class: 'sub' }, `${day}, ${today.timezone}`), nx, ul, srcFoot());
  root.replaceChildren(card);
}

async function tick() {
  const n = cityNow();
  if (n.date !== today.date) await load();
  let next = ROWS.find(([k, , pray]) => pray && toSecs(today[k]) > n.secs);
  let wait, label;
  if (next) { wait = toSecs(today[next[0]]) - n.secs; label = next[1]; }
  else {
    if (!tomorrow) tomorrow = await get(plusDay(today.date));
    next = ROWS[0]; wait = 86400 - n.secs + toSecs(tomorrow.fajr); label = 'Subuh besok';
  }
  if (!$('#frame') || $('#frame').dataset.date !== today.date) build();
  const f = $('#frame');
  f.querySelector('.next b').textContent = label;
  f.querySelector('.t').textContent = `${p2(Math.floor(wait / 3600))}:${p2(Math.floor(wait % 3600 / 60))}:${p2(wait % 60)}`;
  for (const li of f.querySelectorAll('li')) li.classList.toggle('on', li.dataset.k === next[0]);
}

function fail(e) { root.replaceChildren(el('p', { class: 'err' }, e.message), credit()); }

if (!m) fail(new Error('Parameter kota belum benar. Contoh: ?kota=3273'));
else load().then(tick).then(() => setInterval(() => tick().catch(() => {}), 1000)).catch(fail);

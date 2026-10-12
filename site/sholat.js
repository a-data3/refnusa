// Shows today's prayer times above the monthly table and highlights today's row. The page is complete
// without this script. When the build month has passed, the table is recomputed in the browser for the
// current month with the same module the API uses (/prayer.js is server/prayer.mjs, copied at build).
const { prayerTimes } = await import('/prayer.js').catch(() => ({}));

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const table = document.querySelector('table.sholat');
if (table) {
  const utc = Number(table.dataset.utc) || 7;
  const today = new Date(Date.now() + utc * 3600e3).toISOString().slice(0, 10);
  let row = table.querySelector(`tr[data-date="${today}"]`);
  if (!row && prayerTimes) {
    try {
      const method = JSON.parse(table.dataset.method);
      const [y, m] = today.split('-').map(Number);
      const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const tr = [];
      for (let d = 1; d <= dim; d++) {
        const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const t = prayerTimes(iso, Number(table.dataset.lat), Number(table.dataset.lng), utc, Number(table.dataset.el), method);
        const row2 = document.createElement('tr');
        row2.dataset.date = iso;
        for (const text of [`${DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]}, ${d}`, t.fajr, t.sunrise, t.dzuhur, t.ashr, t.maghrib, t.isha]) {
          const td = document.createElement('td');
          td.textContent = text;
          row2.append(td);
        }
        tr.push(row2);
      }
      table.tBodies[0].replaceChildren(...tr);
      for (const s of document.querySelectorAll('.bln')) s.textContent = `${MONTHS[m - 1]} ${y}`;
      row = table.querySelector(`tr[data-date="${today}"]`);
    } catch { /* leave the build-month table as it is */ }
  }
  const card = document.getElementById('hari-ini');
  if (row && card) {
    row.classList.add('today');
    row.setAttribute('aria-current', 'date');
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent);
    const cells = [...row.children].map((td) => td.textContent);
    card.textContent = `Hari ini, ${cells[0]}: ${heads.slice(1).map((h, i) => `${h} ${cells[i + 1]}`).join(', ')}.`;
    card.hidden = false;
  }
}

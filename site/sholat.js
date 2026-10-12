// Highlights today's row in the monthly prayer table and shows today's times above it.
// The page is complete without this script; it only marks the current day in the city's own zone.
const table = document.querySelector('table.sholat');
if (table) {
  const utc = Number(table.dataset.utc) || 7;
  const today = new Date(Date.now() + utc * 3600e3).toISOString().slice(0, 10);
  const row = table.querySelector(`tr[data-date="${today}"]`);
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

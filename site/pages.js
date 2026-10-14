// Progressive enhancement for the data pages: copy buttons on the API panel and the search box on long lists.
// Every page reads fine without it.
for (const btn of document.querySelectorAll('.code-panel .copy-btn')) {
  if (!navigator.clipboard) continue;
  btn.hidden = false;
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(btn.closest('.code-panel').querySelector('pre').textContent); btn.textContent = 'Tersalin'; } catch { btn.textContent = 'Gagal'; }
    setTimeout(() => { btn.textContent = 'Salin'; }, 1800);
  });
}

// <input data-filter="CSS selector of the items">: hides items that do not contain the text, then any .fgroup left empty.
for (const input of document.querySelectorAll('input[data-filter]')) {
  const items = [...document.querySelectorAll(input.dataset.filter)];
  const groups = [...new Set(items.map((i) => i.closest('.fgroup')).filter(Boolean))];
  const text = new Map(items.map((i) => [i, i.textContent.toLowerCase()]));
  input.hidden = false;
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    for (const i of items) i.hidden = q !== '' && !text.get(i).includes(q);
    for (const g of groups) g.hidden = q !== '' && !items.some((i) => !i.hidden && g.contains(i));
  });
}

// Catalogue pages: "dicek N hari lalu" and the status tag are recomputed from the check date, so an old build never claims fresh.
// [data-checked] alone gets the age text; with data-max-age it is the status tag ("Segar" or "Perlu dicek").
{
  const now = Date.now();
  for (const el of document.querySelectorAll('[data-checked]')) {
    const age = Math.floor((now - Date.parse(`${el.dataset.checked}T00:00:00+07:00`)) / 864e5);
    if (el.dataset.maxAge === undefined) { el.textContent = age <= 0 ? 'dicek hari ini' : `dicek ${age} hari lalu`; continue; }
    const next = el.dataset.next;
    const bad = age > Number(el.dataset.maxAge) || (next && now > Date.parse(`${next}T23:59:59+07:00`));
    el.textContent = bad ? 'Perlu dicek' : 'Segar';
    el.classList.toggle('warn', Boolean(bad));
  }
}

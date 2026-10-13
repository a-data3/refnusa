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

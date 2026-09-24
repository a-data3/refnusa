// Progressive enhancement only: the page is complete and readable without this file. Three jobs:
// turn each .tabs block into an ARIA tablist, add a Copy button to every code panel header, and
// mark the navigation row of the section in view.
'use strict';

const CLIPBOARD_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>';

function selectTab(tablist, panels, index) {
  const buttons = Array.from(tablist.querySelectorAll('[role="tab"]'));
  buttons.forEach((b, i) => { b.setAttribute('aria-selected', String(i === index)); b.tabIndex = i === index ? 0 : -1; });
  panels.forEach((p, i) => { p.hidden = i !== index; });
}

function enhanceTabs() {
  document.querySelectorAll('[data-tabs]').forEach((group, gi) => {
    const panels = Array.from(group.children).filter((el) => el.classList.contains('tab-panel'));
    if (panels.length < 2) return;
    const tablist = document.createElement('div');
    tablist.setAttribute('role', 'tablist');
    tablist.className = 'tablist';
    panels.forEach((panel, i) => {
      const tabId = `tabs-${gi}-tab-${i}`;
      const panelId = `tabs-${gi}-panel-${i}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.id = tabId;
      btn.textContent = panel.dataset.tabLabel || `Tab ${i + 1}`;
      btn.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      btn.setAttribute('aria-controls', panelId);
      btn.tabIndex = i === 0 ? 0 : -1;
      btn.addEventListener('click', () => selectTab(tablist, panels, i));
      panel.setAttribute('role', 'tabpanel');
      panel.id = panelId;
      panel.setAttribute('aria-labelledby', tabId);
      panel.hidden = i !== 0;
      tablist.appendChild(btn);
    });
    tablist.addEventListener('keydown', (e) => {
      const buttons = Array.from(tablist.querySelectorAll('[role="tab"]'));
      const current = buttons.indexOf(document.activeElement);
      let next = null;
      if (e.key === 'ArrowRight') next = (current + 1) % buttons.length;
      else if (e.key === 'ArrowLeft') next = (current - 1 + buttons.length) % buttons.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = buttons.length - 1;
      if (next === null) return;
      e.preventDefault();
      buttons[next].focus();
      selectTab(tablist, panels, next);
    });
    group.insertBefore(tablist, group.firstChild);
  });
}

let snackbarTimer;
function showCopied() {
  const bar = document.querySelector('.snackbar');
  if (!bar) return;
  bar.textContent = 'Copied';
  bar.classList.add('show');
  clearTimeout(snackbarTimer);
  snackbarTimer = setTimeout(() => bar.classList.remove('show'), 2000);
}

function enhanceCopyButtons() {
  document.querySelectorAll('.code-panel').forEach((panel) => {
    const header = panel.querySelector('.code-panel-header');
    const pre = panel.querySelector('pre');
    if (!header || !pre) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.innerHTML = `${CLIPBOARD_ICON}<span>Copy</span>`;
    btn.addEventListener('click', () => navigator.clipboard.writeText(pre.textContent).then(showCopied).catch(() => {}));
    header.appendChild(btn);
  });
}

// Clicking a link inside the mobile menu navigates but a native <details> does not close itself,
// so the open panel is left overlapping the section it just jumped to.
function enhanceMobileNavClose() {
  const disclosure = document.querySelector('.nav-disclosure');
  if (!disclosure) return;
  disclosure.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { disclosure.open = false; }));
}

function enhanceNavHighlight() {
  const sections = Array.from(document.querySelectorAll('main section[id]'));
  if (!sections.length || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver((entries) => {
    const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
    if (!visible.length) return;
    const id = visible[0].target.id;
    document.querySelectorAll('[data-nav-target]').forEach((a) => a.removeAttribute('aria-current'));
    document.querySelectorAll(`[data-nav-target="${id}"]`).forEach((a) => a.setAttribute('aria-current', 'true'));
  }, { rootMargin: '-56px 0px -70% 0px', threshold: [0, 0.25, 0.5, 1] });
  sections.forEach((s) => observer.observe(s));
}

document.addEventListener('DOMContentLoaded', () => {
  enhanceTabs();
  enhanceCopyButtons();
  enhanceMobileNavClose();
  enhanceNavHighlight();
});

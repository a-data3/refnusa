# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Refnusa
**Generated:** 2026-09-23 16:48:27
**Category:** API Developer Portal

---

## Decision (2026-09-24 rework): the rules the site follows

This block overrides everything below it. The 2026-09-23 "gazette" decision is withdrawn: the operator
judged that page as looking AI-built (editorial serif headline, mono kicker, numbered sections, a
decorative accent rule, a single long column). The rework follows three references the operator
named: UI/UX Pro Max (this repo's skill: Minimalism and Swiss style for documentation, IBM Plex Sans
with a monospace for code, keyboard and contrast rules, card layout for tables on phones), Material
Design 3 components (https://m3.material.io/components: top app bar, navigation drawer, secondary
tabs, lists, outlined containers, linear progress, snackbar, state layers), and 21st.dev (crafted
developer components such as Vercel's code block and package-installer tabs: a file-name header, a
copy action, calm dark code panels).

**Point of view: a reference manual, not a landing page.** The page is the product's documentation.
It opens with what the product does and a real request with its real response, then a navigable
reference of datasets, endpoints and MCP tools, every example generated from the live database at
build time. Nothing decorative: no hero art, no gradients, no glow, no numbered sections, no kicker,
no marketing lines.

**Layout.**
- Top app bar, sticky, 56 px, `--surface` with a 1 px `--outline-variant` bottom line: the wordmark
  "Refnusa" (IBM Plex Sans 600, 18 px) and a muted "API reference" label on the left; the base URL in
  mono 13 px on the right from 1024 px. Below 1024 px a native `<details>` "Menu" disclosure opens the
  navigation list (works without JavaScript).
- From 1024 px: a navigation drawer, 248 px, sticky under the app bar, scrolling on its own, on
  `--surface-container-low`; then the main column, max 1040 px (1280 px from a 1280 px viewport, so both endpoint columns have room), 40 px side padding.
- Endpoint entries from 1280 px: two columns, the description, parameters and errors on the left, the
  request tabs and the response panel on the right (the Stripe reference pattern). Below 1280 px they
  stack.
- Phones: 16 px side gutters, tables become labelled stacked rows, nothing scrolls sideways except
  inside a code panel.

**Type.** IBM Plex Sans 400, 500 and 600 for all text; IBM Plex Mono 400 for code, paths, parameter
names and the base URL. No serif, no display face. Scale: h1 32/40 (28/36 on phones), 600, -0.01em;
h2 24/32 600; h3 18/26 600; body 16/26; small and labels 14/20 500; code 13.5/22. Sentence case
everywhere, no uppercase labels.

**Colour roles** (Material 3 naming; one accent, the Refnusa red; light and dark):

| Role | Light | Dark | Use |
|---|---|---|---|
| `--surface` | `#FFFFFF` | `#121316` | page |
| `--surface-container-low` | `#F7F7F8` | `#17191D` | navigation drawer, table headers |
| `--surface-container` | `#F1F2F4` | `#1D2025` | inline code |
| `--outline-variant` | `#E4E6EA` | `#2B2F36` | every hairline |
| `--outline` | `#C9CDD3` | `#3A3F47` | stronger rules, the coverage track |
| `--on-surface` | `#16181C` | `#E7E9EC` | text |
| `--on-surface-variant` | `#545A63` | `#A9B0BA` | secondary text |
| `--primary` | `#A31621` | `#F2B8B5` | links, the active tab indicator, focus ring, method label |
| `--primary-container` | `#FBEAEA` | `#3B1418` | the active navigation item |
| `--on-primary-container` | `#7F1019` | `#FFDAD6` | text on the active navigation item |
| `--code-surface` | `#16181C` | `#0C0D0F` | code panels in both themes |
| `--on-code` | `#E7E9EC` | `#E7E9EC` | code text |
| `--code-muted` | `#9AA1AB` | `#9AA1AB` | punctuation, comments, the panel header |
| `--code-key` | `#F2B8B5` | `#F2B8B5` | JSON keys |

Every text pair meets 4.5:1; the render test measures the main ones in both themes.

**Components.**
- Code panel (after Vercel's code block on 21st.dev): a header row with the language or file label in
  mono 12 px `--code-muted` and a "Copy" text button with a 16 px Lucide clipboard icon; the body a
  `pre` on `--code-surface`, 16 px padding, horizontal scroll inside; 1 px `--outline-variant`
  border, radius 6 px. JSON gets two-tone highlighting (keys in `--code-key`, the rest `--on-code`,
  punctuation `--code-muted`), produced at build time with no library.
- Tabs (Material 3 secondary tabs): a tab list over each set of examples (cURL, JavaScript, Python;
  Claude Code, Claude.ai, JSON config), labels 14 px 500, a 2 px `--primary` active indicator under
  the active label, a 1 px `--outline-variant` line under the list, hover and focus state layers.
  Arrow keys move between tabs. Without JavaScript every panel shows, stacked, each under its label.
- Navigation drawer (Material 3): 36 px rows, radius 4 px (never a pill), hover state layer, the
  active section on `--primary-container` with `--on-primary-container` text, set by a small
  scroll observer. Groups: Overview, Datasets, REST reference (one row per endpoint, the method in
  mono), MCP, Sources and changelog, Limits and errors.
- Coverage (Material 3 linear progress, determinate): a 4 px track in `--outline-variant` with an
  `--on-surface-variant` fill, beside a text label such as "19 of 38 provinces"; status as plain text
  ("Loaded", "Partial", "Not loaded yet"), never colour alone.
- Lists (Material 3 two-line list items) for the MCP tools: the tool name in mono, its arguments, one
  line of description; 1 px dividers.
- Snackbar (Material 3): "Copied" on `--on-surface` with `--surface` text, bottom left, 2 seconds,
  `role="status"`.
- State layers (Material 3): hover 6 percent, pressed 10 percent of `--on-surface`; a visible 2 px
  `--primary` focus outline with 2 px offset on every interactive element.

**Rules kept from the portfolio.** One accent; 1 px hairlines; never a one-side accent bar (the active
navigation item is a filled row, the tab indicator sits under the label inside the tab); radius 4 px
on controls and 6 px on panels, nothing rounder; no shadows or gradients; no pill badges; no emoji;
Lucide inline SVG icons only where they label an action (copy, external link); no em dashes as clause
glue in copy; motion only 150 ms colour and background transitions, removed under
`prefers-reduced-motion`.

**JavaScript.** One self-hosted file, `site/app.js`, as progressive enhancement: tabs, copy with
snackbar, the navigation scroll observer. The page reads completely without it. The nginx
Content-Security-Policy gains `script-src 'self'`.

---

## Global Rules

### Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#0F172A` | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary | `#1E293B` | `--color-secondary` |
| On Secondary | `#FFFFFF` | `--color-on-secondary` |
| Accent/CTA | `#22C55E` | `--color-accent` |
| On Accent/CTA | `#0F172A` | `--color-on-accent` |
| Background | `#020617` | `--color-background` |
| Foreground | `#F8FAFC` | `--color-foreground` |
| Card | `#0E1223` | `--color-card` |
| Card Foreground | `#F8FAFC` | `--color-card-foreground` |
| Muted | `#1A1E2F` | `--color-muted` |
| Muted Foreground | `#94A3B8` | `--color-muted-foreground` |
| Border | `#334155` | `--color-border` |
| Destructive | `#EF4444` | `--color-destructive` |
| On Destructive | `#000000` | `--color-on-destructive` |
| Ring | `#FFFFFF` | `--color-ring` |

**Color Notes:** Code dark + endpoint green + syntax colors

### Typography

- **Heading Font:** JetBrains Mono
- **Body Font:** IBM Plex Sans
- **Mood:** code, developer, technical, precise, functional, hacker
- **Google Fonts:** [JetBrains Mono + IBM Plex Sans](https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap)

**CSS Import:**
```css
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap');
```

### Spacing Variables

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: #22C55E;
  color: white;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}

.btn-primary:hover {
  opacity: 0.9;
  transform: translateY(-1px);
}

/* Secondary Button */
.btn-secondary {
  background: transparent;
  color: #0F172A;
  border: 2px solid #0F172A;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}
```

### Cards

```css
.card {
  background: #020617;
  border-radius: 12px;
  padding: 24px;
  box-shadow: var(--shadow-md);
  transition: all 200ms ease;
  cursor: pointer;
}

.card:hover {
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}
```

### Inputs

```css
.input {
  padding: 12px 16px;
  border: 1px solid #E2E8F0;
  border-radius: 8px;
  font-size: 16px;
  transition: border-color 200ms ease;
}

.input:focus {
  border-color: #0F172A;
  outline: none;
  box-shadow: 0 0 0 3px #0F172A20;
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.modal {
  background: white;
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Minimalism & Swiss Style

**Keywords:** Clean, simple, spacious, functional, white space, high contrast, geometric, sans-serif, grid-based, essential

**Best For:** Enterprise apps, dashboards, documentation sites, SaaS platforms, professional tools

**Key Effects:** Subtle hover (200-250ms), smooth transitions, sharp shadows if any, clear type hierarchy, fast loading

### Page Pattern

**Pattern Name:** FAQ/Documentation Landing

- **Conversion Strategy:** Reduce support tickets. Track search analytics. Show related articles. Contact escalation path.
- **CTA Placement:** Search bar prominent + Contact CTA for unresolved questions
- **Section Order:** Hero with search bar > Popular categories > FAQ accordion > Contact/support CTA

---

## Anti-Patterns (Do NOT Use)

- ❌ Buried endpoints
- ❌ Broken version switching
- ❌ missing rate-limit state

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile

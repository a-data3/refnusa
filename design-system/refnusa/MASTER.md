# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Refnusa
**Generated:** 2026-09-23 16:48:27
**Category:** API Developer Portal

---

## Decision (planner, 2026-09-23): the rules the site follows

This block overrides the generated sections below. Queries run: `--design-system` (result: Minimalism
and Swiss Style, FAQ/Documentation Landing, JetBrains Mono + IBM Plex Sans, a dark code palette),
`--domain typography` ("News Editorial": Newsreader; "Developer Mono": IBM Plex Sans),
`--domain color` ("Knowledge Base/Documentation": neutral grey, one accent, light), `--domain ux`
(table overflow, line height 1.5 to 1.75, body contrast, visible focus, keyboard order),
`--domain style` (Minimalism and Swiss Style; Editorial Grid). The generated dark palette, shadows,
8 to 12 px radii, hover lifts and cursor-pointer cards are rejected: the portfolio rules want a light,
hairline, one-accent page, and the subject (decrees, gazettes, reference tables) wants paper, ink and
ruled tables.

**Point of view.** A government gazette page turned into developer documentation: paper background,
ink text, hairline rules, numbered sections, ruled tables, monospace codes, one red accent taken from
the seal stamped on an Indonesian decree. Restrained, not plain.

**Type.** Display: `Newsreader Variable` (opsz and wght axes, weight 500) for the wordmark, the H1 and
section headings. Body and UI: `IBM Plex Sans` 400/500/600. Codes, tables of codes, kickers and status
labels: `IBM Plex Mono` 400. All three self-hosted from `site/fonts/` (fontsource packages, OFL),
`font-display: swap`, no Google Fonts request. Body 16 px, line height 1.6, measure 68ch. H1
`clamp(2.125rem, 1.5rem + 2.6vw, 3.5rem)`, line height 1.05, letter spacing -0.01em. H2 1.75rem with a
two-digit section number in mono and accent before it ("01 Datasets"). Labels sentence case, never
uppercase.

**Colour tokens** (light only, no dark mode tonight):

| Token | Hex | Use |
|---|---|---|
| `--paper` | `#FAF9F6` | page background |
| `--surface` | `#FFFFFF` | table and code surfaces |
| `--ink` | `#1C1917` | text, 15.9:1 on paper |
| `--ink-muted` | `#57534E` | secondary text, 6.6:1 on paper |
| `--rule` | `#E7E5E4` | hairline borders, 1 px everywhere |
| `--rule-strong` | `#D6D3D1` | table header rule |
| `--accent` | `#A31621` | the one accent: hero rule, section numbers, link underline, focus ring; 7.4:1 on paper |
| `--accent-ink` | `#7F1019` | link hover |
| `--code-bg` | `#F4F3EF` | code block background |

**Rules.** One accent. Hairline 1 px borders, never a one-side accent bar. Radius 2 px. No shadows,
no gradients, no hover lifts. No emoji, no icon fonts; if an icon is ever needed it is inline SVG from
Lucide. No pill badges: dataset status is plain mono text ("Loaded", "Partial", "Not loaded yet").
Links are ink with a 1 px accent underline (`text-decoration-color`), accent on hover, 150 ms colour
transition only, `prefers-reduced-motion` removes it. Focus: `outline: 2px solid var(--accent);
outline-offset: 2px` on every interactive element. Tables wrap in `overflow-x: auto` so 375 px never
scrolls sideways. Code blocks: mono 0.875rem, `--code-bg`, 1 px rule, `overflow-x: auto`.

**The one bold moment.** The hero: a 2 px accent rule, a mono kicker, then the H1 statement set large
in Newsreader with two code blocks (REST and MCP) under it. Everything after the hero is quiet.

**Spacing.** The `--space-*` table below (4 to 64 px), standard density. Page width 1120 px centred,
20 px side gutter at 375.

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

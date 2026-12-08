---
name: David Zhou · Running
description: A personal running ledger built like a premium fintech dashboard.
colors:
  ground: "#f6f8fb"
  surface: "#ffffff"
  surface-2: "#f0f3f8"
  hairline: "#e4e9f0"
  slate-ink: "#0e1726"
  slate-muted: "#5a6478"
  indigo: "#5046e4"
  on-indigo: "#ffffff"
  gain-green: "#0b7a55"
  zone-easy: "#0d9488"
  zone-steady: "#b26a00"
  zone-race: "#e11d48"
  dark-ground: "#0b1120"
  dark-surface: "#121a2b"
  dark-surface-2: "#1a2337"
  dark-hairline: "#243049"
  dark-ink: "#e7ecf4"
  dark-muted: "#9aa6ba"
  dark-indigo-text: "#a5a9ff"
  dark-indigo-chart: "#8f96ff"
  dark-gain-green: "#4fd1a1"
  dark-zone-easy: "#2dd4bf"
  dark-zone-steady: "#f0b44c"
  dark-zone-race: "#f43f5e"
typography:
  display:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.04em"
    fontFeature: "'tnum', 'cv11'"
  headline:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.025em"
    fontFeature: "'cv11'"
  figure:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: "-0.03em"
    fontFeature: "'tnum', 'cv11'"
  title:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
    fontFeature: "'cv11'"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "'cv11'"
  nav:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
    fontFeature: "'cv11'"
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "'cv11'"
rounded:
  segment: "6px"
  sm: "8px"
  md: "12px"
  pill: "999px"
spacing:
  hairline: "1px"
  gap: "12px"
  pad: "16px"
  card: "20px"
  card-wide: "24px"
  section: "16px"
  section-wide: "20px"
components:
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.slate-ink}"
    rounded: "{rounded.md}"
    padding: "{spacing.card}"
  summary-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.slate-ink}"
    rounded: "{rounded.md}"
    padding: "20px 20px 0"
  delta-pill-up:
    textColor: "{colors.gain-green}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  delta-pill-down:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.slate-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.slate-muted}"
    rounded: "{rounded.pill}"
    padding: "1px 8px"
  badge-record:
    backgroundColor: "{colors.indigo}"
    textColor: "{colors.on-indigo}"
    rounded: "{rounded.pill}"
    padding: "1px 8px"
  segmented-toggle:
    backgroundColor: "{colors.surface-2}"
    rounded: "{rounded.sm}"
    padding: "3px"
  segmented-toggle-option:
    textColor: "{colors.slate-muted}"
    typography: "{typography.nav}"
    rounded: "{rounded.segment}"
    padding: "6px 14px"
  segmented-toggle-option-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.slate-ink}"
    rounded: "{rounded.segment}"
    padding: "6px 14px"
  nav-tab:
    textColor: "{colors.slate-muted}"
    typography: "{typography.nav}"
    rounded: "{rounded.sm}"
    padding: "7px 12px"
  nav-tab-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.slate-ink}"
    rounded: "{rounded.sm}"
    padding: "7px 12px"
  nav-tab-phone-active:
    textColor: "{colors.indigo}"
    height: "64px"
---

# Design System: David Zhou · Running

## Overview

**Creative North Star: "The Running Ledger"**

The site is a personal running record built to the craft level of a Stripe or Mercury dashboard. It is calm and precise: one balance-style figure (this year's distance) over its year-to-date curve against last year, then plain tables and divided figure rows. Numbers carry the page. Decoration is limited to hairlines, a soft two-layer card shadow and one indigo accent.

Density is moderate. White cards sit on a cool off-white ground with generous internal padding (20 px phone, 24 px from 720 px), and figure rows are split by 1 px hairlines that run flush to the card edges, the way a statement divides its columns. Light and dark both follow the OS. Dark keeps the same structure on a deep slate ground with raised slate cards, and the indigo is lifted for text.

The user rejected themed worlds outright (Night Track, Race Bib): no costume, no bibs or tracks, and no company's branding. The chosen reference is the craft level of Stripe and Mercury, not their look.

**Key Characteristics:**
- One cool neutral ground, white hairline cards, slate-navy ink.
- One indigo accent for links, the active tab, distance charts and records.
- Inter, self-hosted, with tabular figures on numeric elements only.
- Large numbers in weight 500 with tight negative tracking.
- Flush hairline grids inside cards instead of tile walls.
- Charts are build-time SVG in `currentColor`, coloured by the token of their meaning.

## Colors

A cool slate neutral scale with a single indigo voice, one green for gains, and three pace colours that mean pace and nothing else. The frontmatter holds the light values plus the dark overrides (`dark-*`) that replace them under `prefers-color-scheme: dark`.

### Primary
- **Ledger Indigo** (`indigo`): links inside cards and notes, the active phone tab, every distance chart (heatmap, weekly, monthly, the YTD curve, route lines), record times and record badges, the focus ring, the text caret. In dark it splits: text and focus use **Lifted Indigo** (`dark-indigo-text`), distance charts use **Chart Indigo** (`dark-indigo-chart`), and filled record badges and the logo mark keep the light indigo with white text in both schemes.

### Secondary
- **Gain Green** (`gain-green`, dark `dark-gain-green`): only the "up" delta pill against last year, on a 12 % tint of itself. A drop is never red; it falls back to ink on `surface-2`.

### Tertiary
- **Easy Teal** (`zone-easy`), **Steady Amber** (`zone-steady`), **Race Rose** (`zone-race`), each with a dark counterpart: pace zones only (zone bars, pace-chart bands, zone keys). The steady key is dashed so the three stay distinguishable without colour.

### Neutral
- **Cool Paper** (`ground`): the page ground and, mixed at 82 %, the sticky header.
- **Card White** (`surface`): cards, the summary panel, the active segment, the tooltip.
- **Inset Slate** (`surface-2`): inset wells: toggle tracks, bar tracks, route and place backgrounds, neutral badges.
- **Hairline** (`hairline`): every border, table rule, grid line and divider.
- **Slate Navy** (`slate-ink`): body text and figures.
- **Slate Grey** (`slate-muted`): labels, units, secondary lines, chart text, inactive tabs.

### Named Rules
**The One Indigo Rule.** Indigo is the only accent. It marks what is clickable, current, a distance or a record. Never introduce a second brand hue.

**The Pace Colours Mean Pace Rule.** Teal, amber and rose appear only where a pace zone is being shown. They are never decoration, status or category colour.

**The AA Both Ways Rule.** Every text, accent, brand-fill and zone token reaches WCAG AA against its ground in both light and dark; `tests/tokens.test.ts` enforces it. A new colour token joins that test or does not ship.

**Legacy aliases.** `--bib`, `--bib-ink`, `--bib-muted`, `--ink`, `--on-ink` and `--on-ink-muted` exist only because the contrast tests still name them. They alias the surface and text tokens; no new CSS uses them.

## Typography

**Display Font:** Inter (self-hosted variable `inter-latin-opsz-wght.woff2`, OFL), falling back to the system sans stack
**Body Font:** Inter
**Label/Mono Font:** Inter; no second family

**Character:** One family in a narrow weight band (400 to 600). Headings get weight 600 and slight negative tracking; big numbers get weight 500 and tighter tracking, so a figure reads as quiet and exact, not loud. Character variant `cv11` (single-storey a) is on site-wide.

### Hierarchy
- **Display** (500, 2.75rem phone / 3.5rem from 720 px, line-height 1.1, -0.04em): the one lead figure per page: Home's year distance and the lead figure of each summary panel. Its unit sits at 1.125rem, weight 500, muted.
- **Headline** (600, 1.75rem phone / 2.25rem from 720 px, line-height 1.15, -0.025em): page titles and run titles, followed by one plain sentence in muted body text (max 62ch).
- **Figure** (500, 1.5rem, line-height 1.3, -0.03em): secondary figures in divided rows and the personal-bests grid (1.75rem from 720 px there). Stats rows use 1.375rem / -0.02em; table times and race results use 1.125rem / -0.02em.
- **Title** (600, 1rem, line-height 1.35, -0.01em): card and section headings, with an optional muted label or an indigo "all" link at the right.
- **Body** (400, 0.9375rem, line-height 1.5): prose, table cells; notes cap at 70ch.
- **Label** (400, 0.8125rem, muted): figure labels, units, table headers (weight 500), sub-lines. Sentence case, no tracking, never uppercase.

### Named Rules
**The Tabular Where It Counts Rule.** Tabular figures apply only to numeric elements: tables, figures, charts, tiles, deltas, stats, the bests grid, races, zone rows, countdowns and live clock spans. Prose keeps Inter's proportional figures.

**The Self-Hosted Only Rule.** Inter is served from the site itself and preloaded. No font CDN, no second family.

## Layout

A single centred column (max 1080 px, side padding 16 px or the safe-area inset) of stacked cards with a 16 px gap (20 px from 720 px); `main` pads 24 px on top (40 px from 720 px). Cards that pair sit in a two-column grid from 720 px; a card alone in that row spans the full width. Home's weekly chart and recent-runs ledger run full width.

Inside cards the rhythm is figure rows divided by hairlines that run to the card edges (negative margins equal to the card padding). Home's overview is label, display figure, delta pill, the full-bleed curve with a month rail, then a divided row of runs / best streak / next race (two columns plus a full-width row on phones; 1fr 1fr 2fr from 720 px). The summary panel repeats that grammar on every other page. Personal bests are a flush hairline grid (2 columns on phones, 3 from 720 px) using subgrid so times align across a row.

Breakpoints: 720 px (tab bar becomes top bar, padding steps up, two-column grids), 960 px (three progression charts per row, run-page charts share one row, wide charts stop fading at the edge). Everything works at 360 px: wide charts scroll inside their card, opening at the newest end, with a 28 px edge fade.

**The One Nav Rule.** One navigation, at most five tabs: a fixed bottom tab bar with stroke icons and labels on phones (64 px plus the safe area, blurred translucent surface), a sticky blurred top bar with text tabs from 720 px.

## Elevation & Depth

A hybrid: a hairline plus a soft two-layer shadow on cards, and tonal wells (`surface-2`) for anything inset. Depth is ambient, never structural; there is no hover lift.

### Shadow Vocabulary
- **Card** (`box-shadow: 0 1px 1px rgb(14 23 38 / 0.04), 0 2px 8px -2px rgb(14 23 38 / 0.07)`; dark `0 1px 1px rgb(0 0 0 / 0.3), 0 2px 8px -2px rgb(0 0 0 / 0.35)`): every card and summary panel, and, with a 1 px hairline ring, the active top-bar tab and the active toggle segment.
- **Floating** (`box-shadow: 0 1px 2px rgb(14 23 38 / 0.05), 0 16px 40px -16px rgb(14 23 38 / 0.2)`; dark `0 1px 2px rgb(0 0 0 / 0.4), 0 16px 40px -16px rgb(0 0 0 / 0.6)`): the chart tooltip only.

### Named Rules
**The Hairline First Rule.** Separation comes from a 1 px hairline before anything else. Shadows stay soft and diffuse; never a hard offset shadow, never a coloured glow.

## Shapes

Gently rounded and consistent: 12 px on cards and panels, 8 px on inset wells, tabs, toggle tracks, tooltips and route thumbnails, 6 px on toggle segments inside an 8 px track, full pills for badges, deltas and zone bars. Chart swatches use 3 px. The logo mark is an indigo rounded square (8 / 32) with a white rising stroke. Hairline grids inside cards clip to the card's corners (`overflow: hidden`).

## Components

### Cards / Containers
- **Corner Style:** 12 px.
- **Background:** card white on the cool ground (dark: raised slate).
- **Shadow Strategy:** the Card shadow, always with the 1 px hairline border.
- **Internal Padding:** 20 px, 24 px from 720 px. Title row at the top (1rem / 600), muted label or indigo "all" link right-aligned.

### Summary Panel
The panel on Records, Races, Training, Routes, Year and run pages (class `bib`, kept for tests). A titled card: the first figure large under its label (Display), the rest in a hairline-divided row below, exactly as Home's overview. Column count follows the number of figures.

### Delta Pill
Under Home's lead figure: a pill (2 px 10 px, label size, 600) with an arrow and the percentage, then "vs last year on this date" in muted 400. Up is gain green on a 12 % green tint; down is ink on `surface-2`, never red.

### Badges
Pills at 0.75rem / 500: neutral (muted on `surface-2`) or record (white on indigo) for a new or current record. Always beside the true number.

### Segmented Toggle
Records' mode switch and the Year page's year list: an 8 px `surface-2` track with 3 px padding; options at 0.875rem / 500, muted, 6 px corners; the active option is a white segment with the Card shadow and hairline ring. Works without JS (radio inputs with `:has()`).

### Tables
Full width, collapsed, a hairline above every row, 10 px cell padding, header row in muted label weight 500, first column left and the rest right-aligned without wrapping. A record time is indigo, weight 600. On phones low-priority columns hide. Recent runs on Home are a ledger table.

### Navigation
- **Phone (under 720 px):** fixed bottom tab bar, translucent surface with blur, top hairline; each tab is a 22 px stroke icon (1.75 px) over a 0.6875rem label; the current tab is indigo.
- **From 720 px:** sticky blurred header with the name, "Last run" freshness and text tabs (0.875rem / 500, muted, 7 px 12 px, 8 px corners); hover fills `surface-2`; the current tab is a white segment with the Card shadow and hairline ring, as in the toggle.

### Charts
Observable Plot SVG rendered at build time, coloured through `currentColor`: distance charts in indigo (chart indigo in dark), progression and heart-rate charts in the text indigo, pace bands in the zone colours. Grid lines are hairlines, axis text muted, averages in ink with a surface halo. Opacity steps show intensity in the heatmap. Hover feedback is a 6 % fill band; tooltips use the Floating shadow.

### Training calendar
A card per month: the month name centred between muted previous and next links, a muted "N planned · N done · N missed" line, then a Monday–Sunday grid of `surface-2` day cells from 720 px (72 px minimum, the day number top left, days outside the month at 40 %). Phones get a list of only the days with a plan or a run. A day shows only its label (Easy run, Threshold, Interval, Race, Rest) over a 3 px left bar in Home's zone colours (race in the accent): the planned kind, or for an unplanned run the kind it was run at, in muted ink. A missed label is struck through; today has a 2 px brand outline. The details (English title, steps, the coach's line in italic, "View run →") open as a floating card on hover from 720 px and inline on tap on phones; the run's own distance and pace are not shown.

### YTD Curve (signature)
Home's overview: this year's cumulative distance as a 2.25 px indigo line over an indigo wash fading from 18 % to 0, against last year as a dashed muted line, on three hairline guides, full bleed inside the card (132 px tall on phones, 200 px from 720 px), with a month rail below. The line and wash draw once on load with a left-to-right reveal (1100 ms, `cubic-bezier(0.22, 1, 0.36, 1)`); reduced motion skips it.

## Do's and Don'ts

### Do:
- **Do** put one display figure per page and let tables and hairline-divided rows carry the rest.
- **Do** use the indigo only for links, the current tab, distance, records and focus.
- **Do** use tabular figures on numeric elements and proportional figures in prose.
- **Do** keep every colour token at WCAG AA in both themes and add new ones to `tests/tokens.test.ts`.
- **Do** keep interaction transitions at 150 ms ease-out on colour, background and shadow.
- **Do** make every page work at 360 px: wide charts scroll inside their card, newest end first.
- **Do** keep JS within 10 KiB for the shell and 20 KiB per page; render charts as SVG at build time.
- **Do** keep the class names and data attributes the tests pin (`bib`, `tile`, `years`, `pr-strip`, `pr-table`, `races`, `card`, `chart heatmap` / `chart weekly`, `data-streak`, `data-ts`, `data-countdown`) through any restyle.
- **Do** pair every celebration ("New", record badges) with the true number.

### Don't:
- **Don't** make third-party requests: no font CDN, map tiles, analytics or embeds.
- **Don't** add a second accent hue, or use the zone colours for anything but pace.
- **Don't** show a drop against last year in red; it uses neutral ink on `surface-2`.
- **Don't** use themed costume (race bibs, track lanes) or any company's branding.
- **Don't** build a wall of separate grey stat tiles; divide figures with hairlines inside one card.
- **Don't** use hard offset shadows, coloured glows or hover lifts.
- **Don't** add a second navigation or a sixth tab.
- **Don't** use the legacy aliases (`--bib*`, `--ink`, `--on-ink*`) in new CSS.

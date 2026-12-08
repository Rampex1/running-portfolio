---
name: David Zhou · Running
description: A personal running site set on a floodlit 400 m track, with headline numbers in lanes and every colour carrying a meaning.
colors:
  bg: "#edf1f7"
  surface: "#ffffff"
  surface-2: "#e3e9f2"
  text: "#0d1726"
  text-muted: "#4d5b72"
  line: "#d9e0ea"
  accent: "#1d4fc4"
  brand: "#2458d3"
  on-brand: "#ffffff"
  on-brand-muted: "#dbe5ff"
  lane-line: "rgb(255 255 255 / 0.85)"
  chart-ink: "#2458d3"
  zone-easy: "#138a5e"
  zone-steady: "#b06e0a"
  zone-race: "#c8243f"
  bg-dark: "#0a1220"
  surface-dark: "#132036"
  surface-2-dark: "#1b2b47"
  text-dark: "#eaf0fa"
  text-muted-dark: "#9aa8bf"
  line-dark: "#22324d"
  accent-dark: "#8db0ff"
  brand-dark: "#2558d9"
  chart-ink-dark: "#6f9bff"
  zone-easy-dark: "#34c38f"
  zone-steady-dark: "#f5b83d"
  zone-race-dark: "#f0554a"
typography:
  display:
    fontFamily: "Oswald, Arial Narrow, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0"
  display-phone:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "clamp(2rem, 10.5vw, 2.5rem)"
    fontWeight: 700
    lineHeight: 1
  numeral:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1
  lane-number:
    fontFamily: "Oswald, Arial Narrow, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.3
  tab-label:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    letterSpacing: "0.01em"
rounded:
  swatch: "2px"
  bar: "4px"
  band: "6px"
  tooltip: "8px"
  inset: "10px"
  card: "14px"
  pill: "999px"
spacing:
  gap: "12px"
  pad: "16px"
  gap-wide: "16px"
  pad-wide: "20px"
  tabbar: "64px"
  container: "1040px"
components:
  track:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-brand}"
    rounded: "{rounded.card}"
  track-tile:
    textColor: "{colors.on-brand}"
    typography: "{typography.display}"
    padding: "16px 20px 24px"
  track-tile-phone:
    typography: "{typography.display-phone}"
    padding: "12px 10px 18px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.card}"
    padding: "20px"
  card-phone:
    padding: "{spacing.pad}"
  nav-tab:
    textColor: "{colors.text-muted}"
    typography: "{typography.tab-label}"
    height: "{spacing.tabbar}"
  nav-tab-active:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-brand}"
    rounded: "{rounded.pill}"
  nav-pill:
    textColor: "{colors.text-muted}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  nav-pill-active:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-brand}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  toggle:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    padding: "4px"
  toggle-option:
    textColor: "{colors.text-muted}"
    rounded: "{rounded.pill}"
    padding: "7px 16px"
  toggle-option-checked:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-brand}"
    rounded: "{rounded.pill}"
    padding: "7px 16px"
  badge:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.text-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  badge-pr:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  speed-bar:
    backgroundColor: "{colors.surface-2}"
    rounded: "{rounded.bar}"
    height: "8px"
  speed-bar-fill:
    backgroundColor: "{colors.zone-race}"
    rounded: "{rounded.bar}"
  zone-band:
    backgroundColor: "{colors.surface-2}"
    rounded: "{rounded.band}"
    height: "12px"
  tooltip:
    backgroundColor: "{colors.text}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.tooltip}"
    padding: "5px 9px"
---

# Design System: David Zhou · Running

## Overview

**Creative North Star: "Night Track"**

The site is a floodlit 400 m track. The headline numbers of every page sit in lanes on a track-blue field, split by white lane lines, each lane topped by a small Oswald lane number and closed by a dashed start line. Everything else is calm cards on a dark night ground (or a pale infield in light mode), so the track panel is the one loud object on any screen.

Dark is the scheme designed first; light is its daytime twin with identical roles. Density is moderate: a single column on phones, two columns from 720 px, three for small multiples from 960 px. Colour is never decoration. Each hue answers one question (how far, how hard, how fast compared with before), and a reader who learns the key once can read every page.

The site speaks to non-runners, so every chart has a plain-language heading and a one-sentence note under it. Visual weight follows that: numbers are big and condensed, words are plain system sans.

**Key Characteristics:**
- One track panel per page, at the top, with up to three lanes of headline numbers.
- Oswald (self-hosted) for numerals only; system sans for all words.
- Colour by meaning: distance blue, zone green / amber / red, accent for records, trends and links.
- Flat cards with a soft two-layer shadow and a 14 px radius; pills for every control.
- Dark-first, with an AA-tested light scheme.

## Colors

A night-blue palette with one saturated field (the track) and four meaning-bearing signal hues. Light values are in the frontmatter as the bare names; dark values carry the `-dark` suffix and override the same CSS custom property under `prefers-color-scheme: dark`.

### Primary
- **Track Blue** (`brand` / `brand-dark`): the field of the track panel, the filled pill behind the active nav tab, and the checked option of a toggle (the Records mode toggle, the Routes year switcher). Text on it is always `on-brand` or `on-brand-muted`.
- **Record Blue** (`accent` / `accent-dark`): links in card headings, PR results and badges, the Races countdown, focus rings, and the line colour of PR-history, pace-at-same-effort and heart-rate charts.

### Secondary
- **Chart Ink** (`chart-ink` / `chart-ink-dark`): distance, and only distance. The daily heatmap, weekly bars, monthly bars, legend swatches and the route outline.

### Tertiary
- **Easy Green** (`zone-easy`): easy pace.
- **Steady Amber** (`zone-steady`): steady pace (in code the zone key is `tempo`).
- **Race Red** (`zone-race`): race pace, and the speed bars in Home's Fastest times.

### Neutral
- **Night Ground / Pale Infield** (`bg-dark` / `bg`): the page ground. `Base.astro` mirrors both values into the two `theme-color` metas by hand.
- **Card Surface** (`surface`): cards, the phone tab bar, the toggle track.
- **Empty Lane** (`surface-2`): the unfilled track under every bar, badges, the route backdrop.
- **Ink** (`text`) and **Muted Ink** (`text-muted`): body copy and labels, notes, axis text.
- **Lane Rule** (`line`): table row dividers, chart gridlines, the tab bar's top border.
- **Lane Line** (`lane-line`): the white rule between track lanes; the start line is `on-brand` mixed to 45%.

### Named Rules
**The One Meaning Rule.** A hue means one thing across the whole site: chart ink is distance, the three zone colours are easy / steady / race pace, the accent is records, fitness trends and links. A new chart picks its colour by what it measures, never for variety.

**The Red Speed Bar Rule.** The Fastest times bars on Home are race red on purpose (the user asked to keep them): a fastest time is race speed. This is the one place red marks something other than a zone row or zone level.

**The Tested Pair Rule.** `tests/tokens.test.ts` is the contrast contract in both schemes: `text` and `text-muted` reach 4.5:1 on `bg` and `surface`; `accent` reaches 4.5:1 on both; `on-brand` and `on-brand-muted` reach 4.5:1 on `brand`; each zone colour reaches 3:1 on `bg` and `surface`, and the three zones stay at least 90 apart in RGB distance. A new token pair used for text joins this test.

## Typography

**Display Font:** Oswald 500–700, self-hosted woff2 under `public/fonts/oswald` with `OFL.txt` beside it (fallback Arial Narrow, then the system stack)
**Body Font:** the system sans stack (-apple-system, Segoe UI, Roboto, Helvetica Neue, Arial)

**Character:** Condensed athletic numerals, like the painted lane numbers and a stadium scoreboard, against plain, unbranded words. The body sets `tabular-nums` globally so columns of times line up.

### Hierarchy
- **Display** (700, `clamp(2rem, 10.5vw, 2.5rem)` on phones, 2.75rem from 720 px, line-height 1): the lane numbers in the track panel and the Races countdown. A lane value longer than five characters drops to 1.75rem on phones.
- **Numeral** (Oswald 700, 1.375rem): fastest times, race results, run stats, zone percentages (at 1.125rem).
- **Lane number** (Oswald 600, 0.75rem, `on-brand-muted`): the 1 / 2 / 3 counter at the head of each lane.
- **Headline** (system 800, 1.75rem, -0.01em): page titles and the run page title.
- **Title** (system 700, 1.125rem): card headings, with a right-aligned label or link on the same baseline; the site name.
- **Body** (system 400, 0.9375rem / 1.45): prose. Notes and intros cap at 62–70ch.
- **Label** (system 400, 0.8125rem, `text-muted`): definitions, axis text, notes, units, badges, tooltips.

### Named Rules
**The Numbers Wear Oswald Rule.** Oswald is for numerals: lane numbers, times, distances, counts. Words, headings and labels stay in the system sans.

**The Self-Hosted Rule.** Fonts load only from the site's own base path, each with its licence file beside it; `tests/shell.test.ts` fails the build on any third-party URL or a font without a licence.

## Layout

A single centred column (max 1040 px, side padding 16 px or the safe-area inset) holding a vertical stack of blocks: page head, track panel, cards. The block gap is 12 px on phones and 16 px from 720 px. From 720 px, card pairs sit in a two-column grid; small multiples (PR progressions, run charts) go to three columns from 960 px. A lone child in a column row spans the full width.

The site must work at 360 px. Wide charts (heatmap, weekly and monthly bars) never widen their card: they scroll horizontally inside it, open at the right-hand (newest) end, and fade in from the left over 28 px. Narrow charts (progression, pace, heart rate, pace trend) are drawn at the phone card's inner width (296 px) and never scale up.

The breakpoint is 720 px for everything structural: nav, columns, tile padding, card padding.

## Elevation & Depth

Flat cards lifted slightly by one soft, two-layer ambient shadow, stronger in dark mode so cards read against the night ground. The track panel, cards, the toggle and the tooltip share it; nothing else casts one. Depth otherwise comes from tone: `surface` on `bg`, `surface-2` lanes inside cards.

### Shadow Vocabulary
- **Ambient lift, light** (`box-shadow: 0 1px 2px rgb(13 23 38 / 0.06), 0 4px 12px rgb(13 23 38 / 0.06)`)
- **Ambient lift, dark** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.35), 0 6px 16px rgb(0 0 0 / 0.25)`)

### Named Rules
**The One Shadow Rule.** There is one shadow token, `--shadow`, and it doesn't change on hover. No hard offsets, no glows.

## Shapes

Softly rounded containers (14 px) and fully rounded controls (999 px pills). Bars are rounded tracks with a rounded fill (8 px speed bars at 4 px radius, 12 px zone bands at 6 px). Lane geometry is drawn with straight rules only: 2 px solid white between lanes and a 2 px dashed start line near the bottom of each lane. Nav icons are line drawings on a 24 px grid in one 1.75 px round-capped stroke.

## Components

### Track panel (signature)
The track-blue field split into up to three equal lanes (`Track.astro`; Home writes the same markup inline). Each lane stacks: the lane number, the big numeral, a muted definition, and an optional sub-line, closed by the dashed start line. Lane padding is 12/10/18 px on phones and 16/20/24 px from 720 px. Every page but Home opens with a page head (title and one plain sentence) above it.

### Cards
- **Corner Style:** 14 px.
- **Background:** `surface`, with the ambient shadow.
- **Internal Padding:** 16 px on phones, 20 px from 720 px.
- **Heading:** title on the left, a muted label or an accent "→" link on the right, on one baseline.
- **Footer:** an optional `.note` in label size and muted ink, explaining the chart in plain words.

### Navigation
One `<nav>`, at most five tabs, each an icon and a text label; the five are full (Home, Records, Races, Training, Routes). A tab is also current on the pages under it (`/routes/2025/` marks Routes); Home only on itself. Under 720 px it's a fixed bottom tab bar (64 px plus the safe-area inset) on `surface` with a top rule, labels at 0.6875rem 600; the active tab's icon sits in a filled `brand` pill with `on-brand` stroke. From 720 px it moves into the header as pills (8 px 14 px, 20 px icons); the active pill is filled `brand`. Inactive tabs are `text-muted`, `text` on hover. The current page carries `aria-current="page"`.

### Toggle (Records page) and year switcher (Routes)
A segmented pill on `surface` with the ambient shadow; options are visually hidden radios with pill labels, the checked one filled `brand`. It works without JavaScript: the checked radio shows the matching pre-rendered block via `:has()`. The Routes year switcher is the same track holding links: the current year is filled `brand` with `aria-current="page"`; the options themselves cast no shadow.

### Route pictures (Routes)
- **Place picture:** every route of one place drawn together on `surface-2` (10 px radius), each route its own `chart-ink` path at 0.35 opacity and 1.5 px non-scaling stroke, so often-run streets stack brighter. Framed on where most runs go (the 10th–90th percentile of each run's extent) and clipped there; labelled by dates ("Main area · 360 runs since Aug 2024"), never by city. The figure is `role="img"` with the label in its `aria-label`; the visible label is a plain paragraph (a figcaption would forbid the role). Up to three sit side by side from 720 px; on phones they stack.
- **Route tile:** a link card on `surface-2` (10 px radius, 6 px padding) holding a 96 px route outline in `chart-ink` (2 px stroke), the short date in label type and the km in the numeral style; three to a row on a 360 px phone. Hover rings it in `accent`. Tiles sit in one card per month, headed by the month name with its run count as the muted label.

### Bars and zone rows
- **Speed bar** (Home, Fastest times): 8 px rounded track in `surface-2`, race-red fill scaled to the fastest record's speed.
- **Zone row** (Home and Training, "Easy or hard?"): three lanes in the order easy, steady, race pace. Each has a name and plain rule above a 12 px bar in its zone colour, then the percentage in Oswald and the hours.
- In forced-colours mode, fills become `CanvasText`.

### Charts
Observable Plot SVG coloured through `currentColor`, so a chart takes its hue from its class (distance → chart ink; progression, pace trend, heart rate → accent; run pace → text with zone-coloured km levels). Completed bars at 0.55 opacity, the in-progress period at 0.25. Averages are a 2 px line in `text` over a 5 px `surface` halo. Dots are 3–3.5 px with a 1.5 px `surface` ring. Gridlines use `line`. On the run pace chart each km's average is a level line: easy solid 3 px, steady dashed (5 3) 3 px, race solid 4 px; the zone key below repeats those strokes. The heatmap steps chart ink through five opacities (0.07 to 1) for rest day to long run.

### Tooltips
Every data mark carries a title; a transparent full-height or Voronoi hit area makes short and empty marks reachable. The shared script turns titles into a fixed tooltip on hover and on tap: `text` background, `surface` ink, 8 px radius, label size, clamped to the viewport.

### Tables
Full width, no outer border; muted label-size headers, 1 px `line` rule above each row, numbers right-aligned and nowrap. PR rows show the time in the numeral style with a badge underneath.

### Badges
Label-size pills on `surface-2` in muted ink. A current PR badge is filled `accent` with `surface` text at 700.

## Do's and Don'ts

### Do:
- **Do** open every page with one track panel of at most three lanes, on `brand`, with lane numbers and lane lines.
- **Do** pick a chart's colour by what it measures: chart ink for distance, zone colours for pace zones, accent for records and trends.
- **Do** set numbers in Oswald and words in the system sans, with tabular figures.
- **Do** give every chart a plain-language heading, a one-sentence note, and tooltips that also work on tap.
- **Do** keep wide charts scrolling inside their card, opening at the newest end with the left fade.
- **Do** add any new text-colour pair to `tests/tokens.test.ts` and keep it at AA in both schemes.
- **Do** check every layout at 360 px and at the 720 px switch.

### Don't:
- **Don't** load anything from a third party: no web-font CDN, no analytics, no remote images.
- **Don't** add a sixth nav tab or a second `<nav>`.
- **Don't** use a zone colour, chart ink or the accent for decoration or variety. Red outside zones belongs only to Home's speed bars.
- **Don't** put `brand` behind anything except the track panel, the active nav tab and the checked toggle option.
- **Don't** add shadow variants, hover lifts or hard offsets; there is one shadow.
- **Don't** scale narrow charts up past their drawn width.

---
name: David Zhou · Running
description: A self-updating personal running dashboard, played straight at the category's craft level.
colors:
  accent: "#c81e5b"
  accent-dark: "#ff5c93"
  bg: "#f4f5f7"
  surface: "#ffffff"
  text: "#1b1f24"
  text-muted: "#5b636e"
  line: "#e3e6ea"
  bg-dark: "#0e1013"
  surface-dark: "#181b20"
  text-dark: "#e8eaed"
  text-muted-dark: "#9aa3ad"
  line-dark: "#262a31"
typography:
  tile-number-wide:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  tile-number:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  card-value:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    fontFeature: "tnum"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
rounded:
  card: "12px"
spacing:
  tight: "8px"
  gap: "12px"
  pad: "16px"
  page-bottom: "32px"
components:
  tile:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "12px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.card}"
    padding: "{spacing.pad}"
  nav-link:
    textColor: "{colors.text-muted}"
    typography: "{typography.title}"
    height: "56px"
  nav-link-hover:
    textColor: "{colors.text}"
  nav-link-active:
    textColor: "{colors.accent}"
  table-cell-pr:
    textColor: "{colors.accent}"
    typography: "{typography.card-value}"
  unit:
    textColor: "{colors.text-muted}"
    typography: "{typography.label}"
---

# Design System: David Zhou · Running

## Overview

**Creative North Star: "The Training Hub, Played Straight"**

This is the category-standard running dashboard, built to the polish of Strava, COROS Training Hub and Garmin Connect without borrowing any of their branding. There is no metaphor and no costume: a cool grey ground, calm white cards, the platform's own sans with tabular figures, and one magenta accent that marks a PR. The numbers are the content; the chrome stays out of their way.

Density is that of a phone app read minutes after a run: three headline tiles, then cards of stats and tables, single column at 360 px and two columns from 720 px. Light and dark follow the OS; dark is a near-black ground with raised charcoal cards and the same accent lifted for contrast. There is no manual theme toggle.

**Key Characteristics:**
- Cool grey ground, white (or charcoal) cards, 12 px radius, hairline shadow.
- System sans only, tabular figures everywhere.
- One accent, one job: PRs and the active nav item.
- Numbers bold and large; labels small and muted; units smaller and muted beside the number.
- No third-party requests of any kind.

## Colors

A neutral, cool-grey system with a single saturated magenta; every colour is a CSS custom property in `src/styles/tokens.css`, light in `:root` and dark in `:root` inside `@media (prefers-color-scheme: dark)`.

### Primary
- **PR Magenta** (`accent`, light #c81e5b; `accent-dark`, dark #ff5c93): the single accent. It marks personal-record values (the PR time in a table) and the active nav item (text plus a 2 px underline). Both values pass 4.5:1 as text on `--bg` and `--surface` in their scheme, so the accent may be used as bold text. Deliberately not Strava orange.

### Neutral
- **Cool Paper** (`bg` / `bg-dark`): the page ground.
- **Card White / Raised Charcoal** (`surface` / `surface-dark`): tiles, cards and the header bar. Also the `theme-color` meta values.
- **Ink** (`text` / `text-dark`): numbers, headings, body.
- **Slate Muted** (`text-muted` / `text-muted-dark`): labels, units, dates, table headers, inactive nav, footer.
- **Hairline** (`line` / `line-dark`): table row rules, header and footer borders.

### Required token names
Every page uses these names, never raw hex: `--bg`, `--surface`, `--text`, `--text-muted`, `--accent`, and optionally `--accent-text` (an accent variant for small text, if one is ever needed). `tests/tokens.test.ts` parses `tokens.css` and fails CI unless, in both schemes, `--text` and `--text-muted` reach 4.5:1 on `--bg` and `--surface`, `--accent` reaches 3:1 on `--bg`, and `--accent-text` (if declared) reaches 4.5:1 on both grounds. `--line` and `--shadow` are support tokens, not tested.

### Named Rules
**The One Accent, One Job Rule.** The accent marks PRs and the active nav item, and nothing else. Never decoration: no accent backgrounds, borders, icons, headings, charts or highlights. Its only other appearances are interaction affordances the platform expects (focus ring, text selection tint, caret) and the favicon mark. If a later page wants a second emphasis colour, the answer is weight or size, not a new hue.

**The Token-Only Rule.** Colours come from the custom properties; no hex literals in components. A new colour token is added to both scheme blocks and to the contrast test.

## Typography

**Display Font:** the platform system sans (`-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`)
**Body Font:** the same stack
**Label/Mono Font:** none; figures are tabular sans, not mono.

**Character:** native and neutral, the way the platform apps set numbers: bold for values, regular and muted for everything describing them. No font files are loaded.

### Hierarchy (the display scale for numbers)
- **Tile number** (700, `--step-2` 1.75rem below 720 px, `--step-3` 2.5rem from 720 px, line-height 1.1, -0.01em): the three headline numbers.
- **Card value** (700, `--step-1` 1.125rem): stat values inside cards and PR times in tables. The site name also uses this size.
- **Title** (600, `--step-0` 0.9375rem): card headings.
- **Body** (400, `--step-0` 0.9375rem, line-height 1.45): table cells, run names, prose.
- **Label** (400, `--step--1` 0.8125rem, muted): tile labels, stat labels, table headers, card-heading meta ("2 days ago", "8 of 10"), footer.

### Named Rules
**The Tabular Figures Rule.** `font-variant-numeric: tabular-nums` is set on `body` and inherited everywhere. Never turn it off; columns of times and paces must align.

**The Unit Beside the Number Rule.** A unit sits directly after its number in a smaller, muted span (`.unit`: `--step--1`, weight 500, `--text-muted`, 2 px left margin): "1.50 km", "2:56 /km". The number keeps the weight; the unit never matches it. In table columns, put the unit in the column header ("km", "Pace /km") rather than repeating it in each cell.

**The System Stack Rule.** No third-party requests: no Google Fonts, no CDN, no font files. A later self-hosted face is allowed only with its licence file committed beside it.

## Layout

A single centred column, max-width 960 px, side padding 16 px (`--pad`). `main` is a grid with a 12 px gap (`--gap`), 16 px top padding, 32 px bottom.

- **Tiles:** always three equal columns. 8 px gap and 12 px padding below 720 px; 12 px gap and 16 px padding from 720 px.
- **Columns:** `.columns` pairs two cards side by side from 720 px (equal halves, 12 px gap); below 720 px they stack.
- **Card stats:** three equal columns, 8 px gap.
- **Breakpoint:** one, at 720 px. The page must work at 360 px.

## Elevation & Depth

Flat tonal layering with one hairline shadow. Cards and tiles sit on the grey ground in a lighter (or, in dark, lifted charcoal) surface, with a soft two-layer shadow that is ambient, never structural.

### Shadow Vocabulary
- **Card hairline** (`--shadow`, light `0 1px 2px rgb(16 24 40 / 0.06), 0 1px 3px rgb(16 24 40 / 0.08)`; dark `0 1px 2px rgb(0 0 0 / 0.4)`): every tile and card, at rest. No hover lift.

### Named Rules
**The One Shadow Rule.** There is one shadow token and every surface uses it. No larger elevations, no hard offset shadows, no glows.

## Shapes

Gently rounded cards (12 px, `--radius`) on tiles and cards only. Tables, nav and the header are square. Dividers are 1 px hairlines in `--line`. The focus ring is a 2 px accent outline with 2 px offset and a 4 px radius. Small radii inside cards: heatmap cells and legend swatches 2 px, the tooltip 6 px, the route panel 8 px, the toggle option 9 px (nested in the 12 px track), badges fully round (999 px).

## Components

### Cards / Containers
- **Corner Style:** 12 px.
- **Background:** `--surface`.
- **Shadow Strategy:** the card hairline.
- **Border:** none.
- **Internal Padding:** 16 px.
- **Heading:** 600 at body size, 10 px below; optional meta on the right in muted label style (a relative time, a count).

### Headline Tiles
Three tiles in a `<dl>`. The number sits **above** its label (DOM order is `dt` then `dd`, with the number reordered visually above it), the label in muted label style, and an optional muted sub-line ("Best 36").

### Card Stats
A three-column `<dl>` inside a card. The label sits **above** the value: muted label, then the bold card-value number with its `.unit`.

### Tables
Full width, collapsed borders. Header cells are muted label-size, regular weight, left-aligned in the first column. Rows are separated by a 1 px top hairline with 9 px vertical padding. Every column after the first is right-aligned, no-wrap, with 12 px left padding. A PR value takes the accent at card-value size and bold. Secondary lines (dates under a race name) use `.muted`.

### Navigation
A white (`--surface`) header bar, 56 px tall, hairline bottom border. The site name "David Zhou" on the left (700, card-value size); nav on the right, links 600, muted, 20 px apart. Hover goes to `--text`. The active item (`aria-current="page"`) is accent with a 2 px inset underline. The nav lists only pages that exist; each milestone adds its own link when its page ships.

### Footer
Hairline top border, muted label-size text: "Data from my COROS watch · Last run: YYYY-MM-DD · build <sha>". Plain text, no COROS logo.

### Charts
- **Build-time only:** Observable Plot renders each chart to inline SVG at build; no chart code ships to the browser.
- **Ink, never the accent:** marks are `currentColor` (`--text`) at fixed opacity steps, so one SVG serves both themes. The accent stays on PR times (One Accent, One Job).
- **Calendar heatmap:** 16 px cells, Monday-first weeks, five opacity steps (rest day 0.07; running days 0.5, 0.65, 0.82, 1 at 16 km+, each at least 3:1 against the card), with a Less→More legend.
- **Weekly distance:** bars at 0.55 opacity; the 4-week average as a 2 px full-ink line with a 5 px `--surface` halo, ending at the last complete week (the current week's bar is "so far"); the y axis on the right; grid lines in `--line`, axis text in `--text-muted`. Transparent full-height hit areas carry the titles, so empty weeks are still tappable.
- **Text:** axis and tick labels at `--step--1` in `--text-muted`.
- **Tooltips:** every mark carries a `<title>`; one delegated pointer handler shows it on hover and on tap (`.tooltip`, inverse colours). A touch tooltip stays until the next tap elsewhere; Esc, scroll or a cancelled pointer hide it.
- **Narrow screens:** a chart wider than its card scrolls inside it and opens at the newest end.

### PR strip
Six distances (1K · Mile · 5K · 10K · Half · Marathon), three per row on phones and six on wide screens. Each shows the all-efforts PR in the accent, its source (Race, Official, GPS effort) and date, plus the race PR when the PR is a GPS effort. No PR shows "—".

### PRs page
- **Mode toggle:** a two-option segmented control (All efforts | Races only). The checked option is inverse ink (`--text` on `--surface`). It is radio inputs plus CSS `:has()`, so it works with JS off. Both modes are pre-rendered; the toggle switches the table, the progression cards and the equivalence panel together.
- **PR table:** Distance · Time (accent, with a source badge under it: Race, Official or GPS effort) · Pace (hidden under 720 px) · Date (with the live "since" and the last improvement under it, e.g. "1 month ago · −0:18"). An official result with an event names it under the badge. "—" means no PR at that distance.
- **Progression charts:** one card per distance; two columns from 720 px, three from 960 px. Drawn at 296 px (the phone card's width) and never scaled up, so their text stays at `--step--1`. A step line with faster at the top ("faster ↑"), ticks on whole clock units, a shared x axis from the first run to today, and the current PR held level to today. Dots carry the tooltips ("16:23 · 10 Oct 2026 · GPS effort · −0:18"). Every PR is listed in a `<details>` underneath.
- **Equivalence:** Actual · Predicted (Riegel median) · Gap as actual minus predicted, in time and %. "Strongest" and "Weakest" are words under the distance, not colour; the percent sits under the gap time so the table fits 360 px.

### Races page
- **Next race:** a card with the race name (step 1, 700), its distance, the goal time and the goal pace, and the days to go as a step-3 number on the right (`data-countdown`; the client clock updates it). After race day the clock marks it `data-past` and CSS `:has([data-past])` hides the card, so it never needs removing by hand.
- **Results:** one row per race, newest first. On the left, the name (linked to its run page) and the date and distance; on the right, the result (step 1, 700), its pace, and badges; from 720 px those sit on one line (badges · pace · result). The accent marks only a race that is still the races-only PR at its distance; a superseded PR keeps a muted "PR" badge. An official result replaces the watch time and is labelled by its own distance (the 1500 m meet, not the GPS mile). Badges: "Official" in muted ink, "PR" in accent.

### Run page
- **Header:** the run name (step 2, 700) and its date only, never the start time (with full routes public, start times would publish a routine), plus a muted badge for a non-road sport (Treadmill, Trail, Track). A race adds one unbreakable group: its distance, its result (the official time when there is one, else the watch's elapsed time; accent while it is the current PR), and Race, Official and PR badges.
- **Summary:** card stats, two columns on phones and four from 720 px; a value is left out when the watch didn't record it, and Elapsed only shows when it differs from Moving.
- **Route and splits:** side by side from 720 px (3 : 2); the route is the Home outline drawn at 640 × 360. Without a route, the splits card takes the full width.
- **Pace and heart rate:** the same 296 px chart frame as the PR progression, three columns from 960 px with the best efforts. Pace is a faint 30 s line (a median of three neighbours, so single GPS spikes drop out) with each kilometre's average as a bold level. Slower than 15:00 /km is standing still and faster than 2:00 /km is a GPS spike: both leave gaps. The axis covers the line's 2nd–98th percentile and the km averages, at most 2 min slower than the median, so walking recoveries are clipped rather than flattening the run. A hovered band lightens. Each kilometre is a transparent band carrying its tooltip ("Km 4 · 3:33 /km · 183 bpm").
- **Best efforts:** what the run counts toward PRs: never a treadmill run's, and a race's own distance is its race time (in the header), not a GPS stretch. An accent "PR" badge marks a row where the run set an all-efforts PR. The HR axis has no direction arrow; higher is not better.

### Training page
- **Monthly distance:** bars at 0.55 opacity for every month since the first run, with the y axis on the right, like the weekly chart. The chart fills the desktop card and scrolls on phones, opening at the newest month. Ticks fall on each quarter, and January and July carry the year. The current month is drawn at 0.25 opacity, as is the current week on Home, and its tooltip says "so far".
- **Pace at 140–149 bpm:** the monthly median pace of outdoor runs of 3 km or more at that average heart rate, as a 2 px ink line with dots, faster up, in the 296 px progression frame, aligned with the card text. A month with fewer than 3 such runs is a gap. Each month's tooltip sits on its own Voronoi cell, so a tap never opens a neighbouring month. The heading shows the first and the latest value.
- **Time by pace:** three HTML bars (Race, Tempo, Easy) in ink at 0.55 on an 8 % ink track, each with its share (step 1, 700) and hours. The cut-offs follow the races-only HM PR pace (race up to + 5 s, tempo up to + 35 s), counted in 30 s stretches of outdoor running (2:00–15:00 /km; treadmill runs are left out) over the last 12 months. The HM pace is rounded to whole seconds first, so the labelled limits hold exactly.
- **By year:** Year · km · Runs · Hours · km/week. km/week counts only the weeks the log covers.
- **Header on phones:** the nav gap tightens under 420 px, and the site name never wraps. Four links fit at 360 px with about 5 px to spare; the nav must not become a scroll container, because that clips its focus rings.

### Client-updated values
The static build renders every value; the small clock script then refreshes these in `TZ_HOME` (America/Toronto) so the page stays true between builds:
- `data-ts="<ISO>"`: relative time ("2 days ago").
- `data-streak="<n>"` (with `data-ends`): the live day streak.
- `data-countdown="<date>"`: days until an upcoming race; when past, emptied and marked `data-past="true"`.

Later pages reuse these attributes rather than writing new client code.

## Do's and Don'ts

### Do:
- **Do** use `--bg`, `--surface`, `--text`, `--text-muted`, `--accent` (and optionally `--accent-text`) on every page, and add any new colour token to both schemes and the contrast test.
- **Do** put PRs, races, training and year-in-review data in cards and tables built from the patterns above.
- **Do** keep tile numbers above their labels and card-stat labels above their values.
- **Do** set units in the smaller, muted `.unit` style beside the number, or in the column header.
- **Do** mark client-refreshed values with `data-ts`, `data-streak` or `data-countdown`.
- **Do** add a page's nav link only when the page ships.
- **Do** link every run name, and every date that stands for a run, to its run page (`/runs/<id>/`): the PR strip, the PR table, the step lists, races and recent runs.

### Don't:
- **Don't** use the accent for anything but PRs and the active nav item: no decoration.
- **Don't** use Strava orange, or any Strava, COROS or Garmin logo or branding.
- **Don't** make any third-party request: no web fonts from a CDN, no analytics. (The planned map tiles on Routes are the one exception named in PRODUCT.md.)
- **Don't** switch off tabular figures or set numbers in a mono face.
- **Don't** add a second shadow, a second radius or a second accent hue.

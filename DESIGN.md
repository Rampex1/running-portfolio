---
name: David Zhou · Running
description: A personal running site where every headline number is printed on a race bib pinned to asphalt.
colors:
  bg: "#e4e5e8"
  surface: "#f7f7f5"
  surface-2: "#e2e3e6"
  text: "#0b0b0c"
  text-muted: "#4f5259"
  line: "#d3d5d9"
  accent: "#1f4ef0"
  brand: "#1f4ef0"
  on-brand: "#ffffff"
  bib: "#fbfbf9"
  bib-ink: "#0b0b0c"
  bib-muted: "#55575d"
  ink: "#0b0b0c"
  on-ink: "#fbfbf9"
  on-ink-muted: "#a3a6ad"
  chart-ink: "#1f4ef0"
  zone-easy: "#138a5e"
  zone-steady: "#b06e0a"
  zone-race: "#c8243f"
  record: "#c8243f"
  bg-dark: "#121316"
  surface-dark: "#1c1d21"
  surface-2-dark: "#2b2d32"
  text-dark: "#f2f2f0"
  text-muted-dark: "#a3a6ad"
  line-dark: "#2e3035"
  accent-dark: "#8ca6ff"
  ink-dark: "#000000"
  chart-ink-dark: "#7f9dff"
  zone-easy-dark: "#34c38f"
  zone-steady-dark: "#f5b83d"
  zone-race-dark: "#f0554a"
typography:
  display:
    fontFamily: "Archivo, 'Arial Narrow', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "clamp(6rem, 34vw, 9.5rem)"
    fontWeight: 900
    lineHeight: 0.85
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 62"
  headline:
    fontFamily: "Archivo, 'Arial Narrow', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "clamp(2.5rem, 12vw, 3.5rem)"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "0em"
    fontVariation: "'wdth' 62"
  number:
    fontFamily: "Archivo, 'Arial Narrow', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "clamp(2rem, 9.5vw, 3.5rem)"
    fontWeight: 900
    lineHeight: 0.85
    letterSpacing: "-0.005em"
    fontVariation: "'wdth' 62"
  title:
    fontFamily: "Archivo, 'Arial Narrow', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 900
    lineHeight: 1.1
    letterSpacing: "0.03em"
    fontVariation: "'wdth' 75"
  label-band:
    fontFamily: "Archivo, 'Arial Narrow', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "0.14em"
    fontVariation: "'wdth' 90"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "'tnum'"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.3
rounded:
  sheet: "2px"
  bib: "6px"
spacing:
  gap: "12px"
  pad: "16px"
  pad-wide: "22px"
  section: "20px"
  section-wide: "24px"
  tabbar: "66px"
components:
  bib:
    backgroundColor: "{colors.bib}"
    textColor: "{colors.bib-ink}"
    rounded: "{rounded.bib}"
    padding: "18px 28px 22px"
  bib-band:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-brand}"
    typography: "{typography.label-band}"
    padding: "10px 28px"
  bib-band-record:
    backgroundColor: "{colors.record}"
    textColor: "{colors.on-brand}"
    typography: "{typography.label-band}"
    padding: "7px 14px"
  sheet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.sheet}"
    padding: "{spacing.pad}"
  tab-bar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink-muted}"
    height: "{spacing.tabbar}"
  tab-active:
    backgroundColor: "{colors.bib}"
    textColor: "{colors.bib-ink}"
    rounded: "{rounded.bib}"
  nav-link-active:
    backgroundColor: "{colors.text}"
    textColor: "{colors.bg}"
    rounded: "{rounded.bib}"
    padding: "10px 14px"
  toggle-active:
    backgroundColor: "{colors.text}"
    textColor: "{colors.bg}"
    padding: "9px 16px"
  badge:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.text-muted}"
    typography: "{typography.label}"
    padding: "2px 8px"
  badge-record:
    backgroundColor: "{colors.record}"
    textColor: "{colors.on-brand}"
    typography: "{typography.label}"
    padding: "2px 8px"
---

# Design System: David Zhou · Running

## Overview

**Creative North Star: "The Race Bib"**

Every headline number on the site is printed on a race bib pinned to the page: a Tyvek-white sheet with a coloured top band, a huge condensed black number, four pin holes and, on the home bib, a perforated tear-off. The bib is a real object, so it behaves like one: it stays white in both colour schemes, it casts a soft shadow, and on the home page it settles onto its pins once on load and rests a fraction of a degree off true.

Around the bibs, the page is asphalt: a cool grey ground in daylight, near-black at night. Everything that is not a bib is a square-cut flat sheet with a hairline edge, so the bibs are the only lifted, rounded, shadowed things on screen. Density is moderate; the numbers are huge and the supporting prose is short and plain.

Colour carries meaning. Electric blue is the bib band, the distance charts and links. Green, amber and red are the pace zones (easy, steady, race pace), and red also marks a record. Nothing else is coloured.

**Key Characteristics:**
- Numbers in Archivo at 62% width and 900 weight, black on Tyvek white.
- Uppercase tracked Archivo for bands, nav and sheet headings; the system sans for prose.
- Bibs lifted (6px corners, soft shadow, pin holes); sheets flat (2px corners, 1px hairline, no shadow).
- Asphalt ground that darkens at night; the bibs do not.
- Ink-black phone tab bar with a white bib chip on the active tab.

## Colors

A neutral asphalt-and-Tyvek field with one electric blue and three pace-zone signals.

### Primary
- **Electric Bib Blue** (brand / accent / chart-ink): the top band of every bib, distance marks in the calendar, weekly and monthly charts, the run route, links in sheet headings, the focus ring and caret. In dark mode the accent and chart ink lift to a lighter periwinkle (accent-dark, chart-ink-dark) for contrast on night asphalt; the band itself stays the same blue.

### Tertiary (signals)
- **Easy Green** (zone-easy): easy running in the zone stripe, zone bars and run-page km levels.
- **Steady Amber** (zone-steady): steady running; on line keys it is drawn dashed.
- **Race Red** (zone-race): race pace, drawn thicker on line keys; also the text colour of a record time.
- **Record Red** (record): the band of a new-record bib and the fill of a current-record badge, always with white text, identical in both schemes.

### Neutral
- **Asphalt** (bg / bg-dark): the page ground.
- **Sheet** (surface / surface-dark): sheet backgrounds, the toggle track.
- **Empty Bar** (surface-2): unfilled bars, the route plate, neutral badges.
- **Ink** (text, ink): body text and the phone tab bar; pure black for the tab bar at night.
- **Muted Ink** (text-muted): labels, notes, intros, axis text.
- **Hairline** (line): sheet borders, table rules, gridlines.
- **Tyvek** (bib): the bib face and the active phone tab chip.
- **Bib Ink / Bib Muted** (bib-ink, bib-muted): text printed on a bib.

### Named Rules
**The Tyvek Rule.** A bib is white in both schemes. Inside a bib, the zone colours and accent are re-declared to their light values, because the bib is always a light object.

**The Signal Rule.** Green, amber and red mean pace zones; red additionally marks a record. Do not use them for decoration, status or emphasis of anything else.

**The Blue Is Distance Rule.** Distance charts are always the brand blue; progression, fitness and heart-rate charts use the accent.

## Typography

**Display Font:** Archivo variable (wdth 62–125, wght 100–900, self-hosted), falling back to Arial Narrow then the system sans.
**Body Font:** the system sans stack (-apple-system, Segoe UI, Roboto, Helvetica Neue, Arial).

**Character:** Archivo, crushed to 62% width at 900 weight, is the bib printer's numeral: dense, black, legible from across a start corral. The system sans does the quiet explaining around it. All figures are tabular.

### Hierarchy
- **Display** (900, clamp(6rem, 34vw, 9.5rem), 11rem from 720px, 62% width): the one hero number on the home bib.
- **Bib lead** (900, clamp(4.5rem, 24vw, 7rem), 8rem from 720px): the lead number on page bibs.
- **Headline** (900, clamp(2.5rem, 12vw, 3.5rem), 0.9, 62% width, uppercase): page titles and run titles.
- **Number** (900, clamp(2rem, 9.5vw, 3.5rem), 3.25rem from 720px, 62% width): secondary bib numbers; values longer than five characters step down to clamp(1.5rem, 7vw, 3.5rem). Record times on mini bibs at clamp(2.5rem, 13vw, 3.25rem).
- **Title** (900, 1.25rem, 75% width, uppercase, 0.03em): sheet headings and section heads, with a muted label or blue link aligned to the baseline at the right.
- **Band label** (800, 0.75rem, 85–90% width, uppercase, 0.1–0.16em): bib bands, nav links, toggle labels, the caption under a lead number.
- **Body** (400, 0.9375rem, 1.45): prose; intros cap at 62ch, notes at 70ch.
- **Label** (400, 0.8125rem): captions, table heads, units, notes.

### Named Rules
**The Printed Number Rule.** Any number a stranger should read first is set in Archivo 900 at 62–75% width. Prose and table cells stay in the system sans.

## Layout

A single column inside a 1040px wrap with 16px side padding (respecting safe-area insets), 20px between sections on phones and 24px from 720px. The one breakpoint that changes structure is 720px: sheets pair into two columns, the home hero bib and the fastest-times wall sit side by side (1.1fr / 1fr), stat rows go from two to four, and the nav moves from the bottom tab bar to the header. At 960px chart grids go to three columns. Fastest times are a two-column grid of mini bibs at every width. Wide charts scroll inside their sheet, open at the newest (right) end, and fade in at the left edge.

## Elevation & Depth

A two-material hybrid. Bibs are lifted paper: a soft contact shadow and a longer falling shadow, deeper at night. Everything else is flat and separates by tone and a 1px hairline. Mini bibs in the fastest-times wall carry only the light sheet shadow, so the hero stays the most lifted thing on the page.

### Shadow Vocabulary
- **Bib** (`0 1px 1px rgb(11 11 12 / 0.12), 0 12px 28px -10px rgb(11 11 12 / 0.3)`; dark `0 1px 1px rgb(0 0 0 / 0.5), 0 14px 30px -10px rgb(0 0 0 / 0.7)`): full-size bibs.
- **Light** (`0 1px 0 rgb(11 11 12 / 0.06), 0 2px 6px rgb(11 11 12 / 0.05)`; dark `0 1px 0 rgb(0 0 0 / 0.4)`): mini bibs and the chart tooltip.

### Named Rules
**The Only Bibs Lift Rule.** Sheets never take a shadow. If it is lifted, it is a bib.

## Shapes

Bibs have die-cut 6px corners, four pin holes drawn as radial gradients (14px, 10px on mini bibs) at the corners below the band, and on the home bib a 2px dashed perforation above the tear-off. Sheets, the toggle and its track are square-cut at 2px with a 1px hairline. Bars and swatches round to 2px. A missing record is a ghost bib: transparent, a 2px dashed hairline outline, muted text. The nav chips and the focus ring take soft corners (6px and 4px).

## Components

### Bib (signature)
Tyvek face, blue band across the top with two items spread to its ends (what and who, or distance and plain-language length), then a grid of number tiles separated by faint 1px rules. With more than one value, the first is the lead and spans the full width, centred, with an uppercase band-label caption. The home hero adds the pace-zone stripe (14px, green/amber/red by share) and a tear-off with the goal and a countdown. The hero rests at -0.4deg and settles onto its pins once on load (900ms, cubic-bezier(0.16, 1, 0.3, 1), from 16px higher and -2.5deg); reduced motion skips it.

### Mini bib (fastest times)
A two-up wall of small bibs: band with event and plain distance, a centred record time, a short "how" line. A record from the last 30 days swaps the band to record red reading "New record".

### Sheets
2px corners, surface background, 1px hairline, 16px padding (22px from 720px), no shadow. Heading in the title style with a muted label or a blue "→" link at the right.

### Navigation
- **Phones:** a fixed ink tab bar (66px plus the safe area) with five icon-over-label tabs (Home, Records, Races, Training, Routes; that is the most it holds) in muted on-ink; the active tab becomes a Tyvek chip with bib ink. Icons are 22px line drawings on a 24px grid, 1.75px stroke.
- **720px and up:** header links in muted text with 18px icons; hover goes to full text; the active link inverts to text-on-background.
- A tab is also current on the pages under it (`/routes/2025/` marks Routes); Home only on itself. The current tab carries `aria-current="page"`.

### Toggle
A segmented control on a sheet-cornered track; labels in band-label style; the checked option inverts to text-on-background like the active nav link. The Routes year switcher is the same control holding links, the current year inverted and `aria-current="page"`.

### Route pictures (Routes)
- **Place picture:** every route of one place drawn together on surface-2 (2px corners), each route its own chart-ink path at 0.35 opacity and 1.5px non-scaling stroke, so often-run streets stack brighter. Framed on where most runs go (the 10th–90th percentile of each run's extent) and clipped there; labelled by dates ("Main area · 360 runs since Aug 2024"), never by city. The figure is `role="img"` with the label in its `aria-label`; the visible label is a plain paragraph (a figcaption would forbid the role). Up to three side by side from 720px; stacked on phones.
- **Route tile:** a link on surface-2 (2px corners) holding a 96px route outline in chart-ink (2px stroke), the short date in label type and the km in the condensed numeral style; three to a row on a 360px phone; hover rings it in accent. Tiles sit in one sheet per month, headed by the month with its run count as the muted label.

### Year in review
One page per year: the bib (band "Year totals"; km as the lead number, then runs and hours) and the year switcher (the toggle holding links), then Records set and Highlights paired in two columns from 720px (Records first: progress leads), then Races. Highlights is a two-up stats list, the biggest month and the longest run, each with a muted line under its number (the month, or the run's date as a link). Records set is a table with one row per distance that got faster that year: its best time in the condensed numeral style with the same source badge as the Records page (GPS effort, Race, Official), a red PR badge while it is still his record, and the date with how it got there ("faster 6 times after the first"; a first-ever time is not counted as an improvement). Each card's note says what its red means: fastest on any run (Records set) or fastest race (Races). Races reuses the Races page list. The current year's page is titled "so far".

### Badges and record marks
Neutral badges sit on surface-2 in muted text with 4px corners. A current record badge is record red with white bold text. A race result that is still his fastest race is set in race red in race lists; times in the Records tables stay in page ink, marked by the badge.

### Zone bars
Each pace zone is a lane: name and plain explanation, a 12px bar on surface-2 filled in its zone colour, the share in Archivo, the hours as a label. In forced-colors mode fills become CanvasText.

## Do's and Don'ts

### Do:
- **Do** put the number a stranger should read first on a bib, in Archivo 900 at 62% width.
- **Do** keep bibs Tyvek white in dark mode and re-declare light zone colours inside them.
- **Do** keep sheets flat and square-cut (2px, 1px hairline) so the bibs are the only lifted objects.
- **Do** colour distance in the brand blue and pace in the zone colours, with steady dashed and race thicker on line keys.
- **Do** mark a record in red only: race-red text, or a record-red band or badge with white text.
- **Do** let motion be the one settle of the hero bib, skipped under reduced motion.

### Don't:
- **Don't** use green, amber or red for anything but pace zones and records.
- **Don't** give a sheet a shadow or the 6px bib corner.
- **Don't** tint a bib for dark mode or print a bib band in any colour but brand blue or record red.
- **Don't** set prose or table cells in condensed Archivo.
- **Don't** mark a record with the blue accent.

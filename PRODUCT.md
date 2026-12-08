# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary: David himself.** It is his own training log and motivation, opened on his phone, usually shortly after a run has synced, to see where the numbers stand now.
- **Secondary:** anyone who taps the link in his Instagram or Strava bio, usually not a runner. Every page has to make sense to them without running jargon (redesign, 2026-12-07).

## Product Purpose
A personal running site that updates itself from a COROS watch, with no manual input after a run. It shows two things, **progress over time (PRs)** and **consistency**. Progress leads: the takeaway after ten seconds should be "fast, and getting faster". Success means David checks it after runs because it tells him something his watch app doesn't: his PR history and trend, in one place, always current.

## Positioning
- **It updates itself:** an hourly sync from COROS, with full history back to 2024 (Strava export plus COROS).
- **Every number is computed here, from the raw FIT files:** best efforts, PR progression, race detection, Riegel equivalence, streaks. None of it is a COROS or Strava estimate.
- **Two kinds of PR:** races-only PRs and all-effort PRs are kept apart. Official results, such as the 1500 m on the track, can be added by hand.

## Operating Context
- **The hourly GitHub Actions sync:**
  - commits new runs to `data/runs/`;
  - the static site rebuilds after each sync that saved a run, and daily at 06:17 UTC.
- **Manual edits:** a hand-edited `data/overrides.json` (official PRs, races to add or remove, hidden runs, an upcoming race) goes live within minutes of a push.
- **How it's opened:** mostly on a phone, often minutes after finishing a run.

## Capabilities and Constraints
- **Hosting:**
  - static Astro site on GitHub Pages under `/running-portfolio/`;
  - no server and no database; the one running cost is Claude reading a pasted training plan (a few cents each, paid from his Anthropic API key), done by the `plan` GitHub Actions workflow (2026-12-08, the user's choice);
  - light interaction only (hover and tap tooltips, toggles); total client JS stays small (≤ 10 KB in the shell; Home ≤ 20 KB).
- **Theme:** light and dark follow the OS setting. There is no manual toggle in v1.
- **Privacy and requests:**
  - no third-party requests (self-hosted fonts, no analytics, no font or CDN loads), with one exception: `/plan/` (not indexed) calls `api.github.com` with his own token, kept in his browser, only when he presses a button to add or remove a week;
  - `/routes` has no exception either: places are static pictures drawn at build time, with no street map, tiles or JS (D26, the user's choice, 2026-12-08).
- **COROS terms:**
  - footer text "Data from my COROS watch", plain text, with no COROS logo;
  - non-commercial: no ads, no sponsorships.
- **Routes:** routes are shown in full, including starts and ends near home (an accepted decision). Runs listed in `hidden` never appear anywhere.
- **Time:** "today", streaks and relative times are computed in America/Toronto (`TZ_HOME`), so every visitor sees the same answer.
- **Pages:** Home, Records (`/prs/`), Races, Training, Routes (`/routes/` for the current year, `/routes/<YYYY>/` for past years), Year in review (`/year/<YYYY>/`, the current year titled "so far") and a page per run. The nav is a bottom tab bar on phones (at most 5 tabs, now full) and a top bar from 720 px; Year in review has no tab and is reached from the "Year in review" line at the foot of Home.
- **Training (2026-12-08):** a month calendar (`/training/`, other months at `/training/<YYYY-MM>/`) of his coach's plan beside the runs he did: each day shows only a label (Easy run, Threshold, Interval, Race, Rest) and whether it was done or missed; hovering or tapping shows the steps in English, the coach's French line and a link to the run. He adds a plan by pasting the coach's text into `/plan/`; Claude reads it into `data/plans/<monday>.json`, checked by `lib/plan.ts`, and pasting a week again replaces it.

## Brand Commitments
- **Name:** the header shows "David Zhou".
- **Visual standard (third redesign, 2026-12-08, replacing Race Bib):** the craft level of Stripe and Mercury dashboards, as the user asked ("an actual professional UI similar to billion dollar businesses like stripe, vercel, mercury, linear"; then "Stripe / Mercury"). A ledger: cool off-white ground, white cards with a hairline and a soft shadow, slate-navy ink, one indigo accent (links, the active tab, distance charts, records), Inter self-hosted with tabular figures, light and dark following the OS. Zone colours mean pace only: teal easy, amber steady, rose race pace. No themed costume (bibs, tracks) and none of any company's branding.
- **Voice:** plain language for non-runners. Say "half marathon", "fastest stretch of a longer run", "personal record"; when a runner's term is needed (PR, pace /km), explain it once in a short sentence. Third person in page copy. Records and milestones may be celebrated ("New record"), always with the true number beside the words (loosened 2026-12-08).

## Evidence on Hand
- **Runs:** 724 runs from 2024-01 to now, in `data/runs/<year>/*.json`, with splits, best efforts, HR and pace series, and the encoded route.
- **Current all-effort PRs** (since M10 a race's own distance counts its race time, not the GPS stretch inside it):
  - 5k: 16:34 (race)
  - 10k: 37:09 (GPS effort, a 10 km stretch inside the 2025 Montreal half)
  - HM: 1:19:28 (race)
- **Races-only PRs:**
  - 5k: 16:34
  - 10k: 37:14 (official, Jean Drapeau)
  - HM: 1:19:28
- **Next race:** BMO Vancouver Half Marathon, 2 May 2027, goal 1:16:00.
- **Official PRs:** 1500 m, 4:22 (2026-12-05) and 4:40.51 earlier.
- **Known data quirks:** the 1k all-effort "PR" (2:44) is a suspected GPS glitch, and the marathon-distance figure comes from a long run with stops. Neither may be presented as a real performance.
- **Missing, and not to be invented:** no photos, and no race-result links beyond the overrides. The bio is the one line on Home (M8).

## Product Principles
1. **Progress leads.** The PR history and its trend are the headline; consistency is the supporting evidence.
2. **Numbers are the content.** Times and distances get the visual weight; the chrome stays out of their way.
3. **Only true numbers.** Everything shown is computed from recorded data or a stated official result. Nothing is estimated or embellished.
4. **Current without effort.** Nothing on the site should ever need a manual update to stay true.

## Accessibility & Inclusion
WCAG 2.2 AA contrast in both themes, tested in CI against the colour tokens. The site has to work at a 360 px width, and tooltips must also work on tap.

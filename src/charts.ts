// Build-time charts (design §5.1): Observable Plot rendered to SVG strings through jsdom; nothing ships to the browser.
// Ink only (DESIGN.md "One Accent, One Job"): marks use currentColor, and CSS on .chart sets the colours per theme.
import * as Plot from '@observablehq/plot';
import { JSDOM } from 'jsdom';
import type { Day } from '../lib/home.ts';
import type { Effort } from '../lib/workouts.ts';
import { splitKm, type Split } from '../lib/efforts.ts';
import { isRunning, monthsBetween, zoneOf } from '../lib/training.ts';
import { SOURCE, delta, time } from './format.ts';

const { document } = new JSDOM('').window;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STYLE = { background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--step--1)', maxWidth: 'none', overflow: 'visible' };
const dateLabel = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
const km1 = (km: number) => km.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Opacity steps for a day's distance; a rest day still shows as a faint cell.
// Every running step is at least 3:1 against the card in both themes (WCAG 1.4.11); a rest day is only a faint slot.
// The calendar is shaded by how hard each day was (its hardest run), not by distance.
export const LEVELS = [
  { key: 'rest', label: 'Rest', opacity: 0.07 },
  { key: 'easy', label: 'Easy', opacity: 0.32 },
  { key: 'threshold', label: 'Threshold', opacity: 0.58 },
  { key: 'interval', label: 'Interval', opacity: 0.8 },
  { key: 'race', label: 'Race', opacity: 1 },
] as const;
const dayKm = (km: number) => (km >= 0.05 ? `${km1(km)} km` : km > 0 ? '<0.1 km' : 'rest');

const CELL = 16; // 53 weeks fill the desktop card (896 px); narrower screens scroll

export function heatmap(cal: { weeks: Day[][]; months: { col: number; label: string }[] }, effort: Record<string, Effort>): string {
  const level = (date: string) => LEVELS.find((l) => l.key === (effort[date] ?? 'rest'))!;
  const cells = cal.weeks.flatMap((col, c) => col.flatMap((d, r) => (d ? [{ c, r, ...d, level: level(d.date) }] : [])));
  const months = new Map(cal.months.map((m) => [m.col, m.label]));
  return Plot.plot({
    document,
    width: 53 * CELL + 36,
    height: 7 * CELL + 24,
    marginTop: 20,
    marginLeft: 36,
    marginRight: 0,
    marginBottom: 4,
    style: STYLE,
    x: { type: 'band', domain: cal.weeks.map((_, i) => i), axis: 'top', ticks: [...months.keys()], tickFormat: (c: number) => months.get(c) ?? '', tickSize: 0, label: null },
    y: { type: 'band', domain: [0, 1, 2, 3, 4, 5, 6], ticks: [0, 2, 4], tickFormat: (r: number) => ['Mon', '', 'Wed', '', 'Fri', '', ''][r], tickSize: 0, label: null },
    marks: [
      Plot.cell(cells, {
        x: 'c',
        y: 'r',
        fill: 'currentColor',
        fillOpacity: (d: { level: { opacity: number } }) => d.level.opacity,
        inset: 1,
        rx: 2,
        title: (d: { date: string; km: number; level: { key: string; label: string } }) => `${dateLabel(d.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(',', '')} · ${d.level.key === 'rest' ? 'rest' : `${d.level.label.toLowerCase()} · ${dayKm(d.km)}`}`,
      }),
    ],
  }).outerHTML;
}

type Week = { monday: string; km: number; avg4: number };

// The last week is the current, unfinished one: its bar shows the distance so far, and the 4-week line stops before it.
export function weeklyBars(weeks: Week[]): string {
  const ticks = weeks.filter((w, i) => i > 0 && w.monday.slice(5, 7) !== weeks[i - 1]!.monday.slice(5, 7)).map((w) => w.monday); // first week of each month
  const top = Math.max(...weeks.map((w) => Math.max(w.km, w.avg4)));
  const last = weeks.length - 1;
  const title = (w: Week, i: number) =>
    i === last
      ? `This week so far · ${km1(w.km)} km`
      : `Week of ${dateLabel(w.monday, { day: 'numeric', month: 'short', year: 'numeric' })} · ${km1(w.km)} km · 4-wk avg ${km1(w.avg4)} km`;
  return Plot.plot({
    document,
    width: weeks.length * 16 + 40,
    height: 180,
    marginLeft: 4,
    marginRight: 36, // the y axis sits on the right, so phones (which open the chart at its newest end) see the scale
    marginBottom: 22,
    style: STYLE,
    x: { type: 'band', ticks, tickFormat: (d: string) => MONTHS[+d.slice(5, 7) - 1], tickSize: 0, label: null, padding: 0.25 },
    y: { axis: 'right', grid: true, label: 'km', ticks: 4, tickSize: 0 },
    marks: [
      Plot.barY(weeks.slice(0, -1), { x: 'monday', y: 'km', fill: 'currentColor', fillOpacity: 0.55, ariaHidden: true }),
      Plot.barY(weeks.slice(-1), { x: 'monday', y: 'km', fill: 'currentColor', fillOpacity: 0.25, ariaHidden: true }), // in progress
      Plot.lineY(weeks.slice(0, -1), { x: 'monday', y: 'avg4', stroke: 'currentColor', strokeWidth: 5, className: 'avg-halo', ariaHidden: true }),
      Plot.lineY(weeks.slice(0, -1), { x: 'monday', y: 'avg4', stroke: 'currentColor', strokeWidth: 2, className: 'avg', ariaHidden: true }),
      // Full-height transparent hit areas carry the titles, so a short or empty week can still be hovered or tapped.
      Plot.barY(weeks, { x: 'monday', y: () => top, fill: 'currentColor', fillOpacity: 0, title }),
    ],
  }).outerHTML;
}

// An axis on whole units (by default clock units, 10 s … 30 min), at most five ticks, so it reads 16:00 / 18:00, never 16:40 / 20:00.
function clockTicks(lo: number, hi: number, units = [10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600]) {
  const step = units.find((u) => Math.ceil(hi / u) - Math.floor(lo / u) <= 4) ?? units.at(-1)!;
  const y0 = Math.floor(lo / step) * step;
  const y1 = Math.max(Math.ceil(hi / step) * step, y0 + step);
  return { y0, y1, ticks: Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step) };
}

const date = (d: string) => new Date(`${d}T12:00:00Z`);


// ---- Run page (M10): pace and heart rate over the run's elapsed time, drawn at the phone card's width like progression().
const RUN_W = 296;
const RUN_H = 170;
const quantile = (sorted: number[], f: number) => sorted[Math.round(f * (sorted.length - 1))]!;

function runFrame(end: number, y: Record<string, unknown>, marks: Plot.Markish[], marginLeft = 44): string {
  const { ticks } = clockTicks(0, end, [60, 120, 300, 600, 900, 1200, 1800, 3600, 7200]);
  return Plot.plot({
    document,
    width: RUN_W,
    height: RUN_H,
    marginLeft,
    marginRight: 10,
    marginTop: 26,
    marginBottom: 22,
    style: { ...STYLE, maxWidth: '100%' },
    x: { domain: [0, end], ticks: ticks.filter((t) => t <= end), tickFormat: time, tickSize: 0, label: null },
    y: { grid: true, tickSize: 0, labelAnchor: 'top', ...y },
    marks,
  }).outerHTML;
}

// Pace: the 30 s series as a faint line (stops leave gaps), each split's average as a bold level, and one transparent
// band per split carrying its tooltip.

export function paceChart(series: [number, number][], splits: Split[], hmPace: number | null = null): string {
  // A median of three neighbours takes out single-bucket GPS spikes; a bucket that isn't running stays a gap.
  const raw = series.map(([, p]) => (isRunning(p) ? p : NaN));
  const line = series.map(([t], i) => {
    const near = [raw[i - 1], raw[i], raw[i + 1]].filter((p): p is number => p !== undefined && !Number.isNaN(p)).sort((a, b) => a - b);
    return [t, Number.isNaN(raw[i]!) ? NaN : near[Math.floor((near.length - 1) / 2)]!] as [number, number];
  });
  const moving = line.map(([, p]) => p).filter((p) => !Number.isNaN(p)).sort((a, b) => a - b);
  let t = 0;
  let full = 0;
  const bands = splits.map((sp) => {
    const a = t;
    t += sp.s;
    const label = sp.km >= 1 ? `Km ${++full}` : `Last ${sp.km.toFixed(2)} km`;
    const p = sp.s / splitKm(sp);
    const zone = hmPace === null ? null : zoneOf(Math.round(p), hmPace);
    const word = zone && { race: 'race pace', tempo: 'steady', easy: 'easy' }[zone];
    return { a, b: t, p, zone, title: [label, `${time(p)} /km`, word, sp.hr ? `${sp.hr} bpm` : ''].filter(Boolean).join(' · ') };
  });
  // The range is the smoothed line's 2nd–98th percentile and the km averages, at most 2 min slower than its median:
  // walking recoveries and a km with a stop in it are clipped (each band's tooltip still gives the true pace).
  const vals = moving.length ? moving : [300];
  const cap = quantile(vals, 0.5) + 120;
  const sp = bands.map((b) => b.p).filter((p) => isRunning(p) && p <= cap);
  const lo = Math.min(quantile(vals, 0.02), ...sp);
  const hi = Math.min(Math.max(quantile(vals, 0.98), ...sp), cap);
  const { y0: floor, y1, ticks: all } = clockTicks(lo, hi, [10, 15, 30, 60, 120, 300, 600]);
  const y0 = Math.max(floor, Math.floor(lo / 30) * 30); // a coarse step must not stretch the axis up to 0:00 /km
  const ticks = all.filter((v) => v >= y0);
  const end = Math.max(series.at(-1)?.[0] ?? 0, t);
  return runFrame(end, { reverse: true, domain: [y0, y1], ticks, tickFormat: time, label: '/km, faster ↑' }, [
    Plot.line(line, { x: '0', y: '1', stroke: 'currentColor', strokeOpacity: 0.45, strokeWidth: 1.25, clip: true, ariaHidden: true }),
    ...(hmPace === null
      ? [Plot.ruleY(bands, { x1: 'a', x2: 'b', y: 'p', stroke: 'currentColor', strokeWidth: 2.5, clip: true, ariaHidden: true })]
      : (['easy', 'tempo', 'race'] as const).map((z) =>
          Plot.ruleY(bands.filter((b) => b.zone === z), { x1: 'a', x2: 'b', y: 'p', stroke: `var(--zone-${z === 'tempo' ? 'steady' : z})`, strokeWidth: z === 'race' ? 4 : 3, strokeDasharray: z === 'tempo' ? '5 3' : undefined, clip: true, ariaHidden: true }),
        )),
    Plot.rect(bands, { x1: 'a', x2: 'b', y1: y0, y2: y1, fill: 'currentColor', fillOpacity: 0, title: 'title' }),
  ]);
}

export function hrChart(series: [number, number][]): string {
  const hr = series.map(([, h]) => h).sort((a, b) => a - b);
  const { y0, y1, ticks } = clockTicks(quantile(hr, 0.01), quantile(hr, 1), [10, 20, 30, 40]);
  return runFrame(series.at(-1)![0], { domain: [y0, y1], ticks, label: 'bpm', labelArrow: 'none' }, [
    Plot.line(series, { x: '0', y: '1', stroke: 'currentColor', strokeWidth: 1.5, clip: true, ariaHidden: true }),
  ], 36);
}

// ---- Training (M11) ----
type Month = { month: string; km: number; runs: number };
const monthName = (month: string, year = true) => dateLabel(`${month}-15`, year ? { month: 'short', year: 'numeric' } : { month: 'short' });

// Distance per month, every month since the first run; the current month is "so far". Same grammar as weeklyBars.
export function monthlyBars(months: Month[]): string {
  const last = months.length - 1;
  const ticks = months.filter((m) => /-(01|04|07|10)$/.test(m.month)).map((m) => m.month); // quarters; Jan and Jul carry the year
  const top = Math.max(...months.map((m) => m.km), 1);
  const title = (m: Month, i: number) => `${monthName(m.month)}${i === last ? ' so far' : ''} · ${km1(m.km)} km · ${m.runs} ${m.runs === 1 ? 'run' : 'runs'}`;
  return Plot.plot({
    document,
    width: Math.max(months.length * 22 + 40, 896), // fills the desktop card; phones scroll, opening at the newest month
    height: 180,
    marginLeft: 4,
    marginRight: 40,
    marginBottom: 22,
    style: STYLE,
    x: { type: 'band', domain: months.map((m) => m.month), ticks, tickFormat: (m: string) => monthName(m, /-0[17]$/.test(m)), tickSize: 0, label: null, padding: 0.25 },
    y: { axis: 'right', grid: true, label: 'km', ticks: 4, tickSize: 0 },
    marks: [
      Plot.barY(months.slice(0, -1), { x: 'month', y: 'km', fill: 'currentColor', fillOpacity: 0.55, ariaHidden: true }),
      Plot.barY(months.slice(-1), { x: 'month', y: 'km', fill: 'currentColor', fillOpacity: 0.25, ariaHidden: true }), // in progress
      Plot.barY(months, { x: 'month', y: () => top, fill: 'currentColor', fillOpacity: 0, title }),
    ],
  }).outerHTML;
}

type TrendPoint = { month: string; pace_s: number; runs: number };

// Monthly median pace at a fixed heart rate, faster at the top; a month without enough runs is a gap in the line.
export function paceTrend(points: TrendPoint[]): string {
  const at = (month: string) => date(`${month}-15`);
  const byMonth = new Map(points.map((p) => [p.month, p]));
  const line = monthsBetween(points[0]!.month, points.at(-1)!.month).map((month) => ({ d: at(month), p: byMonth.get(month)?.pace_s ?? NaN }));
  const ps = points.map((p) => p.pace_s);
  const { y0, y1, ticks } = clockTicks(Math.min(...ps), Math.max(...ps), [5, 10, 15, 30, 60]);
  const title = (p: TrendPoint) => `${monthName(p.month)} · ${time(p.pace_s)} /km · ${p.runs} runs`;
  return Plot.plot({
    document,
    width: 296,
    height: 170,
    marginLeft: 40,
    marginRight: 10,
    marginTop: 26,
    marginBottom: 22,
    style: { ...STYLE, maxWidth: '100%' },
    x: { type: 'utc', domain: [at(points[0]!.month), at(points.at(-1)!.month)], ticks: 4, tickSize: 0, label: null, inset: 6 },
    y: { reverse: true, domain: [y0, y1], grid: true, ticks, tickSize: 0, tickFormat: time, label: '/km, faster ↑', labelAnchor: 'top' },
    marks: [
      Plot.line(line, { x: 'd', y: 'p', stroke: 'currentColor', strokeWidth: 2, ariaHidden: true }),
      Plot.dot(points, { x: (p: TrendPoint) => at(p.month), y: 'pace_s', r: 3, fill: 'currentColor', stroke: 'var(--surface)', strokeWidth: 1.5, ariaHidden: true }),
      // One Voronoi cell per month carries its tooltip, so neighbouring months never steal each other's tap.
      Plot.voronoi(points, { x: (p: TrendPoint) => at(p.month), y: 'pace_s', fill: 'currentColor', fillOpacity: 0, stroke: 'none', title }),
    ],
  }).outerHTML;
}

// Home's overview curve: cumulative km this year (a line over a soft wash) against last year's (dashed), on a 365 × 100
// box that stretches to its card (preserveAspectRatio none, strokes that don't scale). Month labels are HTML, outside it.
// Weekly transparent columns carry the titles, so hover and tap read both years at that week.
export function ytdCurve(y: { year: string; now: number[]; prev: number[] }): string {
  const W = 365;
  const H = 100;
  const top = Math.max(y.now.at(-1) ?? 0, y.prev.at(-1) ?? 0, 1) * 1.08;
  const pt = (v: number, i: number) => `${i} ${(H - (v / top) * H).toFixed(2)}`;
  const line = (vs: number[]) => (vs.length ? `M${vs.map(pt).join('L')}` : '');
  const prevYear = String(+y.year - 1);
  const dayOf = (i: number, yr: string) => dateLabel(new Date(Date.UTC(+yr, 0, 1 + i)).toISOString().slice(0, 10), { day: 'numeric', month: 'short' });
  const kmOf = (v: number | undefined) => `${Math.round(v ?? 0).toLocaleString('en-US')} km`;
  const hits: string[] = [];
  for (let i = 0; i < W; i += 7) {
    const j = Math.min(i + 6, W - 1, y.now.length > i ? y.now.length - 1 : W - 1);
    const t = y.now.length > i ? `To ${dayOf(j, y.year)} · ${y.year}: ${kmOf(y.now[j])} · ${prevYear}: ${kmOf(y.prev[j])}` : `To ${dayOf(j, prevYear)} ${prevYear}: ${kmOf(y.prev[j])}`;
    hits.push(`<rect x="${i}" y="0" width="7" height="${H}" fill="currentColor" fill-opacity="0"><title>${t}</title></rect>`);
  }
  const now = line(y.now);
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="false" role="img" aria-label="Kilometres so far this year against last year">
<defs><linearGradient id="ytd-wash" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity="0.18"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
<path class="grid" d="M0 25H${W}M0 50H${W}M0 75H${W}"/>
<path class="prev" d="${line(y.prev)}"/>
${now && `<path class="wash" d="${now}L${y.now.length - 1} ${H}L0 ${H}Z" fill="url(#ytd-wash)"/><path class="now" pathLength="1" d="${now}"/>`}
${hits.join('')}
</svg>`;
}

// ---- Records (2026-12-08): a record's progression as a step line, one evenly spaced slot per record (not to scale in
// time, his choice), so two or three records still fill the card. The line is an SVG stretched to the card's width
// (non-scaling strokes); the dots and their labels are HTML placed by percentage, so text never stretches.
type ProgStep = { date: string; time_s: number; source: keyof typeof SOURCE };

export function progressionSteps(steps: ProgStep[], label: string): string {
  const n = steps.length;
  const xs = steps.map((_, i) => (n === 1 ? 50 : 14 + (i * 72) / (n - 1)));
  const ts = steps.map((s) => s.time_s);
  const lo = Math.min(...ts);
  const span = Math.max(...ts) - lo;
  const ys = ts.map((t) => (span ? 40 + ((t - lo) / span) * 40 : 60)); // faster is higher: the record sits at 40 %, the slowest at 80 %
  const d = `M0 ${ys[0]!.toFixed(1)}` + xs.map((x, i) => `H${x.toFixed(1)}V${ys[i]!.toFixed(1)}`).join('') + 'H100';
  const month = (date: string) => dateLabel(date, { month: 'short', year: 'numeric' });
  const points = steps
    .map((s, i) => {
      const title = [time(s.time_s), dateLabel(s.date, { day: 'numeric', month: 'short', year: 'numeric' }), SOURCE[s.source]].join(' · ');
      return `<li${i === n - 1 ? ' class="now"' : ''} style="left:${xs[i]!.toFixed(1)}%;top:${ys[i]!.toFixed(1)}%" title="${title}"><span class="pt-time">${time(s.time_s)}</span><span class="pt-date">${month(s.date)}</span></li>`;
    })
    .join('');
  return `<figure class="chart prog" role="img" aria-label="${label} record progression: ${steps.map((s) => `${time(s.time_s)} in ${month(s.date)}`).join(', ')}">
<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="step" d="${d}"/></svg>
<ol aria-hidden="true">${points}</ol>
</figure>`;
}

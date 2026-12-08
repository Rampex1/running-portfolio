// Build-time charts (design §5.1): Observable Plot rendered to SVG strings through jsdom; nothing ships to the browser.
// Ink only (DESIGN.md "One Accent, One Job"): marks use currentColor, and CSS on .chart sets the colours per theme.
import * as Plot from '@observablehq/plot';
import { JSDOM } from 'jsdom';
import type { Day } from '../lib/home.ts';
import { SOURCE, delta, time } from './format.ts';

const { document } = new JSDOM('').window;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STYLE = { background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--step--1)', maxWidth: 'none', overflow: 'visible' };
const dateLabel = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
const km1 = (km: number) => km.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Opacity steps for a day's distance; a rest day still shows as a faint cell.
// Every running step is at least 3:1 against the card in both themes (WCAG 1.4.11); a rest day is only a faint slot.
export const LEVELS = [
  { min: 0, opacity: 0.07 },
  { min: 0.01, opacity: 0.5 },
  { min: 6, opacity: 0.65 },
  { min: 10, opacity: 0.82 },
  { min: 16, opacity: 1 },
];
const dayKm = (km: number) => (km >= 0.05 ? `${km1(km)} km` : km > 0 ? '<0.1 km' : 'rest');
const opacityOf = (km: number) => LEVELS.filter((l) => km >= l.min).at(-1)!.opacity;

const CELL = 16; // 53 weeks fill the desktop card (896 px); narrower screens scroll

export function heatmap(cal: { weeks: Day[][]; months: { col: number; label: string }[] }): string {
  const cells = cal.weeks.flatMap((col, c) => col.flatMap((d, r) => (d ? [{ c, r, ...d }] : [])));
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
        fillOpacity: (d: { km: number }) => opacityOf(d.km),
        inset: 1,
        rx: 2,
        title: (d: { date: string; km: number }) => `${dateLabel(d.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(',', '')} · ${dayKm(d.km)}`,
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
      Plot.barY(weeks, { x: 'monday', y: 'km', fill: 'currentColor', fillOpacity: 0.55, ariaHidden: true }),
      Plot.lineY(weeks.slice(0, -1), { x: 'monday', y: 'avg4', stroke: 'currentColor', strokeWidth: 5, className: 'avg-halo', ariaHidden: true }),
      Plot.lineY(weeks.slice(0, -1), { x: 'monday', y: 'avg4', stroke: 'currentColor', strokeWidth: 2, className: 'avg', ariaHidden: true }),
      // Full-height transparent hit areas carry the titles, so a short or empty week can still be hovered or tapped.
      Plot.barY(weeks, { x: 'monday', y: () => top, fill: 'currentColor', fillOpacity: 0, title }),
    ],
  }).outerHTML;
}

type ProgStep = { date: string; time_s: number; source: 'effort' | 'race' | 'official'; delta_s: number | null };
const date = (d: string) => new Date(`${d}T12:00:00Z`);

// One distance's PR history as a step line, faster at the top, held level from the last PR to today.
export function progression(steps: ProgStep[], opts: { from: string; today: string }): string {
  const line = [...steps.map((s) => ({ d: date(s.date), t: s.time_s })), { d: date(opts.today), t: steps.at(-1)!.time_s }];
  const title = (s: ProgStep) => [time(s.time_s), dateLabel(s.date, { day: 'numeric', month: 'short', year: 'numeric' }), SOURCE[s.source], delta(s.delta_s)].filter(Boolean).join(' · ');
  const ts = steps.map((s) => s.time_s);
  const [lo, hi] = [Math.min(...ts), Math.max(...ts)];
  // Ticks on whole clock units (10 s … 30 min), at most five, so an axis reads 16:00 / 18:00, never 16:40 / 20:00.
  const step = [10, 15, 30, 60, 120, 300, 600, 900, 1800].find((u) => Math.ceil(hi / u) - Math.floor(lo / u) <= 4) ?? 3600;
  const y0 = Math.floor(lo / step) * step;
  const y1 = Math.max(Math.ceil(hi / step) * step, y0 + step);
  return Plot.plot({
    document,
    width: 296, // the phone card's inner width: drawn 1:1 there and never scaled up (CSS max-width), so text stays at --step--1
    height: 160,
    marginLeft: y1 >= 3600 ? 56 : 44,
    marginRight: 10,
    marginTop: 26,
    marginBottom: 22,
    style: { ...STYLE, maxWidth: '100%' }, // shrinks in a narrow card, never grows
    x: { type: 'utc', domain: [date(opts.from), date(opts.today)], ticks: 4, tickSize: 0, label: null },
    y: { reverse: true, domain: [y0, y1], grid: true, ticks: Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step), tickSize: 0, tickFormat: time, label: 'faster ↑', labelAnchor: 'top' },
    marks: [
      Plot.line(line, { x: 'd', y: 't', curve: 'step-after', stroke: 'currentColor', strokeWidth: 2, ariaHidden: true }),
      Plot.dot(steps, { x: (s: ProgStep) => date(s.date), y: 'time_s', r: 3.5, fill: 'currentColor', stroke: 'var(--surface)', strokeWidth: 1.5, ariaHidden: true }),
      Plot.dot(steps, { x: (s: ProgStep) => date(s.date), y: 'time_s', r: 12, fill: 'currentColor', fillOpacity: 0, title }),
    ],
  }).outerHTML;
}

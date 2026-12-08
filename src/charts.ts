// Build-time charts (design §5.1): Observable Plot rendered to SVG strings through jsdom; nothing ships to the browser.
// Ink only (DESIGN.md "One Accent, One Job"): marks use currentColor, and CSS on .chart sets the colours per theme.
import * as Plot from '@observablehq/plot';
import { JSDOM } from 'jsdom';
import type { Day } from '../lib/home.ts';

const { document } = new JSDOM('').window;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STYLE = { background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--step--1)', maxWidth: 'none', overflow: 'visible' };
const dateLabel = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
const km1 = (km: number) => km.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Opacity steps for a day's distance; a rest day still shows as a faint cell.
export const LEVELS = [
  { min: 0, opacity: 0.07 },
  { min: 0.01, opacity: 0.25 },
  { min: 6, opacity: 0.45 },
  { min: 10, opacity: 0.7 },
  { min: 16, opacity: 1 },
];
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
        title: (d: { date: string; km: number }) => `${dateLabel(d.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · ${d.km ? `${km1(d.km)} km` : 'rest'}`,
      }),
    ],
  }).outerHTML;
}

export function weeklyBars(weeks: { monday: string; km: number; avg4: number }[]): string {
  const ticks = weeks.filter((w, i) => i > 0 && w.monday.slice(5, 7) !== weeks[i - 1]!.monday.slice(5, 7)).map((w) => w.monday); // first week of each month
  return Plot.plot({
    document,
    width: weeks.length * 16 + 64,
    height: 180,
    marginLeft: 36,
    marginRight: 4,
    marginBottom: 22,
    style: STYLE,
    x: { type: 'band', ticks, tickFormat: (d: string) => MONTHS[+d.slice(5, 7) - 1], tickSize: 0, label: null, padding: 0.25 },
    y: { grid: true, label: 'km', ticks: 4, tickSize: 0 },
    marks: [
      Plot.barY(weeks, {
        x: 'monday',
        y: 'km',
        fill: 'currentColor',
        fillOpacity: 0.32,
        title: (w: { monday: string; km: number; avg4: number }) =>
          `Week of ${dateLabel(w.monday, { day: 'numeric', month: 'short', year: 'numeric' })} · ${km1(w.km)} km · 4-wk avg ${km1(w.avg4)} km`,
      }),
      Plot.lineY(weeks, { x: 'monday', y: 'avg4', stroke: 'currentColor', strokeWidth: 2, className: 'avg', ariaHidden: true }),
    ],
  }).outerHTML;
}

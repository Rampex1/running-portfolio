// M8 Home helpers (lib/home.ts): the 53-week heatmap calendar, the 52-week mileage series and the last-run route shape.
// Pure functions, so every expected value here is hand-computed. Coordinates are synthetic (near 10°N 20°E).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendar, routeShape, weekly } from '../lib/home.ts';
import { isoWeek } from '../lib/derive.ts';
import { encode } from '../lib/polyline.ts';

const DAY = 864e5;
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 Sunday … 1 Monday
const close = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---------- calendar ----------

test('calendar has 53 columns of 7 days', () => {
  const { weeks } = calendar({}, '2026-12-07');
  assert.equal(weeks.length, 53);
  for (const col of weeks) assert.equal(col.length, 7);
});

test('calendar columns are Monday-first and dates run consecutively across columns', () => {
  const { weeks } = calendar({}, '2026-12-07');
  const first = weeks[0]![0]!;
  assert.ok(first);
  assert.equal(weekday(first.date), 1);
  weeks.flat().forEach((d, i) => {
    if (d) assert.equal(d.date, addDays(first.date, i), `cell ${i}`);
  });
});

test('calendar on a Monday: the last column holds today then six nulls', () => {
  const last = calendar({}, '2026-12-07').weeks.at(-1)!;
  assert.equal(last[0]?.date, '2026-12-07');
  assert.deepEqual(last.slice(1), [null, null, null, null, null, null]);
});

test('calendar on a Monday: the first column starts 52 weeks earlier, on 2025-12-08', () => {
  assert.equal(calendar({}, '2026-12-07').weeks[0]![0]?.date, '2025-12-08');
});

test('calendar has no null before today: every day from the first Monday up to today is present', () => {
  const cells = calendar({}, '2026-12-07').weeks.flat();
  const present = cells.filter((d) => d !== null);
  assert.equal(present.length, 52 * 7 + 1);
  assert.equal(present.at(-1)!.date, '2026-12-07');
});

test('calendar on a Sunday: the last column is full and ends on today', () => {
  const { weeks } = calendar({}, '2026-12-13');
  const last = weeks.at(-1)!;
  assert.ok(last.every((d) => d !== null));
  assert.equal(last[0]!.date, '2026-12-07');
  assert.equal(last[6]!.date, '2026-12-13');
  assert.equal(weeks.length, 53);
});

test('calendar km sums the in-window days only, ignores the day before the window and gives 0 for a rest day', () => {
  const byDay = {
    '2025-12-07': { distance_m: 9000 }, // the Sunday just before the first Monday
    '2025-12-08': { distance_m: 3000 },
    '2026-03-04': { distance_m: 5000 },
    '2026-06-15': { distance_m: 12345 },
    '2026-12-07': { distance_m: 8000 },
  };
  const cells = calendar(byDay, '2026-12-07').weeks.flat().filter((d) => d !== null);
  close(cells.reduce((n, d) => n + d.km, 0), 28.345);
  assert.ok(!cells.some((d) => d.date === '2025-12-07'));
  const find = (date: string) => cells.find((d) => d.date === date)!;
  assert.equal(find('2026-03-04').km, 5);
  close(find('2026-06-15').km, 12.345);
  assert.equal(find('2026-03-05').km, 0);
});

test('calendar ignores days after today', () => {
  const cells = calendar({ '2026-12-08': { distance_m: 5000 } }, '2026-12-07').weeks.flat();
  assert.equal(cells.reduce((n, d) => n + (d?.km ?? 0), 0), 0);
});

test('calendar month labels: Jan sits in the column that contains 2026-01-01', () => {
  const { weeks, months } = calendar({}, '2026-12-07');
  const col = weeks.findIndex((w) => w.some((d) => d?.date === '2026-01-01'));
  assert.ok(col > 0);
  assert.equal(months.find((m) => m.label === 'Jan')?.col, col);
});

test('calendar month labels are distinct, in calendar order, at most 13, one per 1st in the window', () => {
  const { weeks, months } = calendar({}, '2026-12-07');
  assert.ok(months.length <= 13);
  assert.equal(new Set(months.map((m) => m.label)).size, months.length);
  assert.deepEqual(months.map((m) => m.label), MONTHS); // 2026-01-01 … 2026-12-01 fall in 2025-12-08 … 2026-12-07
  for (let i = 1; i < months.length; i++) assert.ok(months[i]!.col > months[i - 1]!.col, 'columns ascend');
  for (const m of months) {
    const first = `2026-${String(MONTHS.indexOf(m.label) + 1).padStart(2, '0')}-01`;
    assert.ok(weeks[m.col]!.some((d) => d?.date === first), `${m.label} col ${m.col}`);
  }
});

test('calendar month labels across a year boundary keep calendar order (Dec before Jan)', () => {
  const { months } = calendar({}, '2027-03-10');
  const labels = months.map((m) => m.label);
  assert.ok(months.length <= 13);
  for (let i = 1; i < labels.length; i++) assert.equal(MONTHS.indexOf(labels[i]!), (MONTHS.indexOf(labels[i - 1]!) + 1) % 12, labels.join(','));
  assert.ok(labels.indexOf('Dec') < labels.indexOf('Jan'));
});

// ---------- weekly ----------

test('weekly gives 52 ascending ISO weeks ending with this week, 2026-W50 from Monday 2026-12-07', () => {
  const w = weekly({}, '2026-12-07');
  assert.equal(w.length, 52);
  for (let i = 1; i < w.length; i++) {
    assert.ok(w[i]!.week > w[i - 1]!.week, `${w[i - 1]!.week} < ${w[i]!.week}`);
    assert.equal(w[i]!.monday, addDays(w[i - 1]!.monday, 7));
  }
  assert.equal(w.at(-1)!.week, '2026-W50');
  assert.equal(w.at(-1)!.monday, '2026-12-07');
  assert.equal(w[0]!.week, '2025-W51');
  assert.equal(w[0]!.monday, '2025-12-15');
});

test('weekly on a Sunday still ends with that ISO week', () => {
  const w = weekly({}, '2026-12-13');
  assert.equal(w.at(-1)!.week, '2026-W50');
  assert.equal(w.at(-1)!.monday, '2026-12-07');
});

test("weekly keys use derive's isoWeek format for each Monday", () => {
  for (const e of weekly({}, '2026-12-07')) assert.equal(e.week, isoWeek(e.monday));
});

test('weekly gives 0 km for a missing week and distance_m / 1000 for a present one', () => {
  const w = weekly({ '2026-W50': { distance_m: 10000 }, '2026-W10': { distance_m: 42195 } }, '2026-12-07');
  assert.equal(w.at(-1)!.km, 10);
  close(w.find((e) => e.week === '2026-W10')!.km, 42.195);
  assert.equal(w.filter((e) => e.km === 0).length, 50);
});

test('weekly avg4 of the first entry uses the three weeks before the window, not a fourth', () => {
  const byWeek = {
    '2025-W47': { distance_m: 100000 }, // four weeks before the first entry: excluded
    '2025-W48': { distance_m: 4000 },
    '2025-W49': { distance_m: 8000 },
    '2025-W50': { distance_m: 12000 },
    '2025-W51': { distance_m: 0 },
  };
  const w = weekly(byWeek, '2026-12-07');
  assert.equal(w[0]!.week, '2025-W51');
  close(w[0]!.avg4, 6);
  close(w[1]!.avg4, 5); // W49 + W50 + W51 + W52 = (8 + 12 + 0 + 0) / 4
});

test('weekly avg4 is the mean of this week and the three before it inside the window', () => {
  const byWeek = { '2026-W47': { distance_m: 20000 }, '2026-W48': { distance_m: 10000 }, '2026-W49': { distance_m: 30000 }, '2026-W50': { distance_m: 40000 } };
  const w = weekly(byWeek, '2026-12-07');
  close(w.at(-1)!.avg4, 25);
  close(w.at(-2)!.avg4, 15);
});

test('weekly crosses a 53-week year: 2027-01-06 with n 3 gives 2026-W52, 2026-W53, 2027-W01', () => {
  const w = weekly({ '2026-W53': { distance_m: 7000 } }, '2027-01-06', 3);
  assert.deepEqual(
    w.map((e) => [e.week, e.monday]),
    [
      ['2026-W52', '2026-12-21'],
      ['2026-W53', '2026-12-28'],
      ['2027-W01', '2027-01-04'],
    ],
  );
  assert.equal(w[1]!.km, 7);
});

test('weekly of {} gives 52 zero weeks with avg4 0', () => {
  const w = weekly({}, '2026-12-07');
  assert.equal(w.length, 52);
  assert.ok(w.every((e) => e.km === 0 && e.avg4 === 0));
});

// ---------- routeShape ----------

// Numbers in a path, read as [x, y] pairs, per 'M' segment.
const segments = (d: string) => d.split(/(?=M)/).filter((s) => s.trim());
const points = (d: string): [number, number][] => {
  const n = (d.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
  assert.equal(n.length % 2, 0, `odd number count in ${d}`);
  return Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i]!, n[2 * i + 1]!]);
};
const SEG_A: [number, number][] = [
  [10, 20],
  [10.003, 20.004],
  [10.006, 20.002],
  [10.008, 20.009],
];
const SEG_B: [number, number][] = [
  [10.01, 20.01],
  [10.012, 20.015],
  [10.009, 20.02],
];

test('routeShape draws one M per segment', () => {
  const d = routeShape([encode(SEG_A), encode(SEG_B)], 200, 100);
  assert.ok(d);
  assert.equal(d.match(/M/g)?.length, 2);
  assert.match(d.trim(), /^M/);
  assert.match(d, /L/);
});

test('routeShape keeps every point inside the padded box (default pad 8)', () => {
  const d = routeShape([encode(SEG_A), encode(SEG_B)], 200, 100)!;
  const pts = points(d);
  assert.equal(pts.length, SEG_A.length + SEG_B.length);
  for (const [x, y] of pts) assert.ok(x >= 8 - 1e-6 && x <= 192 + 1e-6 && y >= 8 - 1e-6 && y <= 92 + 1e-6, `${x},${y}`);
});

test('routeShape keeps every point inside the padded box with a custom pad', () => {
  const d = routeShape([encode(SEG_A), encode(SEG_B)], 120, 300, 20)!;
  for (const [x, y] of points(d)) assert.ok(x >= 20 - 1e-6 && x <= 100 + 1e-6 && y >= 20 - 1e-6 && y <= 280 + 1e-6, `${x},${y}`);
});

test('routeShape draws a north-south line as a vertical line through the middle, north up', () => {
  const d = routeShape([encode([[10, 20], [10.01, 20], [10.02, 20]])], 200, 100)!;
  const pts = points(d);
  for (const [x] of pts) assert.ok(Math.abs(x - 100) <= 0.5, `x ${x}`);
  assert.ok(pts[0]![1] > pts[2]![1], 'the southern point is lower on screen');
});

test('routeShape keeps the aspect (lon scaled by cos of the mean latitude) and centres the shape', () => {
  // A 0.01° × 0.01° square at 10°N is cos(10°) as wide as it is tall.
  const d = routeShape([encode([[10, 20], [10, 20.01], [10.01, 20.01], [10.01, 20], [10, 20]])], 200, 100)!;
  const pts = points(d);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  close(width / height, Math.cos((10.005 * Math.PI) / 180), 0.01);
  close(height, 84, 0.5); // the height fills 100 − 2·8
  close((Math.max(...xs) + Math.min(...xs)) / 2, 100, 0.5);
  close((Math.max(...ys) + Math.min(...ys)) / 2, 50, 0.5);
});

test('routeShape of null or [] is null', () => {
  assert.equal(routeShape(null, 200, 100), null);
  assert.equal(routeShape([], 200, 100), null);
});

test('routeShape skips a single-point segment', () => {
  const d = routeShape([encode(SEG_A), encode([[10.005, 20.005]])], 200, 100)!;
  assert.equal(d.match(/M/g)?.length, 1);
  assert.equal(segments(d).length, 1);
  assert.equal(points(d).length, SEG_A.length);
});

test('routeShape is null when no segment has two points', () => {
  assert.equal(routeShape([encode([[10, 20]]), encode([])], 200, 100), null);
});

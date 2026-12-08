// M11 lib/training.ts: monthly distance, pace at a heart-rate band, and time per pace band, on synthetic runs.
// The module is loaded dynamically so that, before it exists, each test fails on the missing export, not the file on
// a missing import.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totals } from '../lib/derive.ts';
import type { RunRecord } from '../lib/run.ts';

type Training = typeof import('../lib/training.ts');
const training: Partial<Training> = await import('../lib/training.ts').catch((e: { code?: string }) => {
  if (e.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw e;
});
function need<K extends keyof Training>(k: K): Training[K] {
  assert.ok(training[k] !== undefined, `lib/training.ts does not export ${k}`);
  return training[k]!;
}

let seq = 0;
function run(over: Partial<RunRecord> = {}): RunRecord {
  return {
    id: `r${++seq}`,
    source: 'import',
    sport: 'run',
    name: null,
    start: '2026-06-01T08:00:00-04:00',
    distance_m: 5000,
    moving_s: 1500,
    elapsed_s: 1550,
    elev_gain_m: null,
    avg_hr: null,
    max_hr: null,
    avg_cadence: null,
    splits: [],
    best_efforts: {},
    route: null,
    hr_series: [],
    pace_series: [],
    ...over,
  };
}

// A run on a local date (morning, EST offset is fine since only the date part is read).
const on = (date: string, over: Partial<RunRecord> = {}) => run({ start: `${date}T08:00:00-05:00`, ...over });
const sum = (runs: number, distance_m: number, moving_s: number) => ({ runs, distance_m, moving_s });

// ---------- RUNNING ----------

test('RUNNING is 120 to 900 s/km', () => {
  assert.deepEqual(need('RUNNING'), { fastest: 120, slowest: 900 });
});

// ---------- monthly ----------

test('monthly fills a month with no runs with zeros', () => {
  const months = need('monthly')({ '2026-01': sum(2, 10000, 3000), '2026-03': sum(1, 8000, 2400) }, '2026-03-15');
  assert.deepEqual(months, [
    { month: '2026-01', km: 10, runs: 2, moving_s: 3000 },
    { month: '2026-02', km: 0, runs: 0, moving_s: 0 },
    { month: '2026-03', km: 8, runs: 1, moving_s: 2400 },
  ]);
});

test("monthly runs from the earliest key to today's month, across a year, including a current month with no runs", () => {
  // Keys out of order: the earliest key starts the range, not the first one inserted.
  const months = need('monthly')({ '2025-12': sum(1, 5000, 1500), '2025-11': sum(1, 6000, 1800) }, '2026-02-03');
  assert.deepEqual(
    months.map((m) => m.month),
    ['2025-11', '2025-12', '2026-01', '2026-02'],
  );
  assert.deepEqual(months.at(-1), { month: '2026-02', km: 0, runs: 0, moving_s: 0 });
});

test("monthly gives one month when the only key is today's month", () => {
  assert.deepEqual(need('monthly')({ '2026-12': sum(3, 21097.5, 5400) }, '2026-12-31'), [{ month: '2026-12', km: 21.0975, runs: 3, moving_s: 5400 }]);
});

test('monthly matches totals().byMonth for every month with runs', () => {
  const today = '2026-04-10';
  const runs = [
    on('2025-12-31', { distance_m: 12345, moving_s: 3700 }),
    on('2026-01-01', { distance_m: 5000, moving_s: 1500 }),
    on('2026-01-20', { distance_m: 10001, moving_s: 3001 }),
    on('2026-03-05', { distance_m: 7777, moving_s: 2222 }),
  ];
  const byMonth = totals(runs, today).byMonth;
  const months = need('monthly')(byMonth, today);
  assert.equal(months.length, 5);
  for (const [month, s] of Object.entries(byMonth)) {
    const m = months.find((x) => x.month === month);
    assert.ok(m, `no ${month}`);
    assert.deepEqual(m, { month, km: s.distance_m / 1000, runs: s.runs, moving_s: s.moving_s });
  }
});

test('monthly of an empty byMonth is []', () => {
  assert.deepEqual(need('monthly')({}, '2026-12-07'), []);
});

// ---------- paceAtHr ----------

// Three qualifying runs in 2026-05 at 5:00/km, so one more qualifying run makes the count 4.
const base = () => [1, 2, 3].map((d) => on(`2026-05-0${d}`, { avg_hr: 145 }));
const countWith = (extra: Partial<RunRecord>) => {
  const out = need('paceAtHr')([...base(), on('2026-05-10', { avg_hr: 145, ...extra })]);
  assert.equal(out.length, 1);
  return out[0]!.runs;
};

test('paceAtHr counts avg_hr 140 (the low end is inclusive)', () => {
  assert.equal(countWith({ avg_hr: 140 }), 4);
});

test('paceAtHr counts avg_hr 149', () => {
  assert.equal(countWith({ avg_hr: 149 }), 4);
});

test('paceAtHr leaves out avg_hr 150 (the high end is exclusive)', () => {
  assert.equal(countWith({ avg_hr: 150 }), 3);
});

test('paceAtHr leaves out avg_hr 139', () => {
  assert.equal(countWith({ avg_hr: 139 }), 3);
});

test('paceAtHr leaves out a run without heart rate', () => {
  assert.equal(countWith({ avg_hr: null }), 3);
});

test('paceAtHr leaves out treadmill runs', () => {
  assert.equal(countWith({ sport: 'treadmill' }), 3);
});

test('paceAtHr counts trail and track runs', () => {
  assert.equal(countWith({ sport: 'trail' }), 4);
  assert.equal(countWith({ sport: 'track' }), 4);
});

test('paceAtHr leaves out a 2999 m run', () => {
  assert.equal(countWith({ distance_m: 2999, moving_s: 900 }), 3);
});

test('paceAtHr counts a 3000 m run', () => {
  assert.equal(countWith({ distance_m: 3000, moving_s: 900 }), 4);
});

test('paceAtHr leaves out a month with 2 qualifying runs and keeps one with 3', () => {
  const runs = [
    on('2026-01-05', { avg_hr: 145 }),
    on('2026-01-06', { avg_hr: 145 }),
    on('2026-01-07', { avg_hr: 160 }), // not qualifying, so January has 2
    on('2026-02-05', { avg_hr: 145 }),
    on('2026-02-06', { avg_hr: 145 }),
    on('2026-02-07', { avg_hr: 145 }),
  ];
  assert.deepEqual(need('paceAtHr')(runs), [{ month: '2026-02', pace_s: 300, runs: 3 }]);
});

test('paceAtHr pace is moving_s per km of distance_m, not elapsed time', () => {
  const runs = [1, 2, 3].map((d) => on(`2026-05-0${d}`, { avg_hr: 145, distance_m: 4000, moving_s: 1000, elapsed_s: 2000 }));
  assert.deepEqual(need('paceAtHr')(runs), [{ month: '2026-05', pace_s: 250, runs: 3 }]);
});

test('paceAtHr pace_s of 3 runs is the middle pace', () => {
  const runs = [300, 240, 250].map((p, i) => on(`2026-05-0${i + 1}`, { avg_hr: 145, distance_m: 5000, moving_s: p * 5 }));
  assert.deepEqual(need('paceAtHr')(runs), [{ month: '2026-05', pace_s: 250, runs: 3 }]);
});

test('paceAtHr pace_s of 4 runs is the mean of the middle two', () => {
  const runs = [300, 240, 260, 250].map((p, i) => on(`2026-05-0${i + 1}`, { avg_hr: 145, distance_m: 5000, moving_s: p * 5 }));
  assert.deepEqual(need('paceAtHr')(runs), [{ month: '2026-05', pace_s: 255, runs: 4 }]);
});

test("paceAtHr groups by the run's local month (the date in start, not UTC)", () => {
  // 23:30 on 31 March in Toronto is already April in UTC.
  const runs = [
    run({ start: '2026-03-31T23:30:00-04:00', avg_hr: 145 }),
    on('2026-03-01', { avg_hr: 145 }),
    on('2026-03-02', { avg_hr: 145 }),
  ];
  assert.deepEqual(need('paceAtHr')(runs), [{ month: '2026-03', pace_s: 300, runs: 3 }]);
});

test('paceAtHr returns months sorted, whatever the input order', () => {
  const runs = ['2026-03', '2025-11', '2026-01'].flatMap((m) => [1, 2, 3].map((d) => on(`${m}-0${d}`, { avg_hr: 145 })));
  assert.deepEqual(
    need('paceAtHr')(runs).map((t) => t.month),
    ['2025-11', '2026-01', '2026-03'],
  );
});

test('paceAtHr honours custom lo, hi and minRuns', () => {
  const runs = [
    on('2026-05-01', { avg_hr: 150 }),
    on('2026-05-02', { avg_hr: 159, moving_s: 1250 }),
    on('2026-05-03', { avg_hr: 160 }), // hi is exclusive
    on('2026-05-04', { avg_hr: 149 }), // below lo
    on('2026-06-01', { avg_hr: 155, moving_s: 1200 }),
  ];
  assert.deepEqual(need('paceAtHr')(runs, { lo: 150, hi: 160, minRuns: 1 }), [
    { month: '2026-05', pace_s: 275, runs: 2 },
    { month: '2026-06', pace_s: 240, runs: 1 },
  ]);
});

test('paceAtHr of no runs is []', () => {
  assert.deepEqual(need('paceAtHr')([]), []);
});

// ---------- paceBands ----------

const HM = 226;
const SINCE = '2026-01-01';
const series = (...paces: number[]): [number, number][] => paces.map((p, i) => [i * 30, p]);
const bands = (runs: RunRecord[]) => need('paceBands')(runs, HM, SINCE);

test('paceBands puts hmPace + 5 (231) in race and 232 in tempo', () => {
  assert.deepEqual(bands([on('2026-06-01', { pace_series: series(231, 232) })]), { race: 30, tempo: 30, easy: 0 });
});

test('paceBands puts hmPace + 35 (261) in tempo and 262 in easy', () => {
  assert.deepEqual(bands([on('2026-06-01', { pace_series: series(261, 262) })]), { race: 0, tempo: 30, easy: 30 });
});

test('paceBands ignores buckets at 119, 901 and 0 s/km and counts 120 and 900', () => {
  assert.deepEqual(bands([on('2026-06-01', { pace_series: series(119, 120, 0, 900, 901) })]), { race: 30, tempo: 0, easy: 30 });
});

test('paceBands ignores a run on the day before since and counts one on since', () => {
  const runs = [on('2025-12-31', { pace_series: series(300, 300) }), on('2026-01-01', { pace_series: series(300) })];
  assert.deepEqual(bands(runs), { race: 0, tempo: 0, easy: 30 });
});

test("paceBands reads the run's local date (start), not UTC", () => {
  // 23:30 on 31 December in Toronto is already 1 January in UTC.
  assert.deepEqual(bands([run({ start: '2025-12-31T23:30:00-05:00', pace_series: series(300) })]), { race: 0, tempo: 0, easy: 0 });
});

test('paceBands adds 30 s per bucket, across buckets and runs', () => {
  const runs = [on('2026-06-01', { pace_series: series(230, 230, 230, 240) }), on('2026-07-01', { pace_series: series(230, 400) })];
  assert.deepEqual(bands(runs), { race: 120, tempo: 30, easy: 30 });
});

test('paceBands of no runs, or runs without a pace series, is all zeros', () => {
  assert.deepEqual(bands([]), { race: 0, tempo: 0, easy: 0 });
  assert.deepEqual(bands([on('2026-06-01')]), { race: 0, tempo: 0, easy: 0 });
});

// ---- M11 review fixes ----
test('paceBands rounds a fractional HM pace first, so the labelled cut-offs hold (225.998 → 226)', () => {
  const r = on('2026-06-01', { pace_series: [[0, 231], [30, 232], [60, 261], [90, 262]] });
  assert.deepEqual(need('paceBands')([r], 4768 / 21.0975, '2026-01-01'), { race: 30, tempo: 60, easy: 30 });
});

test('paceBands leaves out treadmill runs (accelerometer pace)', () => {
  const t = on('2026-06-01', { sport: 'treadmill', pace_series: [[0, 231]] });
  const o = on('2026-06-01', { sport: 'run', pace_series: [[0, 231]] });
  assert.deepEqual(need('paceBands')([t, o], 226, '2026-01-01'), { race: 30, tempo: 0, easy: 0 });
});

test('monthsBetween steps across a year boundary, inclusive', () => {
  assert.deepEqual(need('monthsBetween')('2025-11', '2026-02-07'), ['2025-11', '2025-12', '2026-01', '2026-02']);
});

test('kmPerWeek counts only the days the log covers: from the first run, and up to today', () => {
  const k = need('kmPerWeek');
  assert.equal(k('2025', 365_000, '2024-08-30', '2026-12-07'), 365 / (365 / 7)); // a whole year
  assert.equal(k('2024', 124_000, '2024-08-30', '2026-12-07'), 124 / (124 / 7)); // 30 Aug – 31 Dec is 124 days
  assert.equal(k('2026', 341_000, '2024-08-30', '2026-12-07'), 341 / (341 / 7)); // 1 Jan – 7 Dec is 341 days
  assert.equal(k('2026', 1_000, '2026-12-07', '2026-12-07'), 1); // one day still divides by at least one week
});

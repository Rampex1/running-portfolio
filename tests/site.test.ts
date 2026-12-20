// M6 lib/site.ts: loadSite reads data/runs/**/*.json and data/overrides.json and builds everything a page needs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadSite } from '../lib/site.ts';
import type { RunRecord } from '../lib/run.ts';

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
const on = (date: string, over: Partial<RunRecord> = {}) => run({ start: `${date}T08:00:00-05:00`, ...over });

// 03:00 UTC on 8 Dec is still 7 Dec in Toronto.
const NOW = new Date('2026-12-08T03:00:00Z');
const TODAY = '2026-12-07';
const OPTS = { tz: 'America/Toronto', now: NOW };

// A tmp root; runs go to data/runs/<year of start>/<id>.json unless a sub-path is given.
function root(runs: (RunRecord | [string, RunRecord])[] = [], overrides?: unknown | string) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'site-'));
  for (const item of runs) {
    const [sub, r] = Array.isArray(item) ? item : [item.start.slice(0, 4), item];
    mkdirSync(path.join(dir, 'data/runs', sub), { recursive: true });
    writeFileSync(path.join(dir, 'data/runs', sub, `${r.id}.json`), JSON.stringify(r) + '\n');
  }
  if (overrides !== undefined) {
    mkdirSync(path.join(dir, 'data'), { recursive: true });
    writeFileSync(path.join(dir, 'data/overrides.json'), typeof overrides === 'string' ? overrides : JSON.stringify(overrides));
  }
  return dir;
}

// ---------- hidden runs ----------

// Visible: an older 2026 run with a slow 5k effort and a 2025 race. Hidden: today's run (fastest 5k effort, and a
// "City 5K" race at 5000 m), and the only 2024 run.
function hiddenFixture() {
  const visible = on('2026-12-03', { id: 'v-2026', best_efforts: { '5k': 1500 } });
  const visibleRace = on('2025-04-01', { id: 'v-race', name: 'Spring 10K', distance_m: 10000, moving_s: 3000, elapsed_s: 3000 });
  const hiddenToday = on(TODAY, { id: 'h-today', name: 'City 5K', distance_m: 5000, moving_s: 1100, elapsed_s: 1100, best_efforts: { '5k': 1100 } });
  const hiddenYear = on('2024-05-05', { id: 'h-2024' });
  const dir = root([visible, visibleRace, hiddenToday, hiddenYear], { hidden: ['h-today', 'h-2024'] });
  return { site: loadSite(dir, OPTS), hidden: new Set(['h-today', 'h-2024']) };
}

test('hidden runs are absent from runs', () => {
  const { site } = hiddenFixture();
  assert.deepEqual(site.runs.map((r) => r.id).sort(), ['v-2026', 'v-race']);
});

test('lastRun is the newest visible run, not a newer hidden one', () => {
  assert.equal(hiddenFixture().site.lastRun?.id, 'v-2026');
});

test('hidden runs are absent from totals (allTime, byDay, ytd)', () => {
  const { totals } = hiddenFixture().site;
  assert.equal(totals.allTime.runs, 2);
  assert.equal(totals.byDay[TODAY], undefined);
  assert.equal(totals.byDay['2024-05-05'], undefined);
  assert.equal(totals.ytd.runs, 1);
});

test('a hidden run as the only run today does not keep the streak alive', () => {
  const { streak } = hiddenFixture().site;
  assert.equal(streak.current, 0);
  assert.equal(streak.currentEnds, null);
});

test('hidden runs never appear in progression, in either mode', () => {
  const { site, hidden } = hiddenFixture();
  for (const mode of ['all', 'races'] as const) {
    for (const steps of Object.values(site.progression[mode])) {
      for (const s of steps!) assert.ok(!hidden.has(s.run_id ?? ''), `${mode}: ${s.run_id}`);
    }
  }
  assert.deepEqual(site.progression.all['5k']!.map((s) => s.run_id), ['v-2026']);
  assert.equal(site.progression.races['5k'], undefined);
});

test('hidden runs never appear in prs, in either mode', () => {
  const { site, hidden } = hiddenFixture();
  for (const mode of ['all', 'races'] as const) {
    for (const s of Object.values(site.prs[mode])) assert.ok(!hidden.has(s!.run_id ?? ''), `${mode}: ${s!.run_id}`);
  }
  assert.equal(site.prs.all['5k']!.time_s, 1500);
  assert.equal(site.prs.races['5k'], undefined);
  assert.equal(site.prs.races['10k']!.run_id, 'v-race');
});

test('equivalence is computed from the visible all-mode PRs', () => {
  assert.equal(hiddenFixture().site.equivalence.byDistance['5k']!.actual_s, 1500);
});

test('hidden runs are absent from races', () => {
  assert.deepEqual(hiddenFixture().site.races.map((r) => r.id), ['v-race']);
});

test('a year whose only run is hidden is absent from years', () => {
  assert.deepEqual(hiddenFixture().site.years, ['2025', '2026']);
});

test('overrides are returned as parsed', () => {
  const site = loadSite(root([], { hidden: ['x'], races: { add: ['y'] } }), OPTS);
  assert.deepEqual(site.overrides, { hidden: ['x'], races: { add: ['y'] } });
});

// ---------- loading and ordering ----------

test('runs are newest first by start and lastRun is the newest', () => {
  const a = run({ id: 'a', start: '2026-03-01T08:00:00-05:00' });
  const b = run({ id: 'b', start: '2026-03-01T18:00:00-05:00' });
  const c = run({ id: 'c', start: '2025-11-20T08:00:00-05:00' });
  const d = run({ id: 'd', start: '2026-07-04T07:00:00-04:00' });
  const site = loadSite(root([a, c, d, b]), OPTS);
  assert.deepEqual(site.runs.map((r) => r.id), ['d', 'b', 'a', 'c']);
  assert.equal(site.lastRun?.id, 'd');
});

test('races are visible races, newest first', () => {
  const old = on('2025-04-01', { id: 'old', name: 'Spring 10K', distance_m: 10000 });
  const easy = on('2025-09-01', { id: 'easy' });
  const recent = on('2026-10-01', { id: 'recent', name: 'Fall Half Marathon', distance_m: 21100 });
  const site = loadSite(root([old, easy, recent]), OPTS);
  assert.deepEqual(site.races.map((r) => r.id), ['recent', 'old']);
});

test('run files are read at any depth under data/runs', () => {
  const site = loadSite(root([['2026/06/deep', on('2026-06-01', { id: 'deep' })], ['', on('2026-06-02', { id: 'top' })]]), OPTS);
  assert.deepEqual(site.runs.map((r) => r.id), ['top', 'deep']);
});

test('years lists each year with a visible run, ascending', () => {
  const site = loadSite(root([on('2026-01-01', { id: 'x' }), on('2024-01-01', { id: 'y' }), on('2026-02-01', { id: 'z' })]), OPTS);
  assert.deepEqual(site.years, ['2024', '2026']);
});

// ---------- upcoming ----------

const UP = { name: 'Spring Marathon', distance: 'M', goal_s: 10800 };

test('upcoming dated today is returned', () => {
  assert.deepEqual(loadSite(root([], { upcoming: { ...UP, date: TODAY } }), OPTS).upcoming, { ...UP, date: TODAY });
});

test('upcoming in the future is returned', () => {
  assert.deepEqual(loadSite(root([], { upcoming: { ...UP, date: '2027-04-20' } }), OPTS).upcoming, { ...UP, date: '2027-04-20' });
});

test('upcoming dated yesterday is null', () => {
  assert.equal(loadSite(root([], { upcoming: { ...UP, date: '2026-12-06' } }), OPTS).upcoming, null);
});

test('no upcoming in overrides gives null', () => {
  assert.equal(loadSite(root([], {}), OPTS).upcoming, null);
});

// ---------- errors ----------

test('malformed overrides.json throws', () => {
  const dir = root([on('2026-06-01')], '{"hidden": [');
  assert.throws(() => loadSite(dir, OPTS));
});

test('an unknown key in overrides.json throws', () => {
  const dir = root([on('2026-06-01')], { hiden: ['x'] });
  assert.throws(() => loadSite(dir, OPTS), /hiden/);
});

// ---------- empty roots ----------

const assertEmpty = (site: ReturnType<typeof loadSite>) => {
  assert.deepEqual(site.runs, []);
  assert.equal(site.lastRun, null);
  assert.deepEqual(site.years, []);
  assert.equal(site.totals.allTime.runs, 0);
  assert.deepEqual(site.races, []);
  assert.equal(site.upcoming, null);
};

test('an empty root (no data/runs, no overrides.json) gives an empty site', () => {
  assertEmpty(loadSite(mkdtempSync(path.join(os.tmpdir(), 'site-empty-')), OPTS));
});

test('overrides.json without data/runs gives an empty site', () => {
  assertEmpty(loadSite(root([], { hidden: ['x'] }), OPTS));
});

test('data/runs without overrides.json loads the runs with empty overrides', () => {
  const site = loadSite(root([on('2026-06-01', { id: 'only' })]), OPTS);
  assert.deepEqual(site.runs.map((r) => r.id), ['only']);
  assert.deepEqual(site.overrides, {});
});

// ---------- today ----------

test('today is the local date in opts.tz at opts.now', () => {
  assert.equal(loadSite(root(), OPTS).today, '2026-12-07');
});

test('today in UTC at the same instant is the next day', () => {
  assert.equal(loadSite(root(), { tz: 'UTC', now: NOW }).today, '2026-12-08');
});

test('manual workout labels override imported and synced classifications, including easy', () => {
  const dir = root([on('2026-12-01', { id: 'a' }), on('2026-12-02', { id: 'b', source: 'coros' })]);
  writeFileSync(path.join(dir, 'data/workouts.json'), JSON.stringify({ a: 'interval' }));
  writeFileSync(path.join(dir, 'data/workout-labels.json'), JSON.stringify({ a: 'easy', b: 'threshold' }));
  const site = loadSite(dir, OPTS);
  assert.deepEqual(site.effort, { '2026-12-01': 'easy', '2026-12-02': 'threshold' });
  assert.deepEqual(site.workouts, { b: 'threshold' });
});

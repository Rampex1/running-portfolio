import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  currentPRs,
  equivalence,
  isRace,
  prProgression,
  raceTarget,
  riegel,
  streak,
  todayIn,
  totals,
  yearInReview,
  yearsWithRuns,
} from '../lib/derive.ts';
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

// A run on a local date (morning, EST offset is fine since only the date part is read).
const on = (date: string, over: Partial<RunRecord> = {}) => run({ start: `${date}T08:00:00-05:00`, ...over });

// Independent oracle for riegel, so equivalence tests don't lean on the implementation's riegel.
const rg = (t: number, from: number, to: number) => t * (to / from) ** 1.06;
const M = { '1mi': 1609.34, '5k': 5000, '10k': 10000, HM: 21097.5, M: 42195 };

// ---------- todayIn ----------

test('todayIn gives the local date in Toronto when UTC is already the next day', () => {
  assert.equal(todayIn('America/Toronto', new Date('2026-12-08T03:00:00Z')), '2026-12-07');
});

test('todayIn gives the UTC date for UTC', () => {
  assert.equal(todayIn('UTC', new Date('2026-12-08T03:00:00Z')), '2026-12-08');
});

test('todayIn zero-pads month and day', () => {
  assert.equal(todayIn('UTC', new Date('2026-01-05T12:00:00Z')), '2026-01-05');
});

// ---------- totals ----------

test('totals ytd counts only runs in the local year of today', () => {
  const runs = [on('2025-12-30', { distance_m: 8000, moving_s: 2400 }), on('2026-02-01', { distance_m: 5000, moving_s: 1500 })];
  const t = totals(runs, '2026-12-07');
  assert.deepEqual(t.ytd, { runs: 1, distance_m: 5000, moving_s: 1500 });
  assert.deepEqual(t.allTime, { runs: 2, distance_m: 13000, moving_s: 3900 });
});

test('totals byYear splits runs by local year', () => {
  const runs = [on('2025-12-30', { distance_m: 8000, moving_s: 2400 }), on('2026-02-01', { distance_m: 5000, moving_s: 1500 })];
  const t = totals(runs, '2026-12-07');
  assert.deepEqual(t.byYear, {
    '2025': { runs: 1, distance_m: 8000, moving_s: 2400 },
    '2026': { runs: 1, distance_m: 5000, moving_s: 1500 },
  });
});

test('a run at 23:30 local on Dec 31 counts in that year, month and day, not the UTC next day', () => {
  const r = run({ start: '2026-12-31T23:30:00-05:00', distance_m: 6000, moving_s: 1800 });
  const t = totals([r], '2026-12-31');
  const s = { runs: 1, distance_m: 6000, moving_s: 1800 };
  assert.deepEqual(t.byYear, { '2026': s });
  assert.deepEqual(t.byMonth, { '2026-12': s });
  assert.deepEqual(t.byDay, { '2026-12-31': s });
  assert.deepEqual(t.ytd, s);
});

test('ISO week: Monday 2026-12-28 and Sunday 2027-01-03 are both 2026-W53', () => {
  const t = totals([on('2026-12-28'), on('2027-01-03')], '2027-01-03');
  assert.deepEqual(Object.keys(t.byWeek), ['2026-W53']);
  assert.equal(t.byWeek['2026-W53']!.runs, 2);
});

test('ISO week: Monday 2027-01-04 is 2027-W01', () => {
  const t = totals([on('2027-01-04')], '2027-01-04');
  assert.deepEqual(Object.keys(t.byWeek), ['2027-W01']);
});

test('ISO week: 2025-12-29 belongs to 2026-W01', () => {
  const t = totals([on('2025-12-29')], '2026-01-01');
  assert.deepEqual(Object.keys(t.byWeek), ['2026-W01']);
});

test('ISO week keys are zero-padded (2026-01-28 is 2026-W05)', () => {
  const t = totals([on('2026-01-28')], '2026-02-01');
  assert.deepEqual(Object.keys(t.byWeek), ['2026-W05']);
});

test('byDay sums two runs on the same day, including moving_s', () => {
  const t = totals(
    [on('2026-12-07', { distance_m: 5000, moving_s: 1500 }), run({ start: '2026-12-07T18:00:00-05:00', distance_m: 3000, moving_s: 1000 })],
    '2026-12-07',
  );
  assert.deepEqual(t.byDay, { '2026-12-07': { runs: 2, distance_m: 8000, moving_s: 2500 } });
});

test('byMonth keys are YYYY-MM', () => {
  const t = totals([on('2026-03-02'), on('2026-03-20'), on('2026-04-01')], '2026-12-07');
  assert.deepEqual(Object.keys(t.byMonth).sort(), ['2026-03', '2026-04']);
  assert.equal(t.byMonth['2026-03']!.runs, 2);
});

test('totals of no runs are zero sums and empty maps', () => {
  const zero = { runs: 0, distance_m: 0, moving_s: 0 };
  assert.deepEqual(totals([], '2026-12-07'), { allTime: zero, ytd: zero, byYear: {}, byMonth: {}, byWeek: {}, byDay: {} });
});

// ---------- streak ----------

test('streak: runs today and the 2 previous days give current 3 ending today', () => {
  const s = streak([on('2026-12-05'), on('2026-12-06'), on('2026-12-07')], '2026-12-07');
  assert.deepEqual(s, { current: 3, longest: 3, currentEnds: '2026-12-07' });
});

test('streak: a last run yesterday still gives current 3, ending yesterday', () => {
  const s = streak([on('2026-12-04'), on('2026-12-05'), on('2026-12-06')], '2026-12-07');
  assert.deepEqual(s, { current: 3, longest: 3, currentEnds: '2026-12-06' });
});

test('streak: a last run 2 days ago gives current 0 and currentEnds null', () => {
  const s = streak([on('2026-12-03'), on('2026-12-04'), on('2026-12-05')], '2026-12-07');
  assert.deepEqual(s, { current: 0, longest: 3, currentEnds: null });
});

test('streak is unaffected by DST start (offsets -05:00 then -04:00)', () => {
  const runs = [
    run({ start: '2026-03-07T23:45:00-05:00' }),
    run({ start: '2026-03-08T23:45:00-04:00' }),
    run({ start: '2026-03-09T23:45:00-04:00' }),
  ];
  assert.deepEqual(streak(runs, '2026-03-09'), { current: 3, longest: 3, currentEnds: '2026-03-09' });
});

test('streak is unaffected by DST end (offsets -04:00 then -05:00)', () => {
  const runs = [
    run({ start: '2026-10-31T23:45:00-04:00' }),
    run({ start: '2026-11-01T23:45:00-05:00' }),
    run({ start: '2026-11-02T23:45:00-05:00' }),
  ];
  assert.deepEqual(streak(runs, '2026-11-02'), { current: 3, longest: 3, currentEnds: '2026-11-02' });
});

test('streak uses the local date, not UTC (23:30 local yesterday is yesterday)', () => {
  const s = streak([run({ start: '2026-12-06T23:30:00-05:00' })], '2026-12-07');
  assert.deepEqual(s, { current: 1, longest: 1, currentEnds: '2026-12-06' });
});

test('streak: two runs on one day count once', () => {
  const runs = [on('2026-12-06'), run({ start: '2026-12-07T07:00:00-05:00' }), run({ start: '2026-12-07T19:00:00-05:00' })];
  assert.deepEqual(streak(runs, '2026-12-07'), { current: 2, longest: 2, currentEnds: '2026-12-07' });
});

test('streak: longest can exceed current', () => {
  const runs = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-12-06', '2026-12-07'].map((d) => on(d));
  assert.deepEqual(streak(runs, '2026-12-07'), { current: 2, longest: 5, currentEnds: '2026-12-07' });
});

test('streak spans month and year boundaries', () => {
  const runs = [on('2026-12-30'), on('2026-12-31'), on('2027-01-01')];
  assert.deepEqual(streak(runs, '2027-01-01'), { current: 3, longest: 3, currentEnds: '2027-01-01' });
});

test('streak does not depend on input order', () => {
  const runs = [on('2026-12-07'), on('2026-12-05'), on('2026-12-06')];
  assert.deepEqual(streak(runs, '2026-12-07'), { current: 3, longest: 3, currentEnds: '2026-12-07' });
});

test('streak of no runs is {0, 0, null}', () => {
  assert.deepEqual(streak([], '2026-12-07'), { current: 0, longest: 0, currentEnds: null });
});

// ---------- raceTarget / isRace ----------

test('raceTarget: 10150 m is 10k (1.5 % off)', () => {
  assert.equal(raceTarget(run({ distance_m: 10150 })), '10k');
});

test('raceTarget: 10400 m is null (4 % off)', () => {
  assert.equal(raceTarget(run({ distance_m: 10400 })), null);
});

test('raceTarget: 1609 m is 1mi', () => {
  assert.equal(raceTarget(run({ distance_m: 1609 })), '1mi');
});

test('raceTarget: just inside and just outside 3 % of the marathon', () => {
  assert.equal(raceTarget(run({ distance_m: 43460 })), 'M');
  assert.equal(raceTarget(run({ distance_m: 43500 })), null);
});

test('raceTarget: 1k and 1500m are never targets', () => {
  assert.equal(raceTarget(run({ distance_m: 1000 })), null);
  assert.equal(raceTarget(run({ distance_m: 1500 })), null);
});

test('raceTarget: 0 m is null', () => {
  assert.equal(raceTarget(run({ distance_m: 0 })), null);
});

test('isRace: "City 10K" at 10150 m is a race', () => {
  const r = run({ name: 'City 10K', distance_m: 10150 });
  assert.equal(raceTarget(r), '10k');
  assert.equal(isRace(r, {}), true);
});

test('isRace: "City 10K" at 10400 m is not a race (no target)', () => {
  assert.equal(isRace(run({ name: 'City 10K', distance_m: 10400 }), {}), false);
});

test('isRace: "Tempo run" at 5000 m is not a race (name does not match)', () => {
  assert.equal(isRace(run({ name: 'Tempo run', distance_m: 5000 }), {}), false);
});

test('isRace: races.add makes an untitled 7000 m run a race though raceTarget is null', () => {
  const r = run({ id: 'x7', name: null, distance_m: 7000 });
  assert.equal(raceTarget(r), null);
  assert.equal(isRace(r, { races: { add: ['x7'] } }), true);
});

test('isRace: races.remove beats a name match', () => {
  const r = run({ id: 'x5', name: 'Spring 5K', distance_m: 5000 });
  assert.equal(isRace(r, { races: { remove: ['x5'] } }), false);
});

test('isRace: races.remove beats races.add', () => {
  const r = run({ id: 'x5', name: null, distance_m: 5000 });
  assert.equal(isRace(r, { races: { add: ['x5'], remove: ['x5'] } }), false);
});

test('isRace: "PARKRUN" at 5000 m is a race (case-insensitive)', () => {
  assert.equal(isRace(run({ name: 'PARKRUN', distance_m: 5000 }), {}), true);
});

test('isRace: "Marathon" at 42195 m is a race', () => {
  assert.equal(isRace(run({ name: 'Marathon', distance_m: 42195 }), {}), true);
});

test('isRace: "15k loop" at 15000 m is not a race', () => {
  assert.equal(isRace(run({ name: '15k loop', distance_m: 15000 }), {}), false);
});

test('isRace: "15k loop" at 5000 m is not a race (5k needs a word boundary)', () => {
  assert.equal(isRace(run({ name: '15k loop', distance_m: 5000 }), {}), false);
});

test('isRace: a null name never matches', () => {
  assert.equal(isRace(run({ name: null, distance_m: 5000 }), {}), false);
});

// ---------- prProgression 'all' ----------

test("'all': efforts 1300, 1250, 1280 on increasing dates give 2 steps", () => {
  const runs = [
    on('2026-01-10', { id: 'a', best_efforts: { '5k': 1300 } }),
    on('2026-02-10', { id: 'b', best_efforts: { '5k': 1250 } }),
    on('2026-03-10', { id: 'c', best_efforts: { '5k': 1280 } }),
  ];
  assert.deepEqual(prProgression(runs, {}, 'all'), {
    '5k': [
      { date: '2026-01-10', time_s: 1300, run_id: 'a', source: 'effort', delta_s: null },
      { date: '2026-02-10', time_s: 1250, run_id: 'b', source: 'effort', delta_s: -50 },
    ],
  });
});

test("'all': candidates are ordered by date, not input order", () => {
  const runs = [
    on('2026-03-10', { id: 'c', best_efforts: { '5k': 1280 } }),
    on('2026-01-10', { id: 'a', best_efforts: { '5k': 1300 } }),
    on('2026-02-10', { id: 'b', best_efforts: { '5k': 1250 } }),
  ];
  const steps = prProgression(runs, {}, 'all')['5k']!;
  assert.deepEqual(
    steps.map((s) => s.run_id),
    ['a', 'b'],
  );
});

test("'all': a treadmill run's faster effort is ignored", () => {
  const runs = [
    on('2026-01-10', { id: 'a', best_efforts: { '5k': 1300 } }),
    on('2026-02-10', { id: 'tm', sport: 'treadmill', best_efforts: { '5k': 1100 } }),
  ];
  const steps = prProgression(runs, {}, 'all')['5k']!;
  assert.deepEqual(
    steps.map((s) => s.run_id),
    ['a'],
  );
});

test("'all': a treadmill run in races.add with a target counts as a race", () => {
  const r = on('2026-02-10', { id: 'tm', sport: 'treadmill', distance_m: 5000, elapsed_s: 1200, best_efforts: { '5k': 1190 } });
  assert.deepEqual(prProgression([r], { races: { add: ['tm'] } }, 'all'), {
    '5k': [{ date: '2026-02-10', time_s: 1200, run_id: 'tm', source: 'race', delta_s: null }],
  });
});

test("'all': '1500m' appears only from an override PR, never from best_efforts", () => {
  const r = on('2026-02-10', { id: 'a', best_efforts: { '1500m': 280, '1k': 180 } });
  assert.equal(prProgression([r], {}, 'all')['1500m'], undefined);
  const withOverride = prProgression([r], { prs: [{ distance: '1500m', time_s: 290, date: '2025-05-01' }] }, 'all');
  assert.deepEqual(withOverride['1500m'], [{ date: '2025-05-01', time_s: 290, run_id: null, source: 'official', delta_s: null }]);
});

test("'all': steps are dated by the run's local date", () => {
  const r = run({ id: 'late', start: '2026-12-31T23:30:00-05:00', best_efforts: { '5k': 1300 } });
  assert.equal(prProgression([r], {}, 'all')['5k']![0]!.date, '2026-12-31');
});

test("'all': distances without candidates are absent", () => {
  const r = on('2026-02-10', { best_efforts: { '5k': 1300 } });
  assert.deepEqual(Object.keys(prProgression([r], {}, 'all')), ['5k']);
  assert.deepEqual(prProgression([], {}, 'all'), {});
});

// M10 (D22, approved 2026-12-07): a race's own result replaces its GPS effort at the race distance.
test("'all': a race's own-distance GPS effort gives way to its elapsed time", () => {
  const r = on('2026-04-12', { id: 'spring', name: 'Spring 5K', distance_m: 5050, elapsed_s: 1320, best_efforts: { '5k': 1290 } });
  const steps = prProgression([r], {}, 'all')['5k']!;
  assert.deepEqual(steps.at(-1), { date: '2026-04-12', time_s: 1320, run_id: 'spring', source: 'race', delta_s: null });
});

// ---------- prProgression 'races' ----------

test("'races': 'Spring 5K' at 5050 m gives its elapsed time, not its best effort", () => {
  const r = on('2026-04-12', { id: 'spring', name: 'Spring 5K', distance_m: 5050, elapsed_s: 1320, best_efforts: { '5k': 1290, '1k': 240 } });
  assert.deepEqual(prProgression([r], {}, 'races'), {
    '5k': [{ date: '2026-04-12', time_s: 1320, run_id: 'spring', source: 'race', delta_s: null }],
  });
});

test("'races': non-races are ignored", () => {
  const r = on('2026-04-12', { name: 'Morning run', distance_m: 5000, elapsed_s: 1200, best_efforts: { '5k': 1200 } });
  assert.deepEqual(prProgression([r], {}, 'races'), {});
});

test("'races': a races.add run with no target is ignored", () => {
  const r = on('2026-04-12', { id: 'x7', distance_m: 7000, elapsed_s: 2000 });
  assert.deepEqual(prProgression([r], { races: { add: ['x7'] } }, 'races'), {});
});

test("'races': override PRs are included", () => {
  assert.deepEqual(prProgression([], { prs: [{ distance: '10k', time_s: 2500, date: '2025-09-01' }] }, 'races'), {
    '10k': [{ date: '2025-09-01', time_s: 2500, run_id: null, source: 'official', delta_s: null }],
  });
});

// ---------- ties ----------

test('an override equal to the current best adds an official step with delta_s 0', () => {
  const runs = [on('2026-01-10', { id: 'a', best_efforts: { '5k': 1250 } })];
  const o = { prs: [{ distance: '5k' as const, time_s: 1250, date: '2026-02-01' }] };
  assert.deepEqual(prProgression(runs, o, 'all')['5k'], [
    { date: '2026-01-10', time_s: 1250, run_id: 'a', source: 'effort', delta_s: null },
    { date: '2026-02-01', time_s: 1250, run_id: null, source: 'official', delta_s: 0 },
  ]);
});

test('a later effort equal to the current best adds no step', () => {
  const runs = [on('2026-01-10', { id: 'a', best_efforts: { '5k': 1250 } }), on('2026-02-10', { id: 'b', best_efforts: { '5k': 1250 } })];
  assert.deepEqual(
    prProgression(runs, {}, 'all')['5k']!.map((s) => s.run_id),
    ['a'],
  );
});

test('a later effort equal to an official best adds no step', () => {
  const runs = [on('2026-02-10', { id: 'b', best_efforts: { '5k': 1250 } })];
  const o = { prs: [{ distance: '5k' as const, time_s: 1250, date: '2026-01-01' }] };
  assert.deepEqual(
    prProgression(runs, o, 'all')['5k']!.map((s) => s.source),
    ['official'],
  );
});

test('a second official equal to an official best adds no step', () => {
  const o = {
    prs: [
      { distance: '5k' as const, time_s: 1250, date: '2026-01-01' },
      { distance: '5k' as const, time_s: 1250, date: '2026-03-01' },
    ],
  };
  assert.equal(prProgression([], o, 'all')['5k']!.length, 1);
});

// ---------- hidden ----------

test("a hidden run's best effort never appears in prProgression", () => {
  const runs = [on('2026-01-10', { id: 'a', best_efforts: { '5k': 1300 } }), on('2026-02-10', { id: 'h', best_efforts: { '5k': 1000, '10k': 2100 } })];
  const p = prProgression(runs, { hidden: ['h'] }, 'all');
  assert.deepEqual(Object.keys(p), ['5k']);
  assert.deepEqual(
    p['5k']!.map((s) => s.run_id),
    ['a'],
  );
});

test('a hidden race never appears in races mode', () => {
  const r = on('2026-04-12', { id: 'h', name: 'Spring 5K', distance_m: 5000, elapsed_s: 1300 });
  assert.deepEqual(prProgression([r], { hidden: ['h'] }, 'races'), {});
});

// ---------- currentPRs ----------

test('currentPRs takes the last step of each distance', () => {
  const runs = [
    on('2026-01-10', { id: 'a', best_efforts: { '5k': 1300, '10k': 2700 } }),
    on('2026-02-10', { id: 'b', best_efforts: { '5k': 1250 } }),
  ];
  assert.deepEqual(currentPRs(prProgression(runs, {}, 'all')), {
    '5k': { date: '2026-02-10', time_s: 1250, run_id: 'b', source: 'effort', delta_s: -50 },
    '10k': { date: '2026-01-10', time_s: 2700, run_id: 'a', source: 'effort', delta_s: null },
  });
});

test('currentPRs of an empty progression is empty', () => {
  assert.deepEqual(currentPRs({}), {});
});

// ---------- riegel / equivalence ----------

test('riegel(1200, 5000, 10000) is about 2501.9', () => {
  assert.ok(Math.abs(riegel(1200, 5000, 10000) - 2501.9) <= 0.5, String(riegel(1200, 5000, 10000)));
});

test('riegel to the same distance returns the same time', () => {
  assert.equal(riegel(1200, 5000, 5000), 1200);
});

test('equivalence with 3 PRs: each prediction is the mean of the two others', () => {
  const prs = { '5k': { time_s: 1200 }, '10k': { time_s: 2500 }, HM: { time_s: 5600 } };
  const e = equivalence(prs);
  const exp = {
    '5k': (rg(2500, M['10k'], M['5k']) + rg(5600, M.HM, M['5k'])) / 2,
    '10k': (rg(1200, M['5k'], M['10k']) + rg(5600, M.HM, M['10k'])) / 2,
    HM: (rg(1200, M['5k'], M.HM) + rg(2500, M['10k'], M.HM)) / 2,
  };
  for (const k of ['5k', '10k', 'HM'] as const) {
    const d = e.byDistance[k]!;
    assert.equal(d.actual_s, prs[k].time_s);
    assert.ok(Math.abs(d.predicted_s! - exp[k]) < 1e-6, `${k}: ${d.predicted_s} vs ${exp[k]}`);
    assert.ok(Math.abs(d.gap_s! - (exp[k] - prs[k].time_s)) < 1e-6, `${k} gap: ${d.gap_s}`);
  }
});

test('equivalence with 4 PRs: each prediction is the middle of the three others', () => {
  const prs = { '1mi': { time_s: 360 }, '5k': { time_s: 1200 }, '10k': { time_s: 2500 }, HM: { time_s: 5600 } };
  const e = equivalence(prs);
  const keys = ['1mi', '5k', '10k', 'HM'] as const;
  for (const k of keys) {
    const preds = keys
      .filter((d) => d !== k)
      .map((d) => rg(prs[d].time_s, M[d], M[k]))
      .sort((a, b) => a - b);
    assert.ok(Math.abs(e.byDistance[k]!.predicted_s! - preds[1]!) < 1e-6, `${k}: ${e.byDistance[k]!.predicted_s} vs ${preds[1]}`);
  }
});

test('equivalence: strongest has the largest gap, weakest the smallest', () => {
  // 10k is faster than 5k predicts (gap ~ +101.9); 5k is slower than 10k predicts (gap ~ -48.9).
  const e = equivalence({ '5k': { time_s: 1200 }, '10k': { time_s: 2400 } });
  assert.ok(e.byDistance['10k']!.gap_s! > 0);
  assert.ok(e.byDistance['5k']!.gap_s! < 0);
  assert.equal(e.strongest, '10k');
  assert.equal(e.weakest, '5k');
});

test('equivalence with a single PR has null prediction, gap, strongest and weakest', () => {
  assert.deepEqual(equivalence({ '5k': { time_s: 1200 } }), {
    byDistance: { '5k': { actual_s: 1200, predicted_s: null, gap_s: null, gap_pct: null } },
    strongest: null,
    weakest: null,
  });
});

test('equivalence with no PRs is empty with null strongest and weakest', () => {
  assert.deepEqual(equivalence({}), { byDistance: {}, strongest: null, weakest: null });
});

// ---------- yearInReview / yearsWithRuns ----------

function season(): RunRecord[] {
  return [
    on('2025-12-31', { id: 'y25', distance_m: 10000, moving_s: 3000, best_efforts: { '5k': 1400 } }),
    on('2026-01-05', { id: 'jan', distance_m: 5000, moving_s: 1500, best_efforts: { '5k': 1300 } }),
    on('2026-03-10', { id: 'mar1', distance_m: 8000, moving_s: 2400, best_efforts: { '5k': 1250 } }),
    on('2026-03-20', { id: 'mar2', distance_m: 8000, moving_s: 2400 }),
    on('2026-06-01', { id: 'race', name: 'City 10K', distance_m: 10050, moving_s: 2590, elapsed_s: 2600 }),
    on('2026-07-01', { id: 'long', distance_m: 12000, moving_s: 3900 }),
    on('2027-01-02', { id: 'pk', name: 'Parkrun', distance_m: 5000, moving_s: 1200, elapsed_s: 1200, best_efforts: { '5k': 1200 } }),
    on('2027-02-01', { id: 'y27', distance_m: 30000, moving_s: 10000 }),
  ];
}

const byDistDate = (a: { distance: string; date: string }, b: { distance: string; date: string }) =>
  a.distance === b.distance ? a.date.localeCompare(b.date) : a.distance.localeCompare(b.distance);

test('yearInReview totals sum only runs in that local year', () => {
  assert.deepEqual(yearInReview(season(), {}, '2026').totals, { runs: 5, distance_m: 43050, moving_s: 12790 });
});

test('yearInReview biggestMonth is the month with the most distance', () => {
  assert.deepEqual(yearInReview(season(), {}, '2026').biggestMonth, { month: '2026-03', distance_m: 16000 });
});

test('yearInReview longestRun is the longest run in that year only', () => {
  assert.deepEqual(yearInReview(season(), {}, '2026').longestRun, { id: 'long', distance_m: 12000 });
});

test("yearInReview prsSet holds only that year's 'all'-mode steps, with their distance", () => {
  const got = [...yearInReview(season(), {}, '2026').prsSet].sort(byDistDate);
  assert.deepEqual(got, [
    { distance: '10k', date: '2026-06-01', time_s: 2600, run_id: 'race', source: 'race', delta_s: null },
    { distance: '5k', date: '2026-01-05', time_s: 1300, run_id: 'jan', source: 'effort', delta_s: -100 },
    { distance: '5k', date: '2026-03-10', time_s: 1250, run_id: 'mar1', source: 'effort', delta_s: -50 },
  ]);
});

test('yearInReview races holds only race ids from that year', () => {
  assert.deepEqual(yearInReview(season(), {}, '2026').races, ['race']);
  assert.deepEqual(yearInReview(season(), {}, '2027').races, ['pk']);
});

test('yearInReview drops hidden runs from totals, longestRun and prsSet', () => {
  const runs = [...season(), on('2026-08-01', { id: 'h', distance_m: 40000, moving_s: 14000, best_efforts: { '5k': 1000 } })];
  const y = yearInReview(runs, { hidden: ['h'] }, '2026');
  assert.deepEqual(y.totals, { runs: 5, distance_m: 43050, moving_s: 12790 });
  assert.deepEqual(y.longestRun, { id: 'long', distance_m: 12000 });
  assert.ok(y.prsSet.every((s) => s.run_id !== 'h'));
  assert.deepEqual(y.biggestMonth, { month: '2026-03', distance_m: 16000 });
});

test('yearInReview of an empty year gives a zero Sum and nulls', () => {
  assert.deepEqual(yearInReview(season(), {}, '2030'), {
    totals: { runs: 0, distance_m: 0, moving_s: 0 },
    biggestMonth: null,
    longestRun: null,
    prsSet: [],
    races: [],
  });
});

test('yearsWithRuns gives distinct local years sorted ascending', () => {
  const runs = [on('2027-03-01'), on('2025-05-01'), on('2026-01-01'), on('2026-02-01')];
  assert.deepEqual(yearsWithRuns(runs), ['2025', '2026', '2027']);
});

test('yearsWithRuns uses the local year (23:30 on Dec 31 at -05:00 is not next year)', () => {
  assert.deepEqual(yearsWithRuns([on('2024-06-01'), run({ start: '2026-12-31T23:30:00-05:00' })]), ['2024', '2026']);
});

test('yearsWithRuns of no runs is empty', () => {
  assert.deepEqual(yearsWithRuns([]), []);
});

// ---- Review fixes (M5) ----

test('"1.5k" is not a 5k token: a 1592 m meet is not a race and never becomes a mile PR', () => {
  const r = run({ name: 'INTERFACULTY MEET - 1.5k', distance_m: 1592, elapsed_s: 281 });
  assert.equal(isRace(r, {}), false);
  assert.equal(prProgression([r], {}, 'races')['1mi'], undefined);
});

test('a distance token in the name must agree with the matched distance', () => {
  assert.equal(isRace(run({ name: 'Week 4 - 5k @HM pace', distance_m: 10220 }), {}), false);
  assert.equal(isRace(run({ name: 'Spring 5K', distance_m: 5050 }), {}), true);
});

test('"5km", "10 km", "21k" and "42.2k" are recognised as their race distances', () => {
  assert.equal(isRace(run({ name: 'Beneva 5km - 16:34', distance_m: 5042 }), {}), true);
  assert.equal(isRace(run({ name: 'Lakeshore 10 km', distance_m: 10050 }), {}), true);
  assert.equal(isRace(run({ name: 'MONTREAL 21k', distance_m: 21282 }), {}), true);
  assert.equal(isRace(run({ name: 'City 42.2k', distance_m: 42500 }), {}), true);
  assert.equal(isRace(run({ name: 'Easy 21k', distance_m: 10000 }), {}), false);
});

test('a treadmill run is never detected as a race from its name; races.add still makes it one', () => {
  const r = run({ sport: 'treadmill', name: 'Treadmill 5K', distance_m: 5000, elapsed_s: 900 });
  assert.equal(isRace(r, {}), false);
  assert.equal(prProgression([r], {}, 'races')['5k'], undefined);
  assert.equal(isRace(r, { races: { add: [r.id] } }), true);
});

test('runs on the same date: only the fastest makes a step, whatever the input order', () => {
  const a = run({ start: '2026-05-01T08:00:00-04:00', best_efforts: { '5k': 1300 } });
  const b = run({ start: '2026-05-01T18:00:00-04:00', best_efforts: { '5k': 1250 } });
  for (const runs of [[a, b], [b, a]]) {
    const steps = prProgression(runs, {}, 'all')['5k']!;
    assert.deepEqual(steps.map((s) => s.time_s), [1250]);
  }
});

// M10 (D22): the race's own-distance effort no longer counts, so the race time is the one step.
test('a race and its own faster GPS effort on the same day give one step (the race)', () => {
  const r = run({ name: 'Brossard 5K', distance_m: 5050, elapsed_s: 1320, best_efforts: { '5k': 1290 } });
  const steps = prProgression([r], {}, 'all')['5k']!;
  assert.deepEqual(steps.map((s) => [s.time_s, s.source, s.delta_s]), [[1320, 'race', null]]);
});

test('an official PR on the same day as an equal effort is the step', () => {
  const r = run({ start: '2026-05-01T08:00:00-04:00', best_efforts: { '5k': 1250 } });
  const steps = prProgression([r], { prs: [{ distance: '5k', time_s: 1250, date: '2026-05-01' }] }, 'all')['5k']!;
  assert.equal(steps.at(-1)!.source, 'official');
});

test('a run dated after today is not a live streak', () => {
  assert.equal(streak([run({ start: '2026-12-09T08:00:00-05:00' })], '2026-12-07').current, 0);
});

test('yearInReview with a partial year string matches nothing', () => {
  const y = yearInReview([run({ start: '2026-06-01T08:00:00-04:00' })], {}, '202');
  assert.equal(y.totals.runs, 0);
});

test('strongest and weakest are the max and min gap even when every gap has the same sign', () => {
  const e = equivalence({ '5k': { time_s: 1200 }, '10k': { time_s: 2400 }, HM: { time_s: 5200 } });
  const gaps = Object.entries(e.byDistance).map(([k, v]) => [k, v!.gap_s!] as const);
  const max = gaps.reduce((a, b) => (b[1] > a[1] ? b : a));
  const min = gaps.reduce((a, b) => (b[1] < a[1] ? b : a));
  assert.equal(e.strongest, max[0]);
  assert.equal(e.weakest, min[0]);
});

test('a training word in the name ("Easy", "Tempo", "Workout", "Interval", "Long Run", "Progressive", "Recovery", "@") stops name detection', () => {
  for (const name of ['10km Easy', 'Easy 10k', '5km Easy Run', '5k Workout', 'Tempo 10k', '10k Recovery', '21k Long Run', '10k Progressive', '5k @ race pace'])
    assert.equal(isRace(run({ name, distance_m: name.includes('21') ? 21100 : name.includes('10') ? 10000 : 5000 }), {}), false, name);
  assert.equal(isRace(run({ name: 'Easy 10k' }), { races: { add: ['x'] } }), false);
});

test('a race with an official PR on the same date is represented by the official time only (no GPS-distance PR)', () => {
  const meet = run({ id: 'meet', name: 'Meet 1.5k', distance_m: 1592, elapsed_s: 281, start: '2025-10-26T10:00:00-04:00' });
  const o = { prs: [{ distance: '1500m' as const, time_s: 281, date: '2025-10-26' }], races: { add: ['meet'] } };
  assert.equal(isRace(meet, o), true);
  for (const mode of ['all', 'races'] as const) {
    const p = prProgression([meet], o, mode);
    assert.equal(p['1mi'], undefined, mode);
    assert.equal(p['1500m']!.at(-1)!.source, 'official');
  }
});

// ---- M8 ----
// A (a 5 km race on 1 May) has a glitchy 1k effort of 170 s; B (2 May) has an honest 180 s.
const ignoreA = () => {
  const a = on('2026-05-01', { id: 'A', name: 'Spring 5K', distance_m: 5000, elapsed_s: 1150, best_efforts: { '1k': 170, '5k': 1100 } });
  const b = on('2026-05-02', { id: 'B', best_efforts: { '1k': 180 } });
  return { runs: [a, b], races: { add: ['A'] } };
};

test('without an ignore list the 1k PR is the faster effort (control)', () => {
  const { runs, races } = ignoreA();
  assert.equal(currentPRs(prProgression(runs, { races }, 'all'))['1k']!.run_id, 'A');
});

test('ignore_efforts removes that run’s effort at that distance, so the next best becomes the PR', () => {
  const { runs, races } = ignoreA();
  const p = prProgression(runs, { races, ignore_efforts: [{ run: 'A', distance: '1k' }] }, 'all');
  assert.deepEqual(p['1k'], [{ date: '2026-05-02', time_s: 180, run_id: 'B', source: 'effort', delta_s: null }]);
});

test('ignore_efforts leaves the same run’s other distances alone', () => {
  const { runs, races } = ignoreA();
  const pr = currentPRs(prProgression(runs, { races, ignore_efforts: [{ run: 'A', distance: '1k' }] }, 'all'))['5k']!;
  assert.equal(pr.run_id, 'A');
  assert.equal(pr.time_s, 1150); // M10 (D22): A is a 5 km race, so its 5k is the race time, not the 1100 effort
  assert.equal(pr.source, 'race');
});

test('ignore_efforts leaves another run’s effort at the same distance alone', () => {
  const { runs, races } = ignoreA();
  const p = prProgression(runs, { races, ignore_efforts: [{ run: 'B', distance: '1k' }] }, 'all');
  assert.equal(currentPRs(p)['1k']!.run_id, 'A');
});

test('ignoring a race’s 5k effort keeps its whole-race time as the 5k PR', () => {
  const { runs, races } = ignoreA();
  const pr = currentPRs(prProgression(runs, { races, ignore_efforts: [{ run: 'A', distance: '5k' }] }, 'all'))['5k']!;
  assert.deepEqual([pr.run_id, pr.time_s, pr.source], ['A', 1150, 'race']);
});

test('ignore_efforts does not touch official PRs', () => {
  const { runs, races } = ignoreA();
  const prs = [{ distance: '1k' as const, time_s: 175, date: '2026-04-01' }];
  const p = prProgression(runs, { races, prs, ignore_efforts: [{ run: 'A', distance: '1k' }] }, 'all');
  assert.deepEqual(currentPRs(p)['1k'], { date: '2026-04-01', time_s: 175, run_id: null, source: 'official', delta_s: null });
});

test("prProgression 'races' is identical with and without an ignore list", () => {
  const { runs, races } = ignoreA();
  const ignored = prProgression(runs, { races, ignore_efforts: [{ run: 'A', distance: '1k' }, { run: 'A', distance: '5k' }] }, 'races');
  assert.deepEqual(ignored, prProgression(runs, { races }, 'races'));
  assert.equal(ignored['5k']![0]!.run_id, 'A'); // the race is really there
});

// ---- M9 ----
// gap_pct = gap_s / actual_s; strongest and weakest now rank by gap_pct, so a long race no longer wins on seconds alone.
const eqOracle = (prs: Partial<Record<'5k' | '10k' | 'HM', number>>) => {
  const keys = Object.keys(prs) as ('5k' | '10k' | 'HM')[];
  return Object.fromEntries(
    keys.map((k) => {
      const others = keys.filter((x) => x !== k).map((x) => rg(prs[x]!, M[x], M[k]));
      const gap = others.reduce((a, b) => a + b, 0) / others.length - prs[k]!;
      return [k, { gap_s: gap, gap_pct: gap / prs[k]! }];
    }),
  ) as Record<'5k' | '10k' | 'HM', { gap_s: number; gap_pct: number }>;
};
const argBy = (o: Record<string, { gap_s: number; gap_pct: number }>, f: 'gap_s' | 'gap_pct', sign: 1 | -1) =>
  Object.entries(o).reduce((a, b) => (sign * (b[1][f] - a[1][f]) > 0 ? b : a))[0];

test('equivalence gap_pct is gap_s / actual_s for each distance with a gap', () => {
  const prs = { '5k': { time_s: 1200 }, '10k': { time_s: 2500 }, HM: { time_s: 5600 } };
  const e = equivalence(prs);
  for (const k of ['5k', '10k', 'HM'] as const) {
    const d = e.byDistance[k]!;
    assert.ok(Math.abs(d.gap_pct! - d.gap_s! / d.actual_s) < 1e-12, `${k}: ${d.gap_pct}`);
    assert.ok(Math.abs(d.gap_pct! - eqOracle({ '5k': 1200, '10k': 2500, HM: 5600 })[k].gap_pct) < 1e-9, `${k} vs oracle`);
  }
});

test('equivalence with a single PR has gap_pct null', () => {
  assert.equal(equivalence({ '5k': { time_s: 1200 } }).byDistance['5k']!.gap_pct, null);
});

test('weakest is the most negative gap_pct, not the most negative gap_s (10k, not HM)', () => {
  const t = { '5k': 1100, '10k': 2360, HM: 5200 };
  const o = eqOracle(t);
  // Precondition from the oracle: HM loses most seconds (~-66.3 s), the 10k most percent (~-1.48% vs HM ~-1.28%).
  assert.equal(argBy(o, 'gap_s', -1), 'HM');
  assert.equal(argBy(o, 'gap_pct', -1), '10k');
  const e = equivalence({ '5k': { time_s: t['5k'] }, '10k': { time_s: t['10k'] }, HM: { time_s: t.HM } });
  assert.equal(e.weakest, '10k');
});

test('strongest is the largest gap_pct, not the largest gap_s (10k, not HM)', () => {
  const t = { '5k': 1160, '10k': 2300, HM: 5100 };
  const o = eqOracle(t);
  // Precondition from the oracle: HM gains most seconds (~+105.5 s), the 10k most percent (~+2.83% vs HM ~+2.07%).
  assert.equal(argBy(o, 'gap_s', 1), 'HM');
  assert.equal(argBy(o, 'gap_pct', 1), '10k');
  const e = equivalence({ '5k': { time_s: t['5k'] }, '10k': { time_s: t['10k'] }, HM: { time_s: t.HM } });
  assert.equal(e.strongest, '10k');
});

// ---- M10 ----
// countedEfforts: the efforts a run page lists and prProgression('all') counts. A namespace import, so the tests above
// still run while the export is missing.
import * as derive from '../lib/derive.ts';

const counted = (r: RunRecord, o: Parameters<typeof isRace>[1]) => derive.countedEfforts(r, o);

test('countedEfforts: an ignore_efforts entry drops that effort', () => {
  const r = on('2026-03-01', { id: 'g', best_efforts: { '1k': 150, '5k': 1300 } });
  assert.deepEqual(counted(r, { ignore_efforts: [{ run: 'g', distance: '1k' }] }), { '5k': 1300 });
});

test("countedEfforts: an ignore_efforts entry for another run leaves this run's effort", () => {
  const r = on('2026-03-01', { id: 'g', best_efforts: { '1k': 150, '5k': 1300 } });
  assert.deepEqual(counted(r, { ignore_efforts: [{ run: 'other', distance: '1k' }] }), { '1k': 150, '5k': 1300 });
});

test('countedEfforts: a 10K race drops its 10k effort but keeps 5k and 1k', () => {
  const r = on('2026-04-18', { id: 'q', distance_m: 10050, elapsed_s: 2300, best_efforts: { '1k': 200, '5k': 1100, '10k': 2250 } });
  assert.equal(raceTarget(r), '10k');
  assert.deepEqual(counted(r, { races: { add: ['q'] } }), { '1k': 200, '5k': 1100 });
});

test('countedEfforts: a non-race keeps every effort', () => {
  const r = on('2026-04-18', { id: 'q', distance_m: 10050, best_efforts: { '1k': 200, '5k': 1100, '10k': 2250 } });
  assert.equal(isRace(r, {}), false);
  assert.deepEqual(counted(r, {}), { '1k': 200, '5k': 1100, '10k': 2250 });
});

test('countedEfforts: a race with no race target (races.add at 7000 m) keeps every effort', () => {
  const r = on('2026-04-18', { id: 'x7', distance_m: 7000, best_efforts: { '1k': 200, '5k': 1100 } });
  assert.deepEqual(counted(r, { races: { add: ['x7'] } }), { '1k': 200, '5k': 1100 });
});

test('countedEfforts: a named race excluded with races.remove keeps its own-distance effort', () => {
  const r = on('2026-04-18', { id: 'cr', name: 'City 10K', distance_m: 10000, best_efforts: { '5k': 1100, '10k': 2250 } });
  assert.equal(isRace(r, {}), true, 'precondition: the name alone makes it a race');
  assert.deepEqual(counted(r, { races: { remove: ['cr'] } }), { '5k': 1100, '10k': 2250 });
});

test('countedEfforts: an official PR on the race date still drops the own-distance effort', () => {
  const r = on('2026-04-18', { id: 'q', distance_m: 10050, best_efforts: { '5k': 1100, '10k': 2218 } });
  const o = { races: { add: ['q'] }, prs: [{ distance: '10k' as const, time_s: 2234, date: '2026-04-18' }] };
  assert.deepEqual(counted(r, o), { '5k': 1100 });
});

test("countedEfforts: does not change the run's best_efforts", () => {
  const r = on('2026-04-18', { id: 'q', distance_m: 10050, best_efforts: { '1k': 200, '10k': 2250 } });
  counted(r, { races: { add: ['q'] }, ignore_efforts: [{ run: 'q', distance: '1k' }] });
  assert.deepEqual(r.best_efforts, { '1k': 200, '10k': 2250 });
});

test("'all': a race's own-distance GPS effort (2200) faster than its elapsed (2240) gives the race time, not the effort", () => {
  const r = on('2026-04-18', { id: 'q', distance_m: 10050, elapsed_s: 2240, best_efforts: { '5k': 1090, '10k': 2200 } });
  const p = prProgression([r], { races: { add: ['q'] } }, 'all');
  assert.deepEqual(p['10k'], [{ date: '2026-04-18', time_s: 2240, run_id: 'q', source: 'race', delta_s: null }]);
  assert.deepEqual(currentPRs(p)['10k'], { date: '2026-04-18', time_s: 2240, run_id: 'q', source: 'race', delta_s: null });
});

test("'all': a race's shorter efforts still count (5k effort inside a 10K race)", () => {
  const r = on('2026-04-18', { id: 'q', distance_m: 10050, elapsed_s: 2240, best_efforts: { '5k': 1090, '10k': 2200 } });
  assert.deepEqual(prProgression([r], { races: { add: ['q'] } }, 'all')['5k'], [{ date: '2026-04-18', time_s: 1090, run_id: 'q', source: 'effort', delta_s: null }]);
});

test("'all': with an official result on the race date, the 10k step is the official time, not the faster GPS effort", () => {
  const r = on('2026-04-18', { id: 'q', distance_m: 10081, elapsed_s: 2237, best_efforts: { '10k': 2218 } });
  const o = { races: { add: ['q'] }, prs: [{ distance: '10k' as const, time_s: 2234, date: '2026-04-18' }] };
  assert.deepEqual(prProgression([r], o, 'all')['10k'], [{ date: '2026-04-18', time_s: 2234, run_id: null, source: 'official', delta_s: null }]);
});

test("'all': a races.remove run's own-distance effort still counts", () => {
  const r = on('2026-04-18', { id: 'cr', name: 'City 10K', distance_m: 10000, elapsed_s: 2300, best_efforts: { '10k': 2250 } });
  assert.deepEqual(prProgression([r], { races: { remove: ['cr'] } }, 'all')['10k'], [{ date: '2026-04-18', time_s: 2250, run_id: 'cr', source: 'effort', delta_s: null }]);
});

// ---- M10 review fixes ----
test('officialFor: same day and the nearest distance within 10 %; another distance that day is not matched', () => {
  const o = { prs: [{ distance: '1500m' as const, time_s: 262, date: '2026-06-01' }, { distance: '5k' as const, time_s: 990, date: '2026-06-01' }] };
  assert.equal(derive.officialFor(on('2026-06-01', { distance_m: 1609 }), o)?.distance, '1500m'); // a 1500 m the GPS measured as a mile
  assert.equal(derive.officialFor(on('2026-06-01', { distance_m: 5040 }), o)?.distance, '5k');
  assert.equal(derive.officialFor(on('2026-06-01', { distance_m: 10000 }), o), undefined);
  assert.equal(derive.officialFor(on('2026-06-02', { distance_m: 1500 }), o), undefined);
});

test('a 5K race on a track-meet day keeps its own step when the meet has an official 1500 m', () => {
  const r = on('2026-06-01', { id: 'k5', name: 'Meet 5K', distance_m: 5020, elapsed_s: 1000, best_efforts: { '5k': 990 } });
  const o = { prs: [{ distance: '1500m' as const, time_s: 262, date: '2026-06-01' }] };
  for (const mode of ['races', 'all'] as const) {
    assert.deepEqual(prProgression([r], o, mode)['5k']?.map((s) => [s.time_s, s.source, s.run_id]), [[1000, 'race', 'k5']], mode);
  }
});

test('countedEfforts: a treadmill run counts no GPS efforts', () => {
  assert.deepEqual(derive.countedEfforts(run({ sport: 'treadmill', best_efforts: { '1k': 170 } }), {}), {});
});

test('raceStep: the races-mode step a race set, and whether it is still current', () => {
  const a = on('2026-04-01', { id: 'a', name: 'Spring 5K', distance_m: 5000, elapsed_s: 1100 });
  const b = on('2026-05-01', { id: 'b', name: 'May 5K', distance_m: 5000, elapsed_s: 1050 });
  const p = prProgression([a, b], {}, 'races');
  assert.deepEqual(derive.raceStep(a, {}, p) && { d: derive.raceStep(a, {}, p)!.distance, c: derive.raceStep(a, {}, p)!.current }, { d: '5k', c: false });
  assert.equal(derive.raceStep(b, {}, p)!.current, true);
  const o = { prs: [{ distance: '10k' as const, time_s: 2234, date: '2026-04-18' }] };
  const c = on('2026-04-18', { id: 'c', name: 'City 10K', distance_m: 10080, elapsed_s: 2237 });
  assert.equal(derive.raceStep(c, o, prProgression([c], o, 'races'))!.step.source, 'official');
});

// Predictions use every recent race, even when it did not set a record.
test('a newer slower 5K outweighs an older record, without counting its watch time twice', () => {
  const o = { prs: [{ date: '2026-01-01', distance: '5k' as const, time_s: 1000 }] };
  const runs = [on('2026-01-01', { name: 'First 5K', distance_m: 5000, elapsed_s: 1020 }),
    on('2026-04-01', { name: 'Spring 5K', distance_m: 5000, elapsed_s: 1060 })];
  const prog = prProgression(runs, o, 'races');
  const e = derive.predictedTimes(runs, o, prog, ['5k'], '2026-04-01', {}).byDistance['5k']!;
  assert.equal(e.actual_s, 1000);
  assert.equal(e.predicted_s, 1040);
  assert.equal(e.potential_s, 1000);
});

test('predictions ignore future, hidden, non-race and stale performances', () => {
  const o = { hidden: ['hidden'], prs: [{ date: '2024-01-01', distance: '5k' as const, time_s: 1000 }] };
  const runs = [on('2026-01-01', { id: 'hidden', name: 'First 5K', distance_m: 5000 }),
    on('2026-04-01', { name: 'Spring 5K', distance_m: 5000 }),
    on('2026-01-01', { best_efforts: { '5k': 900 } })];
  const e = derive.predictedTimes(runs, o, prProgression(runs, o, 'races'), ['5k'], '2026-02-01', {});
  assert.deepEqual(e.byDistance['5k'], { actual_s: 1000, predicted_s: null, potential_s: 1000 });
});

test('an unusually slow finish does not dominate a projection from a competitive 10K', () => {
  const o = { prs: [{ date: '2026-01-01', distance: '10k' as const, time_s: 2200 },
    { date: '2026-01-20', distance: 'HM' as const, time_s: 8000 }] };
  const e = derive.predictedTimes([], o, prProgression([], o, 'races'), ['HM'], '2026-02-01', {});
  assert.deepEqual(Object.keys(e.byDistance), ['HM']);
  assert.ok(Math.abs(e.byDistance.HM!.predicted_s! - riegel(2200, 10000, 21097.5)) < 0.01);
});

test('a training break changes current form without changing race-ready potential', () => {
  const o = { prs: [{ date: '2026-12-05', distance: '1500m' as const, time_s: 262 }] };
  const runs = [on('2026-11-20', { id: 'session' })];
  const estimate = (date: string) => predicted(date).byDistance['1500m']!;
  const predicted = (date: string) => derive.predictedTimes(runs, o, prProgression(runs, o, 'races'), ['1500m'], date, { session: 'interval' });
  assert.equal(estimate('2026-12-10').predicted_s, 262);
  assert.ok(estimate('2026-12-19').predicted_s! > 262);
  assert.equal(estimate('2026-12-19').potential_s, 262);
  assert.equal(estimate('2027-01-10').predicted_s, null);
});

test('one unusually fast record cannot pull race-ready form away from repeat performances', () => {
  const o = { prs: [1000, 1000, 800].map((time_s, i) => ({ date: '2026-01-0' + (i + 1), distance: '5k' as const, time_s })) };
  const e = derive.predictedTimes([], o, prProgression([], o, 'races'), ['5k'], '2026-01-04', {}).byDistance['5k']!;
  assert.equal(e.actual_s, 800);
  assert.equal(Math.round(e.predicted_s!), 1000);
  assert.equal(e.potential_s, 800);
});

test('four-month potential uses sustained training and trend, independently of current form', () => {
  const runs = Array.from({ length: 24 }, (_, i) => on(new Date(Date.UTC(2026, 11, 19 - 7 * i)).toISOString().slice(0, 10)));
  const workouts = Object.fromEntries(runs.map(r => [r.id, 'threshold']));
  const project = (times: number[], log = runs, kinds = workouts) => {
    const prs = times.map((time_s, i) => ({ date: ['2026-01-01', '2026-07-01', '2026-12-01'][i]!, distance: '5k' as const, time_s }));
    const prog = prProgression(log, { prs }, 'races');
    return derive.predictedTimes(log, { prs }, prog, ['5k'], '2026-12-19', kinds).byDistance['5k']!;
  };
  const times = [1100, 1050, 1000];
  const full = project(times);
  assert.ok(full.potential_s < 1000 && full.potential_s > 1000 - 100 * 120 / 334);
  assert.equal(project(times, runs, {}).potential_s, 1000);
  assert.equal(project(times, runs, {}).predicted_s, full.predicted_s);
  assert.ok(project(times, runs.slice(3)).potential_s > full.potential_s);
  assert.ok(project(times, runs.map((r, i) => i < 12 ? { ...r, distance_m: 2500 } : r)).potential_s > full.potential_s);
  assert.equal(project([1000, 1050, 1100]).potential_s, 1000);
  assert.equal(project([1000]).potential_s, 1000);
});

test('other distances can support a projection without changing the actual record', () => {
  const o = { prs: [{ date: '2026-01-01', distance: '10k' as const, time_s: 2300 },
    { date: '2026-11-30', distance: '5k' as const, time_s: 1000 }] };
  const row = derive.predictedTimes([], o, prProgression([], o, 'races'), ['10k'], '2026-12-01', {}).byDistance['10k']!;
  assert.equal(row.actual_s, 2300);
  assert.ok(row.potential_s < row.actual_s && row.potential_s <= row.predicted_s!);
});

test('a short comeback jog does not erase a three-week break, and normal training clears it', () => {
  const o = { prs: [{ date: '2026-11-30', distance: '5k' as const, time_s: 1000 }] };
  const before = Array.from({ length: 28 }, (_, i) => on(new Date(Date.UTC(2026, 10, 30 - i)).toISOString().slice(0, 10)));
  const after = Array.from({ length: 14 }, (_, i) => on(new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10)));
  const short = on('2026-12-21', { distance_m: 1000 });
  const workouts = Object.fromEntries([...before, ...after].filter((_, i) => i % 3 === 0).map(r => [r.id, 'interval']));
  const estimate = (date: string, resumed: RunRecord[]) => derive.predictedTimes(
    [...before, ...resumed], o, prProgression([], o, 'races'), ['5k'], date, workouts
  ).byDistance['5k']!.predicted_s!;
  const resting = estimate('2026-12-21', []);
  const first = estimate('2026-12-21', [short]);
  assert.ok(first <= resting && first > resting - 5);
  assert.ok(estimate('2026-12-27', after) < first);
  assert.equal(Math.round(estimate('2027-01-03', after)), 1000);
});

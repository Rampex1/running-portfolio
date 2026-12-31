// Workout kinds from descriptions (his rule, 2026-12-08): 1000 m+ or 4 min+ reps under 4:00 /km are threshold,
// shorter faster reps are intervals, anything else is easy. Descriptions below are made up in his usual shapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classify, dayEffort, features, kindTime, predict, segments, train, type Kind, type Model } from '../lib/workouts.ts';

test('long reps under 4:00 /km are threshold', () => {
  assert.equal(classify('3x 10min @3:35 r: 2min'), 'threshold');
  assert.equal(classify('4x 2k @3:30, 3:31 r: 90s'), 'threshold');
  assert.equal(classify('1k @3:20\n1k @3:22\n1k @3:25'), 'threshold');
  assert.equal(classify('5x 4min @3:40'), 'threshold');
});

test('short fast reps are intervals', () => {
  assert.equal(classify('10x 400m in 72, 71, 70 r: 60s'), 'interval');
  assert.equal(classify('6x 2min @3:05 r: 1min'), 'interval');
  assert.equal(classify('8x 800m @3:10'), 'interval');
  assert.equal(classify('12x 200m in 34'), 'interval');
  assert.equal(classify('4x 5x 200m avg 35 r: 1-4'), 'interval'); // nested sets
  assert.equal(classify('10x 45s @3:15 r: 15s'), 'interval'); // reps in seconds
});

test('"17min @3:50" is 17 minutes, not "17m in"', () => {
  assert.equal(classify('17min @3:50'), 'threshold');
  assert.equal(classify('10min @3:52 r: 3\n10x 45s @3:15 r: 15s'), 'threshold');
});

test('a mixed session goes to the kind with more work', () => {
  assert.equal(classify('3x 2k @3:30\n4x 200m in 33'), 'threshold');
  assert.equal(classify('12x 400m @3:00\n1x 1k @3:35'), 'interval');
});

test('easy: no reps, slow reps, notes, mentions, strides, nothing', () => {
  for (const d of [null, '', '64 training load\n-- from COROS', 'so cold', 'with [strava://athletes/1/2]Someone', 'including 6x strides', '3x 2k @4:30', '2k warmup', 'accidental 5k pb', '150 bpm', '30 min jog\n12x 90m stride', '20 min warmup\n20 min sprints'])
    assert.equal(classify(d), 'easy', String(d));
});

test('kindTime adds running time per kind since a date and leaves races out', () => {
  const runs = [
    { id: 'a', start: '2026-05-01T08:00:00Z', moving_s: 3600 },
    { id: 'b', start: '2026-05-02T08:00:00Z', moving_s: 1800 },
    { id: 'c', start: '2026-05-03T08:00:00Z', moving_s: 1200 },
    { id: 'old', start: '2025-01-01T08:00:00Z', moving_s: 999 },
    { id: 'race', start: '2026-05-04T08:00:00Z', moving_s: 4000 },
  ];
  assert.deepEqual(kindTime(runs, { b: 'interval', c: 'threshold' }, '2026-01-01', (id) => id === 'race'), { easy: 3600, interval: 1800, threshold: 1200 });
});

// ---- classifier (2026-12-08): rep features from 30 s pace buckets, softmax regression trained on note labels ----

test('segments: runs of buckets under the limit, one stray bucket bridged, a time gap splits', () => {
  const at = (paces: number[], from = 0) => paces.map((p, i) => [from + 30 * i, p] as [number, number]);
  assert.deepEqual(segments(at([300, 220, 220, 300, 300]), 240), [60]);
  assert.deepEqual(segments(at([220, 220, 255, 220, 300]), 240), [120]); // 255 is GPS noise inside the rep
  assert.deepEqual(segments(at([220, 220, 300, 300, 220]), 240), [60, 30]);
  assert.deepEqual(segments([...at([220, 220]), ...at([220], 600)], 240), [60, 30]); // a pause ends the rep
});

// Made-up runs: easy at ~5:00, threshold as 3 x 10 min at ~3:40, intervals as 10 x 1 min at ~3:10, 1 min jog between.
function run(kind: Kind, seed: number) {
  const wobble = (i: number) => ((seed * 31 + i * 17) % 11) - 5;
  const paces: number[] = [];
  const jog = (n: number) => { for (let i = 0; i < n; i++) paces.push(300 + wobble(paces.length)); };
  jog(20);
  if (kind === 'threshold') for (let r = 0; r < 3; r++) { for (let i = 0; i < 20; i++) paces.push(220 + wobble(paces.length)); jog(4); }
  if (kind === 'interval') for (let r = 0; r < 10; r++) { paces.push(190 + wobble(paces.length), 190 + wobble(paces.length)); jog(2); }
  if (kind === 'easy') jog(60);
  jog(20);
  const series = paces.map((p, i) => [30 * i, p] as [number, number]);
  return { pace_series: series, hr_series: series.map(([t, p]) => [t, Math.round(400 - p / 2)] as [number, number]), moving_s: 30 * paces.length, distance_m: series.reduce((a, [, p]) => a + 30000 / p, 0), sport: 'run' };
}

test('train then predict tells made-up easy, threshold and interval runs apart', () => {
  const kinds: Kind[] = ['easy', 'threshold', 'interval'];
  const seen = kinds.flatMap((k) => [1, 2, 3, 4, 5, 6].map((s) => ({ k, r: run(k, s) })));
  const m = train(seen.map((d) => features(d.r)), seen.map((d) => d.k), { iters: 500 });
  for (const k of kinds) for (const s of [7, 8]) assert.equal(predict(m, run(k, s)), k, `${k} #${s}`);
});

test('the committed model has one weight per feature and one row per kind', () => {
  const m = JSON.parse(readFileSync(new URL('../data/workout-model.json', import.meta.url), 'utf8')) as Model;
  const f = features(run('easy', 1)).length;
  assert.equal(m.mu.length, f, 'features changed: rerun scripts/label-workouts.ts');
  assert.equal(m.sd.length, f);
  assert.equal(m.W.length, 3);
  for (const w of m.W) assert.equal(w.length, f + 1);
});

test('dayEffort keeps the hardest run of each day: race > interval > threshold > easy', () => {
  const runs = [
    { id: 'a', start: '2026-05-01T07:00:00-04:00' }, { id: 'b', start: '2026-05-01T18:00:00-04:00' },
    { id: 'c', start: '2026-05-02T07:00:00-04:00' }, { id: 'd', start: '2026-05-02T18:00:00-04:00' },
    { id: 'e', start: '2026-05-03T07:00:00-04:00' },
  ];
  const kind = { a: 'interval', b: 'easy', c: 'threshold', d: 'race', e: 'easy' } as const;
  assert.deepEqual(dayEffort(runs, (id) => kind[id as keyof typeof kind]), { '2026-05-01': 'interval', '2026-05-02': 'race', '2026-05-03': 'easy' });
});

test('minute shorthand and multiplication signs keep the four-minute boundary', () => {
  assert.equal(classify("6 × 3' @3:15"), 'interval');
  assert.equal(classify('4×4′ @3:40'), 'threshold');
  assert.equal(classify('6 × 400m in 72'), 'interval');
  assert.equal(classify('4 × 4’ @4:05'), 'easy');
});

test('pace still distinguishes workouts when the heart-rate sensor is missing', () => {
  const m: Model = JSON.parse(readFileSync(new URL('../data/workout-model.json', import.meta.url), 'utf8'));
  for (const k of ['easy', 'threshold', 'interval'] as const) {
    assert.equal(predict(m, { ...run(k, 1), hr_series: [] }), k);
  }
});

test('strides at the end of an easy run keep it easy; the same bursts mid-run, or a long fast finish, do not count as strides', async () => {
  const { strides } = await import('../lib/workouts.ts');
  const run = (fast: number[]) => ({ pace_series: Array.from({ length: 100 }, (_, i): [number, number] => [i * 30, fast.includes(i) ? 200 : 325]) });
  assert.equal(strides(run([88, 91, 94, 97])), true);
  assert.equal(strides(run([40, 43, 46, 49])), false);
  assert.equal(strides(run([88, 89, 90, 91, 92, 93, 94, 95, 96])), false);
  assert.equal(strides(run([])), false);
  assert.equal(strides({ pace_series: [] }), false);
});

// Workout kinds from descriptions (his rule, 2026-12-08): 1000 m+ or 4 min+ reps under 4:00 /km are threshold,
// shorter faster reps are intervals, anything else is easy. Descriptions below are made up in his usual shapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, kindTime } from '../lib/workouts.ts';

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
  for (const d of [null, '', '64 training load\n-- from COROS', 'so cold', 'with [strava://athletes/1/2]Someone', 'including 6x strides', '3x 2k @4:30', '2k warmup', 'accidental 5k pb', '150 bpm'])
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

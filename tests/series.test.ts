import { test } from 'node:test';
import assert from 'node:assert/strict';
import { series } from '../lib/series.ts';

type P = { t: number; dist?: number; hr?: number };
const at1Hz = (n: number, f: (t: number) => Omit<P, 't'>): P[] => Array.from({ length: n }, (_, t) => ({ t, ...f(t) }));

test('95 s of 1 Hz data gives 4 buckets starting at 0, 30, 60, 90', () => {
  const s = series(at1Hz(95, (t) => ({ dist: t * 4, hr: 140 })));
  assert.deepEqual(s.hr_series.map(([t]) => t), [0, 30, 60, 90]);
  assert.deepEqual(s.pace_series.map(([t]) => t), [0, 30, 60, 90]);
});

test('HR is the rounded mean within each 30 s bucket', () => {
  const hr = (t: number) => (t < 10 ? 130 : t < 30 ? 100 : t < 60 ? 121 : 150);
  const s = series(at1Hz(90, (t) => ({ dist: t * 4, hr: hr(t) })));
  assert.deepEqual(s.hr_series, [
    [0, 110],
    [30, 121],
    [60, 150],
  ]);
});

test('HR values in the series are integers', () => {
  const s = series(at1Hz(30, (t) => ({ dist: t * 4, hr: t % 3 === 0 ? 141 : 140 })));
  assert.deepEqual(s.hr_series, [[0, 140]]);
});

test('constant 4 m/s gives a pace of 250 s/km', () => {
  const s = series(at1Hz(120, (t) => ({ dist: t * 4 })));
  assert.equal(s.pace_series.length, 4);
  for (const [, pace] of s.pace_series) assert.ok(Math.abs(pace - 250) <= 1, `pace ${pace}`);
});

test('standing still gives pace 0', () => {
  const s = series(at1Hz(60, () => ({ dist: 0, hr: 90 })));
  assert.deepEqual(s.pace_series, [
    [0, 0],
    [30, 0],
  ]);
});

test('a stop after moving gives pace 0 only for the still bucket', () => {
  const s = series(at1Hz(90, (t) => ({ dist: Math.min(t, 30) * 4 })));
  const paces = s.pace_series.map(([, p]) => p);
  assert.ok(Math.abs(paces[0]! - 250) <= 1, `first ${paces[0]}`);
  assert.equal(paces[2], 0);
});

test('step parameter changes the bucket size', () => {
  const s = series(at1Hz(95, (t) => ({ dist: t * 4, hr: 140 })), 60);
  assert.deepEqual(s.hr_series.map(([t]) => t), [0, 60]);
});

test('no points gives empty series', () => {
  assert.deepEqual(series([]), { hr_series: [], pace_series: [] });
});

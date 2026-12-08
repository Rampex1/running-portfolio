import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestEfforts, splitKm, splits } from '../lib/efforts.ts';
import { pacedPoints } from './helpers/fit.ts';

const close = (actual: number | undefined, expected: number, tol: number, what: string) =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) <= tol, `${what}: got ${actual}, want ${expected}±${tol}`);

// 12 km at 4:00/km, except km 3-8 at 3:30/km.
const MIXED = pacedPoints([
  { m: 3000, s: 720 },
  { m: 5000, s: 1050 },
  { m: 4000, s: 960 },
]);

test('mixed 12 km: 5k is the 3:30/km stretch', () => {
  close(bestEfforts(MIXED)['5k'], 1050, 1, '5k');
});

test('mixed 12 km: 1k is 210 s', () => {
  close(bestEfforts(MIXED)['1k'], 210, 1, '1k');
});

test('mixed 12 km: 1mi is 1609.34 m at 3:30/km', () => {
  close(bestEfforts(MIXED)['1mi'], 1609.34 * 0.21, 1, '1mi');
});

test('mixed 12 km: 10k is the fast 5 km plus 5 km at 4:00/km', () => {
  close(bestEfforts(MIXED)['10k'], 1050 + 1200, 1, '10k');
});

test('mixed 12 km: only 1k, 1mi, 5k and 10k are present (no HM, M or 1500m)', () => {
  assert.deepEqual(Object.keys(bestEfforts(MIXED)).sort(), ['10k', '1k', '1mi', '5k']);
});

test('best effort values are integer seconds', () => {
  for (const v of Object.values(bestEfforts(MIXED))) assert.ok(Number.isInteger(v), `${v}`);
});

test('exactly 5000 m gives a 5k equal to the whole run', () => {
  const pts = pacedPoints([{ m: 5000, s: 1250 }]);
  assert.equal(bestEfforts(pts)['5k'], 1250);
});

test('4999 m gives no 5k', () => {
  const e = bestEfforts(pacedPoints([{ m: 4999, s: 1250 }]));
  assert.equal(e['5k'], undefined);
  assert.ok('1k' in e);
});

test('best efforts use elapsed time, including a pause inside the window', () => {
  // 1000 m with an unavoidable 60 s stop halfway.
  const pts = pacedPoints([{ m: 500, s: 125 }, { m: 0, s: 60 }, { m: 500, s: 125 }]);
  close(bestEfforts(pts)['1k'], 310, 1, '1k');
});

test('a custom distance list is honoured', () => {
  const e = bestEfforts(MIXED, [{ key: '2k', m: 2000, bestEffort: true, raceTarget: false }] as never);
  assert.deepEqual(Object.keys(e), ['2k']);
  close(e['2k'], 420, 1, '2k');
});

test('no points gives no best efforts', () => {
  assert.deepEqual(bestEfforts([]), {});
});

// 2.5 km: km 1 in 240 s at HR 150, km 2 in 300 s at HR 160, last 0.5 km in 120 s at HR 170;
// altitude climbs 2 m per 100 m.
const SPLIT_RUN = pacedPoints([
  { m: 1000, s: 240, hr: 150 },
  { m: 1000, s: 300, hr: 160 },
  { m: 500, s: 120, hr: 170 },
]).map((p) => ({ ...p, alt: 10 + p.dist * 0.02 }));

test('2.5 km gives two full splits plus a 0.5 km partial', () => {
  assert.deepEqual(splits(SPLIT_RUN).map((s) => s.km), [1, 2, 0.5]);
});

test('split times match the paces and are integers', () => {
  assert.deepEqual(splits(SPLIT_RUN).map((s) => s.s), [240, 300, 120]);
});

test('split times sum to the total elapsed time', () => {
  const sum = splits(SPLIT_RUN).reduce((a, s) => a + s.s, 0);
  close(sum, 660, 1, 'sum');
});

test('split HR is the average HR within each split', () => {
  const s = splits(SPLIT_RUN);
  close(s[0]!.hr, 150, 0.5, 'hr 1');
  close(s[1]!.hr, 160, 0.5, 'hr 2');
  close(s[2]!.hr, 170, 0.5, 'hr partial');
});

test('split elev_m is the elevation change within each split', () => {
  const s = splits(SPLIT_RUN);
  close(s[0]!.elev_m, 20, 1, 'elev 1');
  close(s[1]!.elev_m, 20, 1, 'elev 2');
  close(s[2]!.elev_m, 10, 1, 'elev partial');
});

test('split crossing times are interpolated between samples', () => {
  // The 1 km mark is reached at t = 210.4 s, between two 1 Hz samples.
  const s = splits(pacedPoints([{ m: 1000, s: 210.4 }, { m: 1000, s: 240 }]));
  assert.deepEqual(s.map((x) => x.s), [210, 240]);
});

test('a trailing 30 m gives no partial split', () => {
  const s = splits(pacedPoints([{ m: 2030, s: 500 }]));
  assert.deepEqual(s.map((x) => x.km), [1, 2]);
});

test('a trailing 50 m gives a partial split of 0.05 km', () => {
  const s = splits(pacedPoints([{ m: 2050, s: 500 }]));
  assert.deepEqual(s.map((x) => x.km), [1, 2, 0.05]);
});

test('a partial split km is rounded to 2 decimals', () => {
  const s = splits(pacedPoints([{ m: 1234.567, s: 300 }]));
  assert.deepEqual(s.map((x) => x.km), [1, 0.23]);
});

test('splits without HR data have no hr', () => {
  const s = splits(pacedPoints([{ m: 2000, s: 480 }]));
  assert.equal(s.length, 2);
  assert.equal(s[0]!.hr, undefined);
});

test('a run under 50 m gives no splits; no points gives no splits', () => {
  assert.deepEqual(splits(pacedPoints([{ m: 40, s: 10 }])), []);
  assert.deepEqual(splits([]), []);
});

// M10 implementation: a full split's km is its index, so its length is 1 km; the last partial split's km is its length.
test('splitKm: full splits are 1 km whatever their index; a partial split is its own length', () => {
  assert.deepEqual([{ km: 1 }, { km: 2 }, { km: 21 }, { km: 0.49 }, { km: 0.05 }].map(splitKm), [1, 1, 1, 0.49, 0.05]);
});

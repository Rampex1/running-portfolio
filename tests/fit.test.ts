import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFit } from '../lib/fit.ts';
import { makeFit } from './helpers/fit.ts';
import type { FitPoint } from './helpers/fit.ts';

const START = new Date('2026-11-30T14:02:11Z');

const POINTS: FitPoint[] = [
  { t: 0, lat: 45.0, lon: -73.0, dist: 0, hr: 120, alt: 50 },
  { t: 1, lat: 45.00004, lon: -73.00001, dist: 4.5, hr: 125, alt: 50.4 },
  { t: 2, dist: 9, hr: 130, alt: 51 }, // GPS dropout
  { t: 3, lat: 45.00012, lon: -73.00003, dist: 13.5, hr: 135, alt: 51.2 },
  { t: 4, lat: 45.00016, lon: -73.00004, dist: 18 }, // no HR, no altitude
];
const TOTALS = {
  distance_m: 18,
  elapsed_s: 4,
  moving_s: 3,
  elev_gain_m: 2,
  avg_hr: 128,
  max_hr: 135,
  avg_running_cadence: 88,
};

const parsed = () => parseFit(makeFit({ start: START, points: POINTS, totals: TOTALS, subSport: 'trail' }));

test('a synthetic FIT round-trips start, sport and totals', () => {
  const a = parsed();
  assert.equal(a.start.getTime(), START.getTime());
  assert.equal(a.sport, 'running');
  assert.equal(a.subSport, 'trail');
  assert.deepEqual(a.totals, TOTALS);
});

test('a synthetic FIT round-trips every record as a point with t in seconds since start', () => {
  const a = parsed();
  assert.equal(a.points.length, POINTS.length);
  assert.deepEqual(a.points.map((p) => p.t), [0, 1, 2, 3, 4]);
  a.points.forEach((p, i) => assert.ok(Math.abs((p.dist ?? NaN) - POINTS[i]!.dist!) < 0.01, `dist ${i}`));
  assert.deepEqual(a.points.map((p) => p.hr), [120, 125, 130, 135, undefined]);
  assert.ok(Math.abs((a.points[1]!.alt ?? NaN) - 50.4) < 0.25);
});

test('GPS is converted from semicircles to degrees', () => {
  const p = parsed().points[1]!;
  assert.ok(Math.abs((p.lat ?? NaN) - 45.00004) < 1e-6, `lat ${p.lat}`);
  assert.ok(Math.abs((p.lon ?? NaN) - -73.00001) < 1e-6, `lon ${p.lon}`);
});

test('a record without a position has undefined lat and lon', () => {
  const p = parsed().points[2]!;
  assert.equal(p.lat, undefined);
  assert.equal(p.lon, undefined);
});

test('missing record values stay undefined, never 0', () => {
  const p = parsed().points[4]!;
  assert.equal(p.hr, undefined);
  assert.equal(p.alt, undefined);
});

test('missing session totals stay undefined', () => {
  const a = parseFit(makeFit({ start: START, points: [{ t: 0, dist: 0 }, { t: 10, dist: 40 }] }));
  assert.equal(a.totals.distance_m, 40);
  assert.equal(a.totals.elapsed_s, 10);
  assert.equal(a.totals.elev_gain_m, undefined);
  assert.equal(a.totals.avg_hr, undefined);
  assert.equal(a.totals.max_hr, undefined);
  assert.equal(a.totals.avg_running_cadence, undefined);
});

test('points are sorted by t even when records are out of order', () => {
  const a = parseFit(
    makeFit({ start: START, points: [{ t: 0, dist: 0 }, { t: 2, dist: 8 }, { t: 1, dist: 4 }] }),
  );
  assert.deepEqual(a.points.map((p) => p.t), [0, 1, 2]);
});

test('random bytes throw', () => {
  const bytes = new Uint8Array(256);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 7919 + 13) % 256;
  assert.throws(() => parseFit(bytes));
});

test('empty input throws', () => {
  assert.throws(() => parseFit(new Uint8Array(0)));
});

test('a corrupted CRC throws', () => {
  const bytes = makeFit({ start: START, points: POINTS, totals: TOTALS });
  bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 0xff;
  assert.throws(() => parseFit(bytes));
});

test('a corrupted data byte (CRC mismatch) throws', () => {
  const bytes = makeFit({ start: START, points: POINTS, totals: TOTALS });
  const i = Math.floor(bytes.length / 2);
  bytes[i] = bytes[i]! ^ 0x01;
  assert.throws(() => parseFit(bytes));
});

test('a truncated file throws', () => {
  const bytes = makeFit({ start: START, points: POINTS, totals: TOTALS });
  assert.throws(() => parseFit(bytes.slice(0, bytes.length - 10)));
});

test('a FIT with no running session throws', () => {
  assert.throws(() => parseFit(makeFit({ start: START, sport: 'cycling', points: POINTS })));
});

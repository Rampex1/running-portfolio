// Review round (M2): fail-closed privacy inputs, GPS glitches, and FIT/distance robustness.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trimRoute, validateZones, type Zone } from '../lib/privacy.ts';
import { bestEfforts, splits } from '../lib/efforts.ts';
import { parseFit, type Activity, type Point } from '../lib/fit.ts';
import { buildRun } from '../lib/run.ts';
import { findDuplicate } from '../lib/dedupe.ts';
import { FAR_ZONE, ZONE_ON_LINE, distM, lineRoute, loopRoute, makeFit, pacedPoints, toLatLon } from './helpers/fit.ts';

const minDist = (segs: { lat: number; lon: number }[][], p: { lat: number; lon: number }) =>
  Math.min(...segs.flat().map((q) => distM(p, q)));

test('a zone without a usable lat/lon fails closed', () => {
  assert.throws(() => validateZones([{ lat: 45, lng: -73, radius_m: 600 } as unknown as Zone]));
  assert.throws(() => validateZones([{ lat: Number.NaN, lon: -73, radius_m: 600 }]));
  assert.throws(() => validateZones([{ lat: 95, lon: -73, radius_m: 600 }]));
  assert.throws(() => validateZones([{ lat: 45, lon: -190, radius_m: 600 }]));
  assert.throws(() => trimRoute(lineRoute(), { zones: [{ lat: 45, lng: -73, radius_m: 600 } as unknown as Zone] }));
});

test('an invalid trimM fails closed (0, negative, NaN, below 200)', () => {
  for (const trimM of [0, -1, Number.NaN, 150, Infinity]) {
    assert.throws(() => trimRoute(lineRoute(), { trimM, zones: [FAR_ZONE] }), `trimM ${trimM}`);
  }
});

test('a wild first fix does not move the start trim', () => {
  const pts: Point[] = lineRoute();
  const realStart = { lat: pts[0]!.lat!, lon: pts[0]!.lon! };
  pts.unshift({ t: -1, ...toLatLon(-2800, 0) }); // stale fix 2.8 km away, 1 s earlier
  const segs = trimRoute(pts, { zones: [FAR_ZONE] });
  assert.ok(minDist(segs, realStart) > 200, `kept ${minDist(segs, realStart)} m from the real start`);
});

test('a short cluster of stale fixes at the start does not move the start trim', () => {
  const pts: Point[] = lineRoute();
  const realStart = { lat: pts[0]!.lat!, lon: pts[0]!.lon! };
  pts.unshift(...[-4, -3, -2, -1].map((t) => ({ t, ...toLatLon(5000, 5000) })));
  const segs = trimRoute(pts, { zones: [FAR_ZONE] });
  assert.ok(minDist(segs, realStart) > 200);
});

test('a wild last fix does not move the end trim', () => {
  const pts: Point[] = lineRoute();
  const last = pts[pts.length - 1]!;
  const realEnd = { lat: last.lat!, lon: last.lon! };
  pts.push({ t: last.t + 1, ...toLatLon(-9000, 3000) });
  const segs = trimRoute(pts, { zones: [FAR_ZONE] });
  assert.ok(minDist(segs, realEnd) > 200);
});

test('a single mid-run GPS spike is dropped and does not split the route', () => {
  const pts: Point[] = lineRoute();
  const spike = toLatLon(3000, 4000);
  pts[700] = { ...pts[700]!, ...spike };
  const segs = trimRoute(pts, { zones: [FAR_ZONE] });
  assert.equal(segs.length, 1);
  assert.ok(minDist(segs, spike) > 1000);
});

test('non-finite coordinates are not treated as fixes', () => {
  const pts: Point[] = lineRoute();
  const last = pts[pts.length - 1]!;
  pts.push({ t: last.t + 1, lat: Number.NaN, lon: Number.NaN });
  const segs = trimRoute(pts, { zones: [FAR_ZONE] });
  assert.ok(minDist(segs, { lat: last.lat!, lon: last.lon! }) > 200);
});

test('a GPS dropout across a zone splits the route (no chord through the zone)', () => {
  const pts: Point[] = lineRoute().filter((p) => distM(p, ZONE_ON_LINE) > ZONE_ON_LINE.radius_m + 50);
  const segs = trimRoute(pts, { zones: [ZONE_ON_LINE] });
  assert.equal(segs.length, 2);
});

test('kept points clear trimM and zone radii by at least 1 m (room for polyline rounding)', () => {
  const pts = loopRoute();
  const segs = trimRoute(pts, { zones: [FAR_ZONE] });
  assert.ok(minDist(segs, { lat: pts[0]!.lat, lon: pts[0]!.lon }) > 201);
});

test('a distance drop back to 0 mid-run never yields a zero or negative best effort', () => {
  const pts = pacedPoints([{ m: 3000, s: 750 }]);
  pts[400] = { ...pts[400]!, dist: 0 };
  const e = bestEfforts(pts);
  for (const [k, v] of Object.entries(e)) assert.ok(v > 150, `${k} = ${v}`);
});

test('an upward distance spike does not create an impossible best effort', () => {
  const pts = pacedPoints([{ m: 8000, s: 2000 }]);
  pts[400] = { ...pts[400]!, dist: pts[400]!.dist + 6000 };
  const e = bestEfforts(pts);
  assert.ok(e['5k']! >= 1240, `5k = ${e['5k']}`);
  assert.ok(e['1k']! >= 240, `1k = ${e['1k']}`);
});

test('a partial split never rounds up to a full km', () => {
  assert.deepEqual(splits(pacedPoints([{ m: 2996, s: 750 }])).map((s) => s.km), [1, 2, 0.99]);
});

test('parseFit keeps only records inside the running session', () => {
  const start = new Date('2026-11-30T14:00:00Z');
  const points = [
    { t: -120, lat: 45.1, lon: -73.1, dist: 0 }, // before the session
    ...Array.from({ length: 11 }, (_, i) => ({ t: i, lat: 45 + i * 1e-5, lon: -73, dist: i * 4 })),
    { t: 400, lat: 45.2, lon: -73.2, dist: 999 }, // after the session
  ];
  const a = parseFit(makeFit({ start, points, totals: { elapsed_s: 10, moving_s: 10, distance_m: 40 } }));
  assert.deepEqual(a.points.map((p) => p.t), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('buildRun rejects a COROS code that is not a run (100-103)', () => {
  const a: Activity = { start: new Date(), sport: 'running', totals: { distance_m: 1, moving_s: 1, elapsed_s: 1 }, points: [] };
  assert.throws(() => buildRun(a, { id: 'coros-1', name: null, sportCode: 200, tz: 'UTC', zones: [FAR_ZONE] }));
});

test('two zero-distance records with the same start are duplicates', () => {
  const s = '2026-11-30T09:00:00-05:00';
  assert.equal(findDuplicate({ start: s, distance_m: 0 }, [{ id: 'a', start: s, distance_m: 0 }]), 'a');
});

test('the serialised record has no coordinate-like number outside route', () => {
  const pts = loopRoute();
  const a: Activity = { start: new Date('2026-11-30T14:00:00Z'), sport: 'running', totals: { distance_m: 5140, moving_s: 1285, elapsed_s: 1285 }, points: pts };
  const { route, ...rest } = buildRun(a, { id: 'coros-1', name: null, tz: 'UTC', zones: [FAR_ZONE] });
  assert.ok(route && route.length);
  const nums = JSON.stringify(rest).match(/-?\d+\.\d+/g) ?? [];
  assert.ok(!nums.some((n) => Math.abs(Number(n) - 45) < 1 || Math.abs(Number(n) + 73) < 1), 'coordinate-like value outside route');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trimRoute, validateZones } from '../lib/privacy.ts';
import type { Zone } from '../lib/privacy.ts';
import type { Point } from '../lib/fit.ts';
import {
  distM,
  toLatLon,
  loopRoute,
  spiralStartRoute,
  lineRoute,
  ZONE_ON_LINE,
  FAR_ZONE,
} from './helpers/fit.ts';
import type { LatLon } from './helpers/fit.ts';

// All assertions below use the test's own haversine (distM), not lib/geo.

const fixes = (pts: Point[]): LatLon[] =>
  pts.filter((p) => p.lat !== undefined && p.lon !== undefined).map((p) => ({ lat: p.lat!, lon: p.lon! }));
const firstFix = (pts: Point[]) => fixes(pts)[0]!;
const lastFix = (pts: Point[]) => fixes(pts).at(-1)!;

function assertNoneWithin(kept: LatLon[], ref: LatLon, r: number, what: string): void {
  for (const p of kept) {
    const d = distM(ref, p);
    assert.ok(d >= r, `${what}: kept point ${d.toFixed(1)} m away (< ${r} m)`);
  }
}

function assertPrivate(pts: Point[], segs: LatLon[][], zones: Zone[], trimM = 200): void {
  const kept = segs.flat();
  assertNoneWithin(kept, firstFix(pts), trimM, 'first fix');
  assertNoneWithin(kept, lastFix(pts), trimM, 'last fix');
  for (const z of zones) assertNoneWithin(kept, z, z.radius_m, 'zone');
}

/** Index of the input point each kept point came from (nearest fix, must be < 1 m away). */
function inputIndex(pts: Point[], p: LatLon): number {
  let best = -1;
  let bestD = Infinity;
  pts.forEach((q, i) => {
    if (q.lat === undefined || q.lon === undefined) return;
    const d = distM(p, { lat: q.lat, lon: q.lon });
    if (d < bestD) [best, bestD] = [i, d];
  });
  assert.ok(bestD < 1, `kept point ${p.lat},${p.lon} is not an input point`);
  return best;
}

test('loop passing the start mid-run: nothing kept within 200 m of start or end', () => {
  const pts = loopRoute();
  const segs = trimRoute(pts, { zones: [FAR_ZONE] });
  assert.ok(segs.flat().length > 100, 'route should not be emptied');
  assertPrivate(pts, segs, [FAR_ZONE]);
});

test('loop passing the start mid-run: the route splits into at least 2 segments there', () => {
  const segs = trimRoute(loopRoute(), { zones: [FAR_ZONE] });
  assert.ok(segs.length >= 2, `got ${segs.length} segments`);
});

test('winding start (spiral within 300 m for 1.5 km): nothing kept within 200 m', () => {
  const pts = spiralStartRoute();
  const segs = trimRoute(pts, { zones: [FAR_ZONE] });
  assert.ok(segs.flat().length > 100, 'route should not be emptied');
  assertPrivate(pts, segs, [FAR_ZONE]);
});

test('zone in the middle of the route: nothing kept inside the zone', () => {
  const pts = lineRoute();
  const segs = trimRoute(pts, { zones: [ZONE_ON_LINE] });
  assertPrivate(pts, segs, [ZONE_ON_LINE]);
});

test('zone in the middle of the route: segments resume after it', () => {
  const pts = lineRoute();
  const segs = trimRoute(pts, { zones: [ZONE_ON_LINE] });
  assert.equal(segs.length, 2);
  const start = firstFix(pts);
  assert.ok(segs[0]!.every((p) => distM(start, p) < 3000), 'first segment is before the zone');
  assert.ok(segs[1]!.every((p) => distM(start, p) > 3000), 'second segment is after the zone');
  assert.ok(segs[1]!.length > 100);
});

test('segments never bridge a removed area: consecutive kept points were adjacent in the input', () => {
  const pts = loopRoute();
  const zone: Zone = { ...toLatLon(0, 1000), radius_m: 400 }; // on the far side of the loop
  const segs = trimRoute(pts, { zones: [zone] });
  assert.ok(segs.length >= 3, `got ${segs.length} segments`);
  for (const seg of segs) {
    const idx = seg.map((p) => inputIndex(pts, p));
    for (let i = 1; i < idx.length; i++) {
      assert.equal(idx[i]! - idx[i - 1]!, 1, `segment jumps from input ${idx[i - 1]} to ${idx[i]}`);
    }
  }
});

test('only removed points are dropped: every point clear of the trim and zones is kept', () => {
  const pts = loopRoute();
  const zone: Zone = { ...toLatLon(0, 1000), radius_m: 400 };
  const segs = trimRoute(pts, { zones: [zone] });
  const kept = new Set(segs.flat().map((p) => inputIndex(pts, p)));
  const [a, b] = [firstFix(pts), lastFix(pts)];
  pts.forEach((p, i) => {
    const q = { lat: p.lat!, lon: p.lon! };
    if (distM(a, q) > 201 && distM(b, q) > 201 && distM(zone, q) > zone.radius_m + 1) {
      assert.ok(kept.has(i), `input ${i} should have been kept`);
    }
  });
});

test('segments with fewer than 2 points are discarded', () => {
  // A single point is left isolated between two zones.
  const xs = [0, 100, 400, 500, 1000, 1500, 2000, 2600, 2700, 2950, 3100];
  const pts: Point[] = xs.map((x, t) => ({ t, dist: x, ...toLatLon(x, 0) }));
  const zones: Zone[] = [
    { ...toLatLon(1000, 0), radius_m: 400 },
    { ...toLatLon(2000, 0), radius_m: 400 },
  ];
  const segs = trimRoute(pts, { zones });
  assert.deepEqual(
    segs.map((s) => s.map((p) => inputIndex(pts, p))),
    [
      [2, 3],
      [7, 8],
    ],
  );
});

test('points without a fix are ignored and do not split a segment', () => {
  const clean = lineRoute();
  const withGaps: Point[] = clean.map((p, i) =>
    i >= 300 && i < 310 ? { t: p.t, dist: p.dist } : p,
  );
  const withoutGaps = withGaps.filter((p) => p.lat !== undefined);
  const segs = trimRoute(withGaps, { zones: [ZONE_ON_LINE] });
  assert.deepEqual(segs, trimRoute(withoutGaps, { zones: [ZONE_ON_LINE] }));
  assert.equal(segs.length, 2);
});

test('the trim reference is the first GPS fix, not the first record', () => {
  // Indoor-to-outdoor start: no fix for the first 1000 m.
  const pts: Point[] = lineRoute().map((p) => (p.dist < 1000 ? { t: p.t, dist: p.dist } : p));
  const segs = trimRoute(pts, { zones: [FAR_ZONE] });
  assert.ok(segs.flat().length > 100);
  assertPrivate(pts, segs, [FAR_ZONE]);
});

test('a custom trimM is honoured', () => {
  const pts = lineRoute();
  const segs = trimRoute(pts, { trimM: 500, zones: [FAR_ZONE] });
  assertPrivate(pts, segs, [FAR_ZONE], 500);
  assert.ok(segs.flat().some((p) => distM(firstFix(pts), p) < 600), 'trims 500 m, not much more');
});

test('a run with no GPS returns []', () => {
  const pts: Point[] = Array.from({ length: 100 }, (_, t) => ({ t, dist: t * 4, hr: 150 }));
  assert.deepEqual(trimRoute(pts, { zones: [FAR_ZONE] }), []);
});

test('a run entirely within the trim radius returns []', () => {
  assert.deepEqual(trimRoute(lineRoute(300), { zones: [FAR_ZONE] }), []);
});

test('no points returns []', () => {
  assert.deepEqual(trimRoute([], { zones: [FAR_ZONE] }), []);
});

test('validateZones: an empty list throws', () => {
  assert.throws(() => validateZones([]));
});

test('validateZones: a radius under 400 m throws', () => {
  assert.throws(() => validateZones([{ lat: 45, lon: -73, radius_m: 399 }]));
});

test('validateZones: one bad zone among good ones throws', () => {
  assert.throws(() =>
    validateZones([
      { lat: 45, lon: -73, radius_m: 800 },
      { lat: 45.1, lon: -73.1, radius_m: 100 },
    ]),
  );
});

test('validateZones: a radius of exactly 400 m is accepted', () => {
  assert.doesNotThrow(() => validateZones([{ lat: 45, lon: -73, radius_m: 400 }]));
});

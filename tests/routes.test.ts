// M12 Routes, pure: routeShape's new RDP tolerance, and lib/routes.ts (hasRoute, byMonth, places, placeShape). Every
// coordinate is synthetic (near 10°N 20°E) and encoded here; nothing is read from data/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { routeShape } from '../lib/home.ts';
import { encode } from '../lib/polyline.ts';
import type { RunRecord } from '../lib/run.ts';
import { byMonth, hasRoute, places, placeShape } from '../lib/routes.ts';
import { loadSite } from '../lib/site.ts';

type Pt = [number, number];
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
// A short three-point route starting at `p`.
const from = (p: Pt): string[] => [encode([p, [p[0] + 0.003, p[1] + 0.004], [p[0] + 0.006, p[1] + 0.002]])];
const at = (date: string, p: Pt, over: Partial<RunRecord> = {}) => run({ start: `${date}T08:00:00-05:00`, route: from(p), ...over });
const ROUTE = from([10, 20]);

// Numbers in a path, read as [x, y] pairs.
const nums = (d: string) => (d.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
const points = (d: string): Pt[] => {
  const n = nums(d);
  assert.equal(n.length % 2, 0, 'odd number count in a path');
  return Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i]!, n[2 * i + 1]!]);
};
const ids = (runs: RunRecord[]) => runs.map((r) => r.id);

// ---------- routeShape with a tolerance ----------

const SMALL = [
  encode([
    [10, 20],
    [10.003, 20.004],
    [10.006, 20.002],
    [10.008, 20.009],
  ]),
  encode([
    [10.01, 20.01],
    [10.012, 20.015],
    [10.009, 20.02],
  ]),
];
// Recorded from routeShape(SMALL, 100, 60) before M12 (no tolerance).
const SMALL_SHAPE = 'M13.9 52L28.3 41L21.1 30L46.4 22.7M50 15.3L68.1 8L86.1 19';

test('routeShape with tol 0 is byte-identical to the pre-M12 output', () => {
  assert.equal(routeShape(SMALL, 100, 60, 8, 0), SMALL_SHAPE);
});

test('routeShape without a tol argument is byte-identical to the pre-M12 output', () => {
  assert.equal(routeShape(SMALL, 100, 60), SMALL_SHAPE);
});

test('routeShape with tol 0.5 reduces a straight 1000-point line to one M and one L', () => {
  const line = Array.from({ length: 1000 }, (_, i): Pt => [10 + i * 0.00002, 20 + i * 0.00003]);
  const d = routeShape([encode(line)], 200, 100, 8, 0.5)!;
  assert.ok(d);
  assert.equal(d.match(/M/g)?.length, 1);
  assert.equal(d.match(/L/g)?.length, 1);
  assert.equal(points(d).length, 2);
});

test('routeShape with tol 0.5 keeps every corner of a zigzag far wider than the tolerance', () => {
  const zig = Array.from({ length: 11 }, (_, i): Pt => [i % 2 ? 10.01 : 10, 20 + i * 0.002]);
  const d = routeShape([encode(zig)], 200, 100, 8, 0.5)!;
  assert.equal(points(d).length, 11);
});

test('routeShape with a tolerance keeps every point inside the padded box', () => {
  const d = routeShape(SMALL, 200, 100, 8, 3)!;
  for (const [x, y] of points(d)) assert.ok(x >= 8 - 1e-6 && x <= 192 + 1e-6 && y >= 8 - 1e-6 && y <= 92 + 1e-6, `${x},${y}`);
});

// ---------- hasRoute ----------

test('hasRoute is false for a treadmill run, even with a route', () => {
  assert.equal(hasRoute(run({ sport: 'treadmill', route: ROUTE })), false);
});

test('hasRoute is false when route is null', () => {
  assert.equal(hasRoute(run({ route: null })), false);
});

test('hasRoute is false when every segment has only one point', () => {
  assert.equal(hasRoute(run({ route: [encode([[10, 20]]), encode([[10.01, 20.01]])] })), false);
});

test('hasRoute is true for an outdoor run with a normal route', () => {
  assert.equal(hasRoute(run({ route: ROUTE })), true);
  assert.equal(hasRoute(run({ sport: 'trail', route: ROUTE })), true);
});

// ---------- byMonth ----------

test('byMonth leaves out treadmill runs and runs without a route', () => {
  const keep = at('2026-05-03', [10, 20]);
  const tread = at('2026-05-04', [10, 20], { sport: 'treadmill' });
  const none = run({ start: '2026-05-05T08:00:00-04:00', route: null });
  assert.deepEqual(byMonth([none, tread, keep]), [{ month: '2026-05', runs: [keep] }]);
});

test('byMonth orders months newest first with the right counts', () => {
  const runs = [at('2026-03-02', [10, 20]), at('2026-05-01', [10, 20]), at('2026-03-20', [10, 20]), at('2025-12-31', [10, 20])];
  assert.deepEqual(
    byMonth(runs).map((g) => [g.month, g.runs.length]),
    [
      ['2026-05', 1],
      ['2026-03', 2],
      ['2025-12', 1],
    ],
  );
});

test('byMonth keeps the input order within a month', () => {
  const a = at('2026-03-02', [10, 20]);
  const b = at('2026-03-25', [10, 20]);
  const c = at('2026-03-10', [10, 20]);
  assert.deepEqual(ids(byMonth([a, b, c])[0]!.runs), ids([a, b, c]));
});

test('byMonth uses the local month: 2026-11-30T23:30:00-05:00 is in 2026-11', () => {
  const r = run({ start: '2026-11-30T23:30:00-05:00', route: ROUTE });
  assert.deepEqual(byMonth([r]), [{ month: '2026-11', runs: [r] }]);
});

test('byMonth of no runs is []', () => {
  assert.deepEqual(byMonth([]), []);
});

// ---------- places ----------

// A, B and C are about 100 km apart from each other.
const A: Pt = [10, 20];
const B: Pt = [10.9, 20];
const C: Pt = [10.45, 20.8];
const near = (p: Pt, i: number): Pt => [p[0] + i * 0.0007, p[1] - i * 0.0005];
const date = (i: number) => `2025-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`;
function threePlaces() {
  const a = Array.from({ length: 12 }, (_, i) => at(date(i), near(A, i)));
  const b = Array.from({ length: 11 }, (_, i) => at(date(i + 3), near(B, i)));
  const c = Array.from({ length: 3 }, (_, i) => at(date(i + 5), near(C, i)));
  // Interleaved, so grouping cannot rely on input runs being adjacent.
  const runs: RunRecord[] = [];
  for (let i = 0; i < 12; i++) runs.push(...[a[i], b[i], c[i]].filter((r): r is RunRecord => !!r));
  // Neither counts: a treadmill run with a route at A, and an A run without a route.
  runs.push(at('2025-06-06', A, { sport: 'treadmill' }), run({ start: '2025-06-07T08:00:00-04:00', route: null }));
  return { runs, a, b, c };
}

test('places: 12 runs near A, 11 near B and 3 near C give places A then B, with 3 runs elsewhere', () => {
  const { runs, a, b } = threePlaces();
  const res = places(runs);
  assert.equal(res.places.length, 2);
  assert.deepEqual(ids(res.places[0]!.runs).sort(), ids(a).sort());
  assert.deepEqual(ids(res.places[1]!.runs).sort(), ids(b).sort());
  assert.equal(res.elsewhere, 3);
});

test('places honours min: 12 keeps only A, 3 keeps A, B and C', () => {
  const { runs, c } = threePlaces();
  const big = places(runs, 12);
  assert.equal(big.places.length, 1);
  assert.equal(big.places[0]!.runs.length, 12);
  assert.equal(big.elsewhere, 14);
  const all = places(runs, 3);
  assert.deepEqual(
    all.places.map((p) => p.runs.length),
    [12, 11, 3],
  );
  assert.deepEqual(ids(all.places[2]!.runs).sort(), ids(c).sort());
  assert.equal(all.elsewhere, 0);
});

test('places of no runs, or of runs without routes, is { places: [], elsewhere: 0 }', () => {
  assert.deepEqual(places([]), { places: [], elsewhere: 0 });
  assert.deepEqual(places([run({ route: null }), at('2026-01-01', A, { sport: 'treadmill' })], 1), { places: [], elsewhere: 0 });
});

test("places groups by the first run's anchor: 20 km away joins, 40 km from the anchor starts a new group", () => {
  // 1 km north is about 0.009°: P0 at 0 km, P1 at 20 km, P2 at 40 km (20 km from P1 but 40 km from the anchor P0).
  const p0 = at('2026-01-05', [10, 20]);
  const p1 = at('2026-01-06', [10.18, 20]);
  const p2 = at('2026-01-07', [10.36, 20]);
  const res = places([p0, p1, p2], 1);
  assert.deepEqual(
    res.places.map((p) => ids(p.runs).sort()),
    [ids([p0, p1]).sort(), ids([p2])],
  );
});

// Four groups with distinct counts (6, 4, 3, 2), so the order is fixed; each group is ~100 km from the others.
function labelled() {
  const P: Pt = [10, 20];
  const Q: Pt = [11, 20];
  const R: Pt = [10, 21];
  const S: Pt = [11, 21];
  const p = ['2024-03-10', '2023-05-14', '2026-11-30', '2024-08-01', '2025-01-01', '2023-07-07'].map((d, i) => at(d, near(P, i)));
  const q = ['2025-03-01', '2025-03-15', '2025-03-31', '2025-03-09'].map((d, i) => at(d, near(Q, i)));
  const r = ['2025-08-20', '2025-02-03', '2025-05-05'].map((d, i) => at(d, near(R, i)));
  const s = ['2025-01-12', '2024-11-28'].map((d, i) => at(d, near(S, i)));
  return places([...s, ...r, ...q, ...p], 1);
}

test('places sorts groups by run count, descending', () => {
  assert.deepEqual(
    labelled().places.map((p) => p.runs.length),
    [6, 4, 3, 2],
  );
});

test('places sets first and last to the earliest and latest local dates', () => {
  const [p, q, r, s] = labelled().places;
  assert.deepEqual([p!.first, p!.last], ['2023-05-14', '2026-11-30']);
  assert.deepEqual([q!.first, q!.last], ['2025-03-01', '2025-03-31']);
  assert.deepEqual([r!.first, r!.last], ['2025-02-03', '2025-08-20']);
  assert.deepEqual([s!.first, s!.last], ['2024-11-28', '2025-01-12']);
});

test('places uses the local date: 23:30 at -05:00 on 30 Nov stays in November', () => {
  const late = run({ start: '2026-11-30T23:30:00-05:00', route: from([10, 20]) });
  const early = run({ start: '2026-11-02T08:00:00-05:00', route: from([10.001, 20]) });
  const [p] = places([late, early], 1).places;
  assert.equal(p!.last, '2026-11-30');
});

test('the main place is labelled "Main area · n runs since Mon YYYY" from its first date', () => {
  assert.equal(labelled().places[0]!.label, 'Main area · 6 runs since May 2023');
});

test('another place within one month is labelled "Mon YYYY · n runs"', () => {
  assert.equal(labelled().places[1]!.label, 'Mar 2025 · 4 runs');
});

test('another place within one year is labelled "Mon–Mon YYYY · n runs"', () => {
  assert.equal(labelled().places[2]!.label, 'Feb–Aug 2025 · 3 runs');
});

test('another place across years is labelled "Mon YYYY–Mon YYYY · n runs"', () => {
  assert.equal(labelled().places[3]!.label, 'Nov 2024–Jan 2025 · 2 runs');
});

// ---------- placeShape ----------

const ONE: Pt[] = [
  [10, 20],
  [10.004, 20.003],
  [10.002, 20.009],
  [10.007, 20.006],
];
const TWO: Pt[] = [
  [10.001, 20.001],
  [10.006, 19.996],
  [10.009, 20.002],
];
const PATH = /^(?:M\s*-?\d+(?:\.\d)?\s+-?\d+(?:\.\d)?(?:\s*L\s*-?\d+(?:\.\d)?\s+-?\d+(?:\.\d)?)*\s*)+$/;

test('placeShape returns one path per route, in order, with "" for a null route', () => {
  const s = placeShape([[encode(ONE)], null, [encode(TWO)]], 300);
  assert.equal(s.paths.length, 3);
  assert.notEqual(s.paths[0], '');
  assert.equal(s.paths[1], '');
  assert.notEqual(s.paths[2], '');
});

test('placeShape gives "" for a route whose segments all have one point', () => {
  const s = placeShape([[encode(ONE)], [encode([[10.001, 20.001]])]], 300);
  assert.equal(s.paths[1], '');
});

test('placeShape keeps w as given and returns an integer h of at least 1', () => {
  const s = placeShape([[encode(ONE)], [encode(TWO)]], 300);
  assert.equal(s.w, 300);
  assert.ok(Number.isInteger(s.h) && s.h >= 1, `h ${s.h}`);
});

test('placeShape paths are "M x y L x y …" with one M per drawn segment and numbers to 0.1', () => {
  const s = placeShape([[encode(ONE), encode(TWO)], [encode(TWO)]], 300);
  assert.match(s.paths[0]!, PATH);
  assert.match(s.paths[1]!, PATH);
  assert.equal(s.paths[0]!.match(/M/g)?.length, 2);
  assert.equal(s.paths[1]!.match(/M/g)?.length, 1);
});

test('placeShape draws every number within [0, w] × [0, h]', () => {
  const s = placeShape([[encode(ONE)], null, [encode(TWO)]], 300);
  for (const d of s.paths) for (const [x, y] of points(d)) assert.ok(x >= 0 && x <= s.w && y >= 0 && y <= s.h, `${x},${y} outside ${s.w}×${s.h}`);
});

test('placeShape h follows the aspect: a box 2 km wide and 1 km tall gives h ≈ w / 2', () => {
  // Equirectangular: 1 km north is dLat, 2 km east is 2 · dLat / cos(mean latitude).
  const dLat = 0.009;
  const dLon = (2 * dLat) / Math.cos((10.0045 * Math.PI) / 180);
  const box: Pt[] = [
    [10, 20],
    [10, 20 + dLon],
    [10 + dLat, 20 + dLon],
    [10 + dLat, 20],
    [10, 20],
  ];
  const w = 400;
  const pad = 8;
  const s = placeShape([[encode(box)]], w, pad);
  assert.ok(Math.abs(s.h - w / 2) <= 2 * pad, `h ${s.h} for w ${w}`);
});

test('placeShape puts north up: the northern end of a north-south line is higher on screen', () => {
  const s = placeShape([[encode([[10, 20], [10.01, 20.002]])]], 200);
  const [south, north] = points(s.paths[0]!);
  assert.ok(north![1] < south![1], `north y ${north![1]} vs south y ${south![1]}`);
});

test('placeShape ignores a point 500 km from the anchor: h and every path stay the same', () => {
  const base = placeShape([[encode(ONE)], [encode(TWO)]], 300);
  const far: Pt = [14.5, 20]; // about 500 km north
  const withFar = placeShape([[encode(ONE)], [encode([...TWO, far])]], 300);
  assert.equal(withFar.h, base.h);
  assert.deepEqual(withFar.paths, base.paths);
});

// ---------- hidden runs ----------

test('after loadSite, byMonth and places never include a hidden run', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'routes-'));
  const runs = [at('2026-10-01', [10, 20], { id: 'v1' }), at('2026-10-05', [10.001, 20], { id: 'h1' }), at('2026-11-02', [10.002, 20], { id: 'v2' })];
  for (const r of runs) {
    mkdirSync(path.join(dir, 'data/runs', r.start.slice(0, 4)), { recursive: true });
    writeFileSync(path.join(dir, 'data/runs', r.start.slice(0, 4), `${r.id}.json`), JSON.stringify(r) + '\n');
  }
  writeFileSync(path.join(dir, 'data/overrides.json'), JSON.stringify({ hidden: ['h1'] }));
  const site = loadSite(dir, { tz: 'America/Toronto', now: new Date('2026-12-08T03:00:00Z') });
  const months = byMonth(site.runs).flatMap((g) => ids(g.runs));
  assert.deepEqual(months.sort(), ['v1', 'v2']);
  const placed = places(site.runs, 1);
  const inPlaces = placed.places.flatMap((p) => ids(p.runs));
  assert.deepEqual(inPlaces.sort(), ['v1', 'v2']);
  assert.equal(placed.elsewhere, 0);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRun } from '../lib/run.ts';
import { decode } from '../lib/polyline.ts';
import { bestEfforts, splits } from '../lib/efforts.ts';
import { series } from '../lib/series.ts';
import type { Activity } from '../lib/fit.ts';
import type { Zone } from '../lib/privacy.ts';
import { distM, loopRoute, lineRoute, FAR_ZONE, ZONE_ON_LINE } from './helpers/fit.ts';

const TZ = 'America/Toronto';
const ZONES: Zone[] = [FAR_ZONE];

function activity(over: Partial<Activity> = {}): Activity {
  const points = loopRoute().map((p) => ({ ...p, hr: 150 + (p.t % 20), alt: 30 }));
  return {
    start: new Date('2026-11-30T14:02:11Z'),
    sport: 'running',
    totals: {
      distance_m: 5140,
      moving_s: 1284.4,
      elapsed_s: 1290.6,
      elev_gain_m: 18,
      avg_hr: 159,
      max_hr: 169,
      avg_running_cadence: 90,
    },
    points,
    ...over,
  };
}

const opts = (over: Partial<Parameters<typeof buildRun>[1]> = {}) => ({
  id: 'coros-472918',
  name: 'Lachine loop',
  tz: TZ,
  zones: ZONES,
  ...over,
});

const decoded = (route: string[] | null) => (route ?? []).flatMap((s) => decode(s).map(([lat, lon]) => ({ lat, lon })));

test('buildRun has exactly the §5.2 keys', () => {
  const r = buildRun(activity(), opts());
  assert.deepEqual(Object.keys(r).sort(), [
    'avg_cadence',
    'avg_hr',
    'best_efforts',
    'distance_m',
    'elapsed_s',
    'elev_gain_m',
    'hr_series',
    'id',
    'max_hr',
    'moving_s',
    'name',
    'pace_series',
    'route',
    'source',
    'splits',
    'sport',
    'start',
  ]);
});

test('id and name pass through; name may be null', () => {
  const r = buildRun(activity(), opts());
  assert.equal(r.id, 'coros-472918');
  assert.equal(r.name, 'Lachine loop');
  assert.equal(buildRun(activity(), opts({ name: null })).name, null);
});

test("source is 'coros' for coros- ids and 'import' otherwise", () => {
  assert.equal(buildRun(activity(), opts()).source, 'coros');
  assert.equal(buildRun(activity(), opts({ id: 'import-123' })).source, 'import');
});

test('start is formatted with the America/Toronto offset (EST)', () => {
  assert.equal(buildRun(activity(), opts()).start, '2026-11-30T09:02:11-05:00');
});

test('start is formatted with the America/Toronto offset on a DST date (EDT)', () => {
  const r = buildRun(activity({ start: new Date('2026-07-15T13:02:11Z') }), opts());
  assert.equal(r.start, '2026-07-15T09:02:11-04:00');
});

test('start on the spring-forward day after the switch uses the new offset', () => {
  const r = buildRun(activity({ start: new Date('2026-03-08T07:30:00Z') }), opts());
  assert.equal(r.start, '2026-03-08T03:30:00-04:00');
});

test('start uses the local date when UTC is already the next day', () => {
  const r = buildRun(activity({ start: new Date('2026-12-01T03:00:00Z') }), opts());
  assert.equal(r.start, '2026-11-30T22:00:00-05:00');
});

test('start in UTC has a numeric +00:00 offset', () => {
  assert.equal(buildRun(activity(), opts({ tz: 'UTC' })).start, '2026-11-30T14:02:11+00:00');
});

test('start handles half-hour offsets', () => {
  assert.equal(buildRun(activity(), opts({ tz: 'Asia/Kolkata' })).start, '2026-11-30T19:32:11+05:30');
});

test('sport comes from the COROS code: 100 run, 101 treadmill, 102 trail, 103 track', () => {
  const sport = (code: number) => buildRun(activity(), opts({ sportCode: code })).sport;
  assert.equal(sport(100), 'run');
  assert.equal(sport(101), 'treadmill');
  assert.equal(sport(102), 'trail');
  assert.equal(sport(103), 'track');
});

test('the COROS code wins over the FIT subSport', () => {
  assert.equal(buildRun(activity({ subSport: 'trail' }), opts({ sportCode: 101 })).sport, 'treadmill');
});

test('without a code, sport comes from subSport', () => {
  const sport = (subSport?: string) => buildRun(activity(subSport ? { subSport } : {}), opts()).sport;
  assert.equal(sport('treadmill'), 'treadmill');
  assert.equal(sport('trail'), 'trail');
  assert.equal(sport('track'), 'track');
  assert.equal(sport('generic'), 'run');
  assert.equal(sport(undefined), 'run');
});

test('avg_cadence is double the running cadence (steps per minute)', () => {
  assert.equal(buildRun(activity(), opts()).avg_cadence, 180);
});

test('moving_s and elapsed_s come from the totals, rounded', () => {
  const r = buildRun(activity(), opts());
  assert.equal(r.moving_s, 1284);
  assert.equal(r.elapsed_s, 1291);
});

test('distance, elevation and HR come from the session totals', () => {
  const r = buildRun(activity(), opts());
  assert.ok(Math.abs(r.distance_m - 5140) <= 1);
  assert.equal(r.elev_gain_m, 18);
  assert.equal(r.avg_hr, 159);
  assert.equal(r.max_hr, 169);
});

test('splits, best efforts and series are computed from the points', () => {
  const a = activity();
  const r = buildRun(a, opts());
  assert.deepEqual(r.splits, splits(a.points));
  assert.deepEqual(r.best_efforts, bestEfforts(a.points));
  const s = series(a.points);
  assert.deepEqual(r.hr_series, s.hr_series);
  assert.deepEqual(r.pace_series, s.pace_series);
  assert.ok('5k' in r.best_efforts);
});

// Encoding at 1e-5 degrees moves a point by at most ~1.1 m, hence the 1.5 m allowance.
const ENCODE_SLACK_M = 1.5;

test('route is encoded segments; every decoded point is >= 200 m from the raw start and end', () => {
  const a = activity();
  const r = buildRun(a, opts());
  assert.ok(Array.isArray(r.route) && r.route.length >= 2, 'loop splits into >= 2 segments');
  for (const s of r.route!) assert.equal(typeof s, 'string');
  const pts = decoded(r.route);
  assert.ok(pts.length > 100);
  const first = { lat: a.points[0]!.lat!, lon: a.points[0]!.lon! };
  const last = { lat: a.points.at(-1)!.lat!, lon: a.points.at(-1)!.lon! };
  for (const p of pts) {
    assert.ok(distM(first, p) >= 200 - ENCODE_SLACK_M, `${distM(first, p)} m from start`);
    assert.ok(distM(last, p) >= 200 - ENCODE_SLACK_M, `${distM(last, p)} m from end`);
  }
});

test('route respects the zones passed in', () => {
  const r = buildRun(activity({ points: lineRoute() }), opts({ zones: [ZONE_ON_LINE] }));
  const pts = decoded(r.route);
  assert.ok(pts.length > 100);
  for (const p of pts) assert.ok(distM(ZONE_ON_LINE, p) >= ZONE_ON_LINE.radius_m - ENCODE_SLACK_M);
});

test('route respects trimM', () => {
  const a = activity({ points: lineRoute() });
  const r = buildRun(a, opts({ trimM: 500 }));
  const first = { lat: a.points[0]!.lat!, lon: a.points[0]!.lon! };
  const pts = decoded(r.route);
  assert.ok(pts.length > 100);
  for (const p of pts) assert.ok(distM(first, p) >= 500 - ENCODE_SLACK_M);
});

test('a run without GPS has route null', () => {
  const points = activity().points.map(({ t, dist, hr }) => ({ t, dist, hr }));
  const r = buildRun(activity({ points }), opts({ sportCode: 101 }));
  assert.equal(r.route, null);
  assert.ok(r.splits.length > 0);
});

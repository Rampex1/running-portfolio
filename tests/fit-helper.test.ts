// Checks the synthetic fixtures themselves (no lib/ imports), so the M2 tests stand on working inputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Decoder, Stream } from '@garmin/fitsdk';
import {
  makeFit,
  degToSemicircles,
  distM,
  toLatLon,
  loopRoute,
  spiralStartRoute,
  lineRoute,
  pacedPoints,
  ZONE_ON_LINE,
  ORIGIN,
} from './helpers/fit.ts';

const START = new Date('2026-11-30T14:02:11Z');

function decode(bytes: Uint8Array) {
  const decoder = new Decoder(Stream.fromByteArray(Array.from(bytes)));
  assert.ok(decoder.isFIT());
  assert.ok(decoder.checkIntegrity());
  const { messages, errors } = decoder.read();
  assert.deepEqual(errors, []);
  return messages;
}

test('makeFit output decodes with fitsdk: file id, records, lap and session', () => {
  const bytes = makeFit({
    start: START,
    sport: 'running',
    subSport: 'trail',
    points: [
      { t: 0, lat: 45.0, lon: -73.0, dist: 0, hr: 120, alt: 50, cadence: 88 },
      { t: 1, dist: 4, hr: 121 },
      { t: 2, lat: 45.00003, lon: -73.00003, dist: 8, alt: 50.4 },
    ],
    totals: { distance_m: 8, elapsed_s: 2, moving_s: 2, elev_gain_m: 1, avg_hr: 121, max_hr: 121, avg_running_cadence: 88 },
  });
  const m = decode(bytes);
  assert.equal(m.fileIdMesgs?.length, 1);
  assert.equal(m.fileIdMesgs?.[0]?.type, 'activity');
  assert.equal(m.lapMesgs?.length, 1);

  const recs = m.recordMesgs ?? [];
  assert.equal(recs.length, 3);
  assert.equal((recs[0]?.timestamp as Date).getTime(), START.getTime());
  assert.equal((recs[2]?.timestamp as Date).getTime(), START.getTime() + 2000);
  assert.equal(recs[0]?.positionLat, degToSemicircles(45.0));
  assert.equal(recs[0]?.positionLong, degToSemicircles(-73.0));
  assert.equal(recs[1]?.positionLat, undefined);
  assert.equal(recs[1]?.heartRate, 121);
  assert.equal(recs[2]?.heartRate, undefined);
  assert.equal(recs[1]?.distance, 4);
  assert.ok(Math.abs((recs[2]?.enhancedAltitude as number) - 50.4) < 0.25);
  assert.equal(recs[0]?.cadence, 88);

  const s = m.sessionMesgs?.[0];
  assert.equal(m.sessionMesgs?.length, 1);
  assert.equal(s?.sport, 'running');
  assert.equal(s?.subSport, 'trail');
  assert.equal((s?.startTime as Date).getTime(), START.getTime());
  assert.equal(s?.totalDistance, 8);
  assert.equal(s?.totalElapsedTime, 2);
  assert.equal(s?.totalTimerTime, 2);
  assert.equal(s?.totalAscent, 1);
  assert.equal(s?.avgHeartRate, 121);
  assert.equal(s?.maxHeartRate, 121);
  assert.equal(s?.avgRunningCadence, 88);
});

test('makeFit omits session totals that were not given', () => {
  const s = decode(makeFit({ start: START, points: [{ t: 0, dist: 0 }, { t: 5, dist: 20 }] })).sessionMesgs?.[0];
  assert.equal(s?.totalDistance, 20);
  assert.equal(s?.totalElapsedTime, 5);
  assert.equal(s?.totalAscent, undefined);
  assert.equal(s?.avgHeartRate, undefined);
});

test('makeFit can write a non-running session', () => {
  const s = decode(makeFit({ start: START, sport: 'cycling', points: [{ t: 0 }] })).sessionMesgs?.[0];
  assert.equal(s?.sport, 'cycling');
});

test('toLatLon offsets match the independent haversine', () => {
  assert.ok(Math.abs(distM(ORIGIN, toLatLon(1000, 0)) - 1000) < 1);
  assert.ok(Math.abs(distM(ORIGIN, toLatLon(0, -1000)) - 1000) < 1);
});

test('loopRoute passes back within 10 m of the start mid-run and ends 2 km away', () => {
  const r = loopRoute();
  const first = r[0]!;
  const mid = r.slice(100, r.length - 100);
  assert.ok(mid.some((p) => distM(first, p) < 10));
  assert.ok(Math.abs(distM(first, r[r.length - 1]!) - 2000) < 10);
});

test('spiralStartRoute keeps its first 1.5 km within 300 m of the start', () => {
  const r = spiralStartRoute();
  const first = r[0]!;
  const early = r.filter((p) => p.dist <= 1500);
  assert.ok(early.length > 300);
  assert.ok(early.every((p) => distM(first, p) <= 300));
  assert.ok(distM(first, r[r.length - 1]!) > 2500);
});

test('lineRoute crosses ZONE_ON_LINE', () => {
  const r = lineRoute();
  assert.ok(r.some((p) => distM(ZONE_ON_LINE, p) < 10));
  assert.ok(r.filter((p) => distM(ZONE_ON_LINE, p) > ZONE_ON_LINE.radius_m).length > 100);
});

test('pacedPoints samples legs at 1 Hz with exact leg boundaries', () => {
  const p = pacedPoints([{ m: 1000, s: 250, hr: 150 }, { m: 0, s: 10 }, { m: 500, s: 100, hr: 160 }]);
  assert.equal(p.length, 361);
  assert.equal(p[250]?.dist, 1000);
  assert.equal(p[255]?.dist, 1000);
  assert.equal(p[360]?.dist, 1500);
  assert.equal(p[0]?.hr, 150);
  assert.equal(p[300]?.hr, 160);
});

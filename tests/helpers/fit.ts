// Test-only helpers: synthetic FIT bytes (built in memory with fitsdk's Encoder),
// synthetic routes in metres around an arbitrary origin, and an independent
// haversine for geometric assertions. Never reads or writes a real .fit file.
import { Encoder, Profile } from '@garmin/fitsdk';
import type { Mesg } from '@garmin/fitsdk';

export type FitPoint = {
  t: number;
  lat?: number;
  lon?: number;
  dist?: number;
  hr?: number;
  alt?: number;
  cadence?: number;
};

export type FitTotals = {
  distance_m?: number;
  elapsed_s?: number;
  moving_s?: number;
  elev_gain_m?: number;
  avg_hr?: number;
  max_hr?: number;
  avg_running_cadence?: number;
};

export type MakeFitOpts = {
  start: Date;
  points: FitPoint[];
  sport?: string;
  subSport?: string;
  totals?: FitTotals;
};

export const degToSemicircles = (deg: number): number => Math.round((deg * 2 ** 31) / 180);

// fitsdk's .d.ts types enums as numbers, but the Encoder accepts the profile's string names.
function write(enc: Encoder, mesgNum: number | undefined, mesg: Record<string, unknown>): void {
  if (mesgNum === undefined) throw new Error('unknown FIT message number');
  enc.onMesg(mesgNum, mesg as Mesg);
}

export function makeFit(opts: MakeFitOpts): Uint8Array {
  const { start, points } = opts;
  const at = (t: number) => new Date(start.getTime() + t * 1000);
  const lastT = points.length ? Math.max(...points.map((p) => p.t)) : 0;
  const lastDist = points.reduce((m, p) => (p.dist !== undefined && p.dist > m ? p.dist : m), 0);
  const tot = opts.totals ?? {};
  const sport = opts.sport ?? 'running';
  const subSport = opts.subSport ?? 'generic';
  const end = at(lastT);

  const summary: Record<string, unknown> = {
    timestamp: end,
    startTime: start,
    sport,
    subSport,
    totalElapsedTime: tot.elapsed_s ?? lastT,
    totalTimerTime: tot.moving_s ?? lastT,
    totalDistance: tot.distance_m ?? lastDist,
  };
  if (tot.elev_gain_m !== undefined) summary.totalAscent = tot.elev_gain_m;
  if (tot.avg_hr !== undefined) summary.avgHeartRate = tot.avg_hr;
  if (tot.max_hr !== undefined) summary.maxHeartRate = tot.max_hr;
  if (tot.avg_running_cadence !== undefined) summary.avgCadence = tot.avg_running_cadence; // avgRunningCadence is its running subfield; the Encoder ignores subfields

  const enc = new Encoder();
  write(enc, Profile.MesgNum.FILE_ID, {
    type: 'activity',
    manufacturer: 'development',
    product: 1,
    serialNumber: 12345,
    timeCreated: start,
  });
  for (const p of points) {
    const rec: Record<string, unknown> = { timestamp: at(p.t) };
    if (p.lat !== undefined) rec.positionLat = degToSemicircles(p.lat);
    if (p.lon !== undefined) rec.positionLong = degToSemicircles(p.lon);
    if (p.dist !== undefined) rec.distance = p.dist;
    if (p.hr !== undefined) rec.heartRate = p.hr;
    if (p.alt !== undefined) {
      rec.altitude = p.alt;
      rec.enhancedAltitude = p.alt;
    }
    if (p.cadence !== undefined) rec.cadence = p.cadence;
    write(enc, Profile.MesgNum.RECORD, rec);
  }
  write(enc, Profile.MesgNum.LAP, { ...summary, messageIndex: 0, event: 'lap', eventType: 'stop' });
  write(enc, Profile.MesgNum.SESSION, { ...summary, messageIndex: 0, event: 'session', eventType: 'stop' });
  return enc.close();
}

// ---- geometry (independent of lib/geo.ts, used for assertions) ----

export type LatLon = { lat: number; lon: number };

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

export function distM(a: LatLon, b: LatLon): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const ORIGIN: LatLon = { lat: 45.0, lon: -73.0 };

/** Local flat projection: x metres east, y metres north of `origin`. */
export function toLatLon(x: number, y: number, origin: LatLon = ORIGIN): LatLon {
  const mPerDegLat = (2 * Math.PI * R) / 360;
  return {
    lat: origin.lat + y / mPerDegLat,
    lon: origin.lon + x / (mPerDegLat * Math.cos(rad(origin.lat))),
  };
}

// ---- synthetic routes: 1 Hz at 4 m/s (4:10/km), t in s, dist cumulative m ----

export type RoutePoint = { t: number; lat: number; lon: number; dist: number };

export const SPEED = 4;

function toRoute(xy: [number, number][]): RoutePoint[] {
  return xy.map(([x, y], i) => ({ t: i, dist: i * SPEED, ...toLatLon(x, y) }));
}

/**
 * Loop that comes back through the start mid-run: a 500 m-radius circle starting and
 * ending at the origin (~3.14 km), then a straight 2 km leg due south. The mid-run pass
 * of the start sits between the circle and the southern leg.
 */
export function loopRoute(): RoutePoint[] {
  const r = 500;
  const xy: [number, number][] = [];
  const n = Math.round((2 * Math.PI * r) / SPEED);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI; // centre (0, r); start at origin heading east
    xy.push([r * Math.sin(a), r - r * Math.cos(a)]);
  }
  for (let d = 0; d <= 2000; d += SPEED) xy.push([0, -d]);
  return toRoute(xy);
}

/**
 * Winding start: an Archimedean spiral out from the origin whose first 1.5 km of track
 * stays within 300 m of the start, then a straight 3 km leg outward.
 */
export function spiralStartRoute(): RoutePoint[] {
  const b = 280 / (3000 / 280); // r = b*theta, arc ~ b*theta^2/2 = 1500 m when r = 280
  const xy: [number, number][] = [];
  let theta = 0;
  let arc = 0;
  while (arc < 1500) {
    const r = b * theta;
    xy.push([r * Math.cos(theta), r * Math.sin(theta)]);
    const dTheta = SPEED / Math.sqrt(r * r + b * b);
    theta += dTheta;
    arc += SPEED;
  }
  const [x0, y0] = xy[xy.length - 1]!;
  const len = Math.hypot(x0, y0);
  for (let d = SPEED; d <= 3000; d += SPEED) xy.push([x0 + (x0 / len) * d, y0 + (y0 / len) * d]);
  return toRoute(xy);
}

/** Straight 6 km line due east; ZONE_ON_LINE (r = 500 m) sits on it at 3 km. */
export function lineRoute(lengthM = 6000): RoutePoint[] {
  const xy: [number, number][] = [];
  for (let d = 0; d <= lengthM; d += SPEED) xy.push([d, 0]);
  return toRoute(xy);
}

export const ZONE_ON_LINE = { ...toLatLon(3000, 0), radius_m: 500 };

/** A valid zone far from every synthetic route (for tests that are not about zones). */
export const FAR_ZONE = { ...toLatLon(50_000, 50_000), radius_m: 400 };

// ---- paced points for efforts/series: legs of {m metres in s seconds}, sampled at 1 Hz ----

export type Leg = { m: number; s: number; hr?: number };
export type PacedPoint = { t: number; dist: number; hr?: number };

export function pacedPoints(legs: Leg[]): PacedPoint[] {
  const total = legs.reduce((a, l) => a + l.s, 0);
  const out: PacedPoint[] = [];
  const at = (t: number): PacedPoint => {
    let t0 = 0;
    let d0 = 0;
    for (const l of legs) {
      if (t <= t0 + l.s) {
        const p: PacedPoint = { t, dist: d0 + (l.m * (t - t0)) / l.s };
        if (l.hr !== undefined) p.hr = l.hr;
        return p;
      }
      t0 += l.s;
      d0 += l.m;
    }
    const last = legs[legs.length - 1];
    const p: PacedPoint = { t, dist: d0 };
    if (last?.hr !== undefined) p.hr = last.hr;
    return p;
  };
  for (let t = 0; t <= total; t++) out.push(at(t));
  if (out.length && out[out.length - 1]!.t !== total) out.push(at(total));
  return out;
}

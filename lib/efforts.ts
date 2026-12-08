import { DISTANCES, type Distance } from './distances.ts';
import type { Point } from './fit.ts';

type DT = { t: number; d: number };
const EPS = 1e-6;

// Time at which cumulative distance first reaches `d`, interpolated between samples (xs sorted by t, d non-decreasing).
function timeAt(xs: DT[], d: number, from = 0): { t: number; j: number } | null {
  for (let j = Math.max(1, from); j < xs.length; j++) {
    const a = xs[j - 1]!;
    const b = xs[j]!;
    if (b.d + EPS >= d && b.d > a.d) return { t: a.t + ((Math.min(d, b.d) - a.d) / (b.d - a.d)) * (b.t - a.t), j };
    if (j === 1 && a.d + EPS >= d) return { t: a.t, j };
  }
  return null;
}

const MAX_SPEED = 12; // m/s

// Distance samples, dropping any that go backwards or imply an impossible speed (sensor glitches, resets).
function track(points: Point[]): DT[] {
  const out: DT[] = [];
  for (const p of points) {
    if (p.dist === undefined || !Number.isFinite(p.dist)) continue;
    const prev = out[out.length - 1];
    if (prev && (p.dist < prev.d || (p.dist - prev.d) / Math.max(p.t - prev.t, 1) > MAX_SPEED)) continue;
    out.push({ t: p.t, d: p.dist });
  }
  return out;
}

// Fastest elapsed time over any stretch of exactly D m. Distance-vs-time is piecewise linear, so the optimum has one
// end on a sample: try every sample as a start (end interpolated) and as an end (start interpolated). Two pointers, O(n).
function fastest(xs: DT[], D: number): number | null {
  let best = Infinity;
  let j = 1;
  for (let i = 0; i < xs.length; i++) {
    const end = timeAt(xs, xs[i]!.d + D, j);
    if (!end) break;
    j = end.j;
    best = Math.min(best, end.t - xs[i]!.t);
  }
  let i = 1;
  for (let k = 0; k < xs.length; k++) {
    if (xs[k]!.d - D < xs[0]!.d - EPS) continue;
    const start = timeAt(xs, xs[k]!.d - D, i);
    if (!start) continue;
    i = start.j;
    best = Math.min(best, xs[k]!.t - start.t);
  }
  return Number.isFinite(best) ? best : null;
}

export function bestEfforts(points: Point[], distances: Distance[] = DISTANCES): Record<string, number> {
  const xs = track(points);
  const out: Record<string, number> = {};
  if (xs.length < 2) return out;
  const total = xs[xs.length - 1]!.d - xs[0]!.d;
  for (const { key, m, bestEffort } of distances) {
    if (!bestEffort || m > total + EPS) continue;
    const s = fastest(xs, m);
    if (s !== null && s > 0) out[key] = Math.round(s);
  }
  return out;
}

export type Split = { km: number; s: number; hr?: number; elev_m?: number };
// A full split's `km` is its index (1, 2, 3 …); only the last, partial split's is its length (0.05–0.99).
export const splitKm = (s: { km: number }): number => (s.km >= 1 ? 1 : s.km);

// Value of `key` at time t, linearly interpolated between the samples that have it.
function valueAt(points: Point[], key: 'alt', t: number): number | undefined {
  let prev: Point | undefined;
  for (const p of points) {
    if (p[key] === undefined) continue;
    if (p.t >= t) return prev && p.t > prev.t ? prev[key]! + ((t - prev.t) / (p.t - prev.t)) * (p[key]! - prev[key]!) : p[key];
    prev = p;
  }
  return prev?.[key];
}

export function splits(points: Point[]): Split[] {
  const xs = track(points);
  if (xs.length < 2) return [];
  const d0 = xs[0]!.d;
  const total = xs[xs.length - 1]!.d - d0;
  const marks: { km: number; t: number }[] = [];
  for (let k = 1; k * 1000 <= total + EPS; k++) marks.push({ km: k, t: timeAt(xs, d0 + k * 1000)!.t });
  const rest = total - marks.length * 1000;
  if (rest >= 50 - EPS) marks.push({ km: Math.floor(rest / 10 + 1e-6) / 100, t: xs[xs.length - 1]!.t });

  let t0 = xs[0]!.t;
  return marks.map(({ km, t }, i) => {
    const hrs = points.filter((p) => p.hr !== undefined && (p.t > t0 || (i === 0 && p.t === t0)) && p.t <= t).map((p) => p.hr!);
    const a0 = valueAt(points, 'alt', t0);
    const a1 = valueAt(points, 'alt', t);
    const split: Split = { km, s: Math.round(t - t0) };
    if (hrs.length) split.hr = Math.round(hrs.reduce((x, y) => x + y, 0) / hrs.length);
    if (a0 !== undefined && a1 !== undefined) split.elev_m = Math.round(a1 - a0);
    t0 = t;
    return split;
  });
}

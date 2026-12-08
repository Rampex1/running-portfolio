// Training page data (R6), pure: months with their distance, pace at a fixed heart rate, and time per pace band.
import type { Sum } from './derive.ts';
import type { RunRecord } from './run.ts';

// A 30 s pace bucket is running when it is 2:00–15:00 /km: slower is standing still (GPS drift), faster a GPS spike.
export const RUNNING = { fastest: 120, slowest: 900 };
export const isRunning = (p: number) => p >= RUNNING.fastest && p <= RUNNING.slowest;

// 'YYYY-MM' months from `from` to `to`, inclusive.
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let y = +from.slice(0, 4), m = +from.slice(5, 7); ; m === 12 ? (y++, (m = 1)) : m++) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    out.push(month);
    if (month >= to.slice(0, 7)) return out;
  }
}

// Every month from the first with a run to today's, so a month without runs is a visible 0.
export function monthly(byMonth: Record<string, Sum>, today: string): { month: string; km: number; runs: number; moving_s: number }[] {
  const first = Object.keys(byMonth).sort()[0];
  if (!first) return [];
  return monthsBetween(first, today).map((month) => {
    const s = byMonth[month];
    return { month, km: (s?.distance_m ?? 0) / 1000, runs: s?.runs ?? 0, moving_s: s?.moving_s ?? 0 };
  });
}

// Each year's km per week over the days the log covers in it: from the first run, and up to today in the current year.
export function kmPerWeek(year: string, distance_m: number, first: string, today: string): number {
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
  const from = Math.max(day(`${year}-01-01`), day(first));
  const to = Math.min(day(`${year}-12-31`), day(today));
  return distance_m / 1000 / Math.max(1, (to - from + 1) / 7);
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2;
};

// Aerobic fitness: each month's median pace over outdoor runs of 3 km+ at the same average heart rate.
export function paceAtHr(runs: RunRecord[], { lo = 140, hi = 150, minRuns = 3 } = {}): { month: string; pace_s: number; runs: number }[] {
  const by: Record<string, number[]> = {};
  for (const r of runs) {
    if (r.sport === 'treadmill' || r.distance_m < 3000 || r.avg_hr === null || r.avg_hr < lo || r.avg_hr >= hi) continue;
    (by[r.start.slice(0, 7)] ??= []).push((r.moving_s / r.distance_m) * 1000);
  }
  return Object.keys(by)
    .sort()
    .filter((month) => by[month]!.length >= minRuns)
    .map((month) => ({ month, pace_s: median(by[month]!), runs: by[month]!.length }));
}

// The pace zone of a pace against the whole-second HM PR pace: race up to 5 s/km slower, tempo up to 35 s, else easy.
export const zoneOf = (p: number, hm: number): 'race' | 'tempo' | 'easy' => (p <= hm + 5 ? 'race' : p <= hm + 35 ? 'tempo' : 'easy');

// Time at race, tempo and easy pace since a date, relative to the HM PR pace (D23). Buckets are whole seconds, so the
// HM pace is rounded first: the labelled cut-offs ("≤ 3:51") then hold exactly. Treadmill pace comes from the watch's
// accelerometer, not GPS, so treadmill runs are left out, as in paceAtHr and the best efforts.
export function paceBands(runs: RunRecord[], hmPace_s: number, since: string): { race: number; tempo: number; easy: number } {
  const out = { race: 0, tempo: 0, easy: 0 };
  const hm = Math.round(hmPace_s);
  for (const r of runs) {
    if (r.start.slice(0, 10) < since || r.sport === 'treadmill') continue;
    for (const [, p] of r.pace_series) if (isRunning(p)) out[zoneOf(p, hm)] += 30;
  }
  return out;
}

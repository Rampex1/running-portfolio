// Training page data (R6), pure: months with their distance, pace at a fixed heart rate, and time per pace band.
import type { Sum } from './derive.ts';
import type { RunRecord } from './run.ts';

// A 30 s pace bucket is running when it is 2:00–15:00 /km: slower is standing still (GPS drift), faster a GPS spike.
export const RUNNING = { fastest: 120, slowest: 900 };
export const isRunning = (p: number) => p >= RUNNING.fastest && p <= RUNNING.slowest;

// Every month from the first with a run to today's, so a month without runs is a visible 0.
export function monthly(byMonth: Record<string, Sum>, today: string): { month: string; km: number; runs: number; moving_s: number }[] {
  const first = Object.keys(byMonth).sort()[0];
  if (!first) return [];
  const out = [];
  for (let y = +first.slice(0, 4), m = +first.slice(5, 7); ; m === 12 ? (y++, (m = 1)) : m++) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    const s = byMonth[month];
    out.push({ month, km: (s?.distance_m ?? 0) / 1000, runs: s?.runs ?? 0, moving_s: s?.moving_s ?? 0 });
    if (month >= today.slice(0, 7)) return out;
  }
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

// Time at race, tempo and easy pace since a date, relative to the HM PR pace (D23).
export function paceBands(runs: RunRecord[], hmPace_s: number, since: string): { race: number; tempo: number; easy: number } {
  const out = { race: 0, tempo: 0, easy: 0 };
  for (const r of runs) {
    if (r.start.slice(0, 10) < since) continue;
    for (const [, p] of r.pace_series) if (isRunning(p)) out[p <= hmPace_s + 5 ? 'race' : p <= hmPace_s + 35 ? 'tempo' : 'easy'] += 30;
  }
  return out;
}

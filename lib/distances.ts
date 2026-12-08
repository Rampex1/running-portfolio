// Canonical distances (design §5.2).
export type DistanceKey = '1500m' | '1k' | '1mi' | '5k' | '10k' | 'HM' | 'M';
export type Distance = { key: DistanceKey; m: number; bestEffort: boolean; raceTarget: boolean };

export const DISTANCES: Distance[] = [
  { key: '1500m', m: 1500, bestEffort: false, raceTarget: false },
  { key: '1k', m: 1000, bestEffort: true, raceTarget: false },
  { key: '1mi', m: 1609.34, bestEffort: true, raceTarget: true },
  { key: '5k', m: 5000, bestEffort: true, raceTarget: true },
  { key: '10k', m: 10000, bestEffort: true, raceTarget: true },
  { key: 'HM', m: 21097.5, bestEffort: true, raceTarget: true },
  { key: 'M', m: 42195, bestEffort: true, raceTarget: true },
];

// The distances the site shows (his choice, 2026-12-08): 1500 m, 5K, 10K and the half. Records are still derived for every
// distance in DISTANCES; pages filter with SHOWN, and shown() keeps only those keys of a PR map.
export const SHOWN: DistanceKey[] = ['1500m', '5k', '10k', 'HM'];
export const shown = <T>(prs: Partial<Record<DistanceKey, T>>): Partial<Record<DistanceKey, T>> =>
  Object.fromEntries(Object.entries(prs).filter(([k]) => SHOWN.includes(k as DistanceKey))) as Partial<Record<DistanceKey, T>>;

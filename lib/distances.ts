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

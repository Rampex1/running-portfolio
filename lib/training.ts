// Pace helpers shared by Home and the run pages (the Training page's charts left on 2026-12-08, for the calendar).

// A 30 s pace bucket is running when it is 2:00–15:00 /km: slower is standing still (GPS drift), faster a GPS spike.
export const RUNNING = { fastest: 120, slowest: 900 };
export const isRunning = (p: number) => p >= RUNNING.fastest && p <= RUNNING.slowest;

// The pace zone of a pace against the whole-second HM PR pace: race up to 5 s/km slower, tempo up to 35 s, else easy.
export const zoneOf = (p: number, hm: number): 'race' | 'tempo' | 'easy' => (p <= hm + 5 ? 'race' : p <= hm + 35 ? 'tempo' : 'easy');

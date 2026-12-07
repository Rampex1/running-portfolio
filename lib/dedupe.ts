type Summary = { start: string; distance_m: number };

// Same run if starts are within 60 s and distances within 1 % of the larger; the closest start wins.
export function findDuplicate(candidate: Summary, existing: (Summary & { id: string })[]): string | null {
  const t = Date.parse(candidate.start);
  let best: { id: string; dt: number } | null = null;
  for (const e of existing) {
    const dt = Math.abs(Date.parse(e.start) - t) / 1000;
    const max = Math.max(e.distance_m, candidate.distance_m);
    const dd = max === 0 ? 0 : Math.abs(e.distance_m - candidate.distance_m) / max;
    if (dt <= 60 && dd <= 0.01 + 1e-12 && (!best || dt < best.dt)) best = { id: e.id, dt };
  }
  return best?.id ?? null;
}

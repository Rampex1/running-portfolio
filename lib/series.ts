import type { Point } from './fit.ts';

// 30 s buckets from t = 0: mean HR (buckets without HR are left out) and pace in s/km from the distance covered
// between this bucket's first sample and the next bucket's first sample (0 when not moving).
export function series(points: Point[], step = 30): { hr_series: [number, number][]; pace_series: [number, number][] } {
  const hr_series: [number, number][] = [];
  const pace_series: [number, number][] = [];
  if (!points.length) return { hr_series, pace_series };
  const buckets = new Map<number, Point[]>();
  for (const p of points) {
    const b = Math.floor(p.t / step) * step;
    if (!buckets.has(b)) buckets.set(b, []);
    buckets.get(b)!.push(p);
  }
  const keys = [...buckets.keys()].sort((a, b) => a - b);
  const last = points[points.length - 1]!;
  keys.forEach((b, i) => {
    const ps = buckets.get(b)!;
    const hrs = ps.filter((p) => p.hr !== undefined).map((p) => p.hr!);
    if (hrs.length) hr_series.push([b, Math.round(hrs.reduce((x, y) => x + y, 0) / hrs.length)]);
    const a = ps.find((p) => p.dist !== undefined);
    const next = i + 1 < keys.length ? buckets.get(keys[i + 1]!)!.find((p) => p.dist !== undefined) : last;
    const dd = a && next?.dist !== undefined ? next.dist - a.dist! : 0;
    const dt = a && next ? next.t - a.t : 0;
    pace_series.push([b, dd > 0 && dt > 0 ? Math.round((dt / dd) * 1000) : 0]);
  });
  return { hr_series, pace_series };
}

// Routes page (M12): which runs have a route, grouped by month and by place, and one shared drawing per place.
import { haversineM } from './geo.ts';
import { pathOf, simplify } from './home.ts';
import { decode } from './polyline.ts';
import type { RunRecord } from './run.ts';

const NEAR_M = 30_000; // a place is every route starting within 30 km of its first one
const drawable = (route: string[] | null) => (route ?? []).map((s) => decode(s)).filter((s) => s.length >= 2);

// Treadmill runs carry no GPS; a route must have a segment of at least two points to draw.
export const hasRoute = (r: RunRecord): boolean => r.sport !== 'treadmill' && drawable(r.route).length > 0;

// Runs with a route by local month ('YYYY-MM'), newest month first; runs keep their input order.
export function byMonth(runs: RunRecord[]): { month: string; runs: RunRecord[] }[] {
  const months = new Map<string, RunRecord[]>();
  for (const r of runs.filter(hasRoute)) {
    const m = r.start.slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), r]);
  }
  return [...months].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([month, rs]) => ({ month, runs: rs }));
}

export type Place = { runs: RunRecord[]; first: string; last: string; label: string };

const mon = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
const monYear = (d: string) => `${mon(d)} ${d.slice(0, 4)}`;
const span = (a: string, b: string) =>
  a.slice(0, 7) === b.slice(0, 7) ? monYear(a) : a.slice(0, 4) === b.slice(0, 4) ? `${mon(a)}–${monYear(b)}` : `${monYear(a)}–${monYear(b)}`;
// The runs of points that pass `keep`, as separate segments (a dropped point splits its segment).
function split(seg: [number, number][], keep: (p: [number, number]) => boolean): [number, number][][] {
  const out: [number, number][][] = [[]];
  for (const p of seg) if (keep(p)) out.at(-1)!.push(p);
  else if (out.at(-1)!.length) out.push([]);
  return out.filter((s) => s.length >= 2);
}
const at = ([lat, lon]: [number, number]) => ({ lat, lon });

// Places by where each route starts (greedy, input order), biggest first. Places with fewer than `min` runs are only
// counted, as "elsewhere". Labels use dates, not place names: naming a place would need an outside geocoder.
export function places(runs: RunRecord[], min = 10): { places: Place[]; elsewhere: number } {
  const groups: { anchor: [number, number]; runs: RunRecord[] }[] = [];
  for (const r of runs.filter(hasRoute)) {
    const p = drawable(r.route)[0]![0]!;
    const g = groups.find((x) => haversineM(at(x.anchor), at(p)) <= NEAR_M);
    if (g) g.runs.push(r);
    else groups.push({ anchor: p, runs: [r] });
  }
  groups.sort((a, b) => b.runs.length - a.runs.length);
  const big = groups.filter((g) => g.runs.length >= min);
  return {
    places: big.map((g, i) => {
      const dates = g.runs.map((r) => r.start.slice(0, 10)).sort();
      const [first, last, n] = [dates[0]!, dates.at(-1)!, g.runs.length];
      return { runs: g.runs, first, last, label: i === 0 ? `Main area · ${n} runs since ${monYear(first)}` : `${span(first, last)} · ${n} runs` };
    }),
    elsewhere: groups.filter((g) => g.runs.length < min).reduce((n, g) => n + g.runs.length, 0),
  };
}

// Every route of a place in one shared projection (north up, longitude scaled by the cosine of the mean latitude),
// `w` wide and as tall as the place is. Points over 30 km from the first route's start are dropped, so a stray fix
// can't shrink the drawing,
// and the frame is where most runs go (see below). One path per route, so overlapping routes stack their opacity.
export function placeShape(routes: (string[] | null)[], w: number, pad = 8, tol = 0.6): { w: number; h: number; paths: string[] } {
  const all = routes.map(drawable);
  const anchor = all.find((segs) => segs.length)?.[0]?.[0];
  if (!anchor) return { w, h: 1, paths: routes.map(() => '') };
  const near = (p: [number, number]) => haversineM(at(anchor), at(p)) <= NEAR_M;
  // Split a segment wherever points were dropped; keep the pieces that can still be drawn.
  const kept = all.map((segs) => segs.flatMap((seg) => split(seg, near)));
  let [n, sum] = [0, 0];
  for (const segs of kept) for (const seg of segs) for (const [lat] of seg) [n, sum] = [n + 1, sum + lat];
  if (!n) return { w, h: 1, paths: routes.map(() => '') };
  const k = Math.cos((sum / n) * (Math.PI / 180));
  // The frame is where most runs go: each run's own extent, then the 10th percentile of their west (north, …) edges
  // and the 90th of their east (south, …) edges. Weighting runs, not GPS points, stops one long outing (thousands of
  // points) from setting the frame. Whatever falls outside is clipped (segments split there).
  const boxes = kept.filter((segs) => segs.length).map((segs) => {
    let [a, b, c, d] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const seg of segs) for (const [lat, lon] of seg) [a, b, c, d] = [Math.min(a, lon * k), Math.max(b, lon * k), Math.min(c, -lat), Math.max(d, -lat)];
    return [a, b, c, d];
  });
  // Low index rounded down, high rounded up: with up to 10 runs the frame is their full extent.
  const q = (i: number, f: number) => boxes.map((b) => b[i]!).sort((a, b) => a - b)[(f < 0.5 ? Math.floor : Math.ceil)(f * (boxes.length - 1))]!;
  const [x0, x1, y0, y1] = [q(0, 0.1), q(1, 0.9), q(2, 0.1), q(3, 0.9)];
  const s = (w - 2 * pad) / (x1 - x0 || y1 - y0 || 1);
  const h = Math.max(1, Math.round((y1 - y0) * s + 2 * pad));
  const inFrame = ([lat, lon]: [number, number]) => lon * k >= x0 && lon * k <= x1 && -lat >= y0 && -lat <= y1;
  const xy = ([lat, lon]: [number, number]): [number, number] => [pad + (lon * k - x0) * s, pad + (-lat - y0) * s];
  const clipped = kept.map((segs) => segs.flatMap((seg) => split(seg, inFrame)));
  return { w, h, paths: clipped.map((segs) => pathOf(segs.map((seg) => simplify(seg.map(xy), tol)))) };
}

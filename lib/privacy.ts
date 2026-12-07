// Route privacy (D10): applied before anything is written.
import { haversineM, type LatLon } from './geo.ts';
import type { Point } from './fit.ts';

export type Zone = { lat: number; lon: number; radius_m: number };

export function validateZones(zones: Zone[]): void {
  if (!zones.length) throw new Error('at least one private zone is required');
  if (zones.some((z) => !(z.radius_m >= 400))) throw new Error('private zone radius must be at least 400 m');
}

// Drops every fix within trimM (straight line) of the first or last GPS fix, anywhere in the run, and every fix inside
// a zone; splits into segments wherever a fix was dropped, so no line crosses a removed area. Records without a fix
// are ignored and don't split. Segments with fewer than 2 points are discarded.
export function trimRoute(points: Point[], opts: { trimM?: number; zones: Zone[] }): LatLon[][] {
  validateZones(opts.zones);
  const trimM = opts.trimM ?? 200;
  const fixes = points.filter((p) => p.lat !== undefined && p.lon !== undefined).map((p) => ({ lat: p.lat!, lon: p.lon! }));
  if (!fixes.length) return [];
  const first = fixes[0]!;
  const last = fixes[fixes.length - 1]!;
  const segments: LatLon[][] = [];
  let seg: LatLon[] = [];
  for (const p of fixes) {
    const removed =
      haversineM(p, first) <= trimM || haversineM(p, last) <= trimM || opts.zones.some((z) => haversineM(p, z) <= z.radius_m);
    if (!removed) seg.push(p);
    else if (seg.length) (segments.push(seg), (seg = []));
  }
  segments.push(seg);
  return segments.filter((s) => s.length >= 2);
}

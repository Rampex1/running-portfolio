// Route privacy (D10): applied before anything is written. Every input fails closed.
import { haversineM, type LatLon } from './geo.ts';
import type { Point } from './fit.ts';

export type Zone = { lat: number; lon: number; radius_m: number };

const MAX_SPEED = 12; // m/s; anything faster between fixes is a GPS glitch
const MAX_GAP_M = 100; // consecutive kept fixes further apart than this are not joined (dropout)
const SLACK_M = 1; // polyline rounding at 1e-5 deg can move a point ~0.8 m

const okLat = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 90;
const okLon = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 180;

export function validateZones(zones: Zone[]): void {
  if (!zones.length) throw new Error('at least one private zone is required');
  for (const z of zones) {
    if (!okLat(z.lat) || !okLon(z.lon)) throw new Error('private zone needs numeric lat and lon');
    if (!(Number.isFinite(z.radius_m) && z.radius_m >= 400)) throw new Error('private zone radius must be at least 400 m');
  }
}

type Fix = LatLon & { t: number; dist?: number };

// A jump between fixes is real if it is humanly possible in the time, or the watch's own distance counter moved as far.
function possible(p: Fix, f: Fix): boolean {
  const odometer = p.dist !== undefined && f.dist !== undefined ? (f.dist - p.dist) * 1.5 + 50 : 0;
  return haversineM(p, f) <= Math.max(MAX_SPEED * Math.max(f.t - p.t, 1), odometer);
}

// Groups fixes into chains of possible movement and keeps the longest, so a stale first fix, a wild
// last fix or a mid-run spike can neither move the trim reference nor be published.
function cleanFixes(fixes: Fix[]): Fix[] {
  const chains: Fix[][] = [];
  for (const f of fixes) {
    const chain = chains.findLast((c) => possible(c[c.length - 1]!, f));
    if (chain) chain.push(f);
    else chains.push([f]);
  }
  return chains.reduce<Fix[]>((best, c) => (c.length > best.length ? c : best), []);
}

function fixesOf(points: Point[]): Fix[] {
  return cleanFixes(points.filter((p) => okLat(p.lat) && okLon(p.lon)).map((p) => ({ t: p.t, dist: p.dist, lat: p.lat!, lon: p.lon! })));
}

// Splits fixes into segments wherever one is removed or two kept fixes are far apart; drops segments under 2 points.
function segments(fixes: Fix[], removed: (p: LatLon) => boolean): LatLon[][] {
  const out: LatLon[][] = [];
  let seg: LatLon[] = [];
  for (const f of fixes) {
    const p = { lat: f.lat, lon: f.lon };
    const gone = removed(p);
    const prev = seg[seg.length - 1];
    if (gone || (prev && haversineM(prev, p) > MAX_GAP_M)) {
      out.push(seg);
      seg = [];
    }
    if (!gone) seg.push(p);
  }
  out.push(seg);
  return out.filter((s) => s.length >= 2);
}

// The whole route, start to finish (privacy setting 'full', D15). GPS glitches are still removed.
export function fullRoute(points: Point[]): LatLon[][] {
  return segments(fixesOf(points), () => false);
}

// Drops every fix within trimM (straight line) of the first or last good fix, anywhere in the run, and every fix
// inside a zone; splits into segments wherever a fix was dropped or fixes are far apart, so no line crosses a removed
// area. Records without a fix are ignored. Segments with fewer than 2 points are discarded.
export function trimRoute(points: Point[], opts: { trimM?: number; zones: Zone[] }): LatLon[][] {
  validateZones(opts.zones);
  const trimM = opts.trimM ?? 200;
  if (!(Number.isFinite(trimM) && trimM >= 200)) throw new Error('trimM must be at least 200 m');
  const fixes = fixesOf(points);
  if (!fixes.length) return [];
  const first = fixes[0]!;
  const last = fixes[fixes.length - 1]!;
  return segments(
    fixes,
    (p) =>
      haversineM(p, first) <= trimM + SLACK_M ||
      haversineM(p, last) <= trimM + SLACK_M ||
      opts.zones.some((z) => haversineM(p, z) <= z.radius_m + SLACK_M),
  );
}

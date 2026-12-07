// Builds the committed run record (design §5.2). The route is trimmed before it is encoded; raw points never leave here.
import { bestEfforts, splits, type Split } from './efforts.ts';
import type { Activity } from './fit.ts';
import { encode } from './polyline.ts';
import { fullRoute, trimRoute, type Zone } from './privacy.ts';
import { series } from './series.ts';

export type Sport = 'run' | 'trail' | 'track' | 'treadmill';
export type RunRecord = {
  id: string;
  source: 'coros' | 'import';
  sport: Sport;
  name: string | null;
  start: string;
  distance_m: number;
  moving_s: number;
  elapsed_s: number;
  elev_gain_m: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  avg_cadence: number | null;
  splits: Split[];
  best_efforts: Record<string, number>;
  route: string[] | null;
  hr_series: [number, number][];
  pace_series: [number, number][];
};

const BY_CODE: Record<number, Sport> = { 100: 'run', 101: 'treadmill', 102: 'trail', 103: 'track' };

function sportOf(code: number | undefined, subSport: string | undefined): Sport {
  if (code !== undefined) {
    if (!BY_CODE[code]) throw new Error(`COROS sport code ${code} is not a run`);
    return BY_CODE[code];
  }
  return subSport === 'treadmill' || subSport === 'trail' || subSport === 'track' ? subSport : 'run';
}

// ISO 8601 local time in tz with its numeric offset, e.g. 2026-11-30T09:02:11-05:00.
export function isoInZone(d: Date, tz: string): string {
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(d);
  const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(d).find((p) => p.type === 'timeZoneName')!.value;
  const offset = name === 'GMT' ? '+00:00' : name.slice(3);
  return `${local.replace(' ', 'T')}${offset}`;
}

export function buildRun(
  activity: Activity,
  // privacy 'full' publishes whole routes (D15); anything else trims and requires zones (D10).
  opts: { id: string; name: string | null; sportCode?: number; tz: string; zones: Zone[]; trimM?: number; privacy?: 'hide' | 'full' },
): RunRecord {
  const { totals, points } = activity;
  const hasGps = points.some((p) => p.lat !== undefined && p.lon !== undefined);
  const segments = opts.privacy === 'full' ? fullRoute(points) : trimRoute(points, { zones: opts.zones, trimM: opts.trimM });
  const { hr_series, pace_series } = series(points);
  return {
    id: opts.id,
    source: opts.id.startsWith('coros-') ? 'coros' : 'import',
    sport: sportOf(opts.sportCode, activity.subSport),
    name: opts.name,
    start: isoInZone(activity.start, opts.tz),
    distance_m: Math.round(totals.distance_m),
    moving_s: Math.round(totals.moving_s),
    elapsed_s: Math.round(totals.elapsed_s),
    elev_gain_m: totals.elev_gain_m ?? null,
    avg_hr: totals.avg_hr ?? null,
    max_hr: totals.max_hr ?? null,
    avg_cadence: totals.avg_running_cadence === undefined ? null : Math.round(totals.avg_running_cadence * 2),
    splits: splits(points),
    best_efforts: bestEfforts(points),
    route: hasGps ? segments.map((s) => encode(s.map((p) => [p.lat, p.lon]))) : null,
    hr_series,
    pace_series,
  };
}

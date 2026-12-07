// Parses one FIT file in memory into points and session totals. Never logs or keeps the bytes.
import { Decoder, Stream } from '@garmin/fitsdk';
import { semicirclesToDeg } from './geo.ts';

export type Point = { t: number; lat?: number; lon?: number; dist?: number; hr?: number; alt?: number };
export type Totals = {
  distance_m: number;
  moving_s: number;
  elapsed_s: number;
  elev_gain_m?: number;
  avg_hr?: number;
  max_hr?: number;
  avg_running_cadence?: number;
};
export type Activity = { start: Date; sport: string; subSport?: string; totals: Totals; points: Point[] };

// What the decoder returns at runtime (dates converted, enums as names); its .d.ts types these as numbers.
type Session = {
  sport?: string;
  subSport?: string;
  startTime?: Date;
  totalDistance?: number;
  totalTimerTime?: number;
  totalElapsedTime?: number;
  totalAscent?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  avgRunningCadence?: number;
  avgCadence?: number;
};
type Rec = {
  timestamp?: Date;
  positionLat?: number;
  positionLong?: number;
  distance?: number;
  heartRate?: number;
  enhancedAltitude?: number;
  altitude?: number;
};

// Copies only defined values, so missing data stays absent rather than 0.
function defined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !Number.isNaN(v))) as T;
}

export function parseFit(bytes: Uint8Array): Activity {
  const decoder = new Decoder(Stream.fromByteArray(bytes));
  if (!decoder.isFIT() || !decoder.checkIntegrity()) throw new Error('not a valid FIT file');
  const { messages, errors } = decoder.read();
  if (errors.length) throw new Error(`FIT decode failed (${errors.length} errors)`);

  const session = ((messages.sessionMesgs ?? []) as Session[]).find((s) => s.sport === 'running');
  if (!session?.startTime) throw new Error('FIT has no running session');
  const start = session.startTime;

  // Only records inside this session: a multi-session file or a stray early timestamp must not leak in.
  const endT = session.totalElapsedTime === undefined ? Infinity : session.totalElapsedTime + 5;
  const points: Point[] = [];
  for (const r of (messages.recordMesgs ?? []) as Rec[]) {
    if (!r.timestamp) continue;
    const t = (r.timestamp.getTime() - start.getTime()) / 1000;
    if (t < 0 || t > endT) continue;
    const hasFix = r.positionLat !== undefined && r.positionLong !== undefined;
    points.push(
      defined({
        t,
        lat: hasFix ? semicirclesToDeg(r.positionLat!) : undefined,
        lon: hasFix ? semicirclesToDeg(r.positionLong!) : undefined,
        dist: r.distance,
        hr: r.heartRate,
        alt: r.enhancedAltitude ?? r.altitude,
      }),
    );
  }
  points.sort((a, b) => a.t - b.t);

  return defined({
    start,
    sport: session.sport!,
    subSport: session.subSport,
    totals: defined({
      distance_m: session.totalDistance ?? points.findLast((p) => p.dist !== undefined)?.dist ?? 0,
      moving_s: session.totalTimerTime ?? session.totalElapsedTime ?? points.at(-1)?.t ?? 0,
      elapsed_s: session.totalElapsedTime ?? points.at(-1)?.t ?? 0,
      elev_gain_m: session.totalAscent,
      avg_hr: session.avgHeartRate,
      max_hr: session.maxHeartRate,
      avg_running_cadence: session.avgRunningCadence ?? session.avgCadence,
    }),
    points,
  });
}

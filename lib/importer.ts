// One-time history import (D6): Strava archive entries → trimmed run records. Pure apart from the injected `read`.
import { gunzipSync } from 'node:zlib';
import { findDuplicate } from './dedupe.ts';
import { parseFit } from './fit.ts';
import { validateZones, type Zone } from './privacy.ts';
import { buildRun, type RunRecord } from './run.ts';
import { sportCode, type ArchiveEntry } from './strava.ts';

type Existing = { id: string; start: string; distance_m: number };
export type ImportResult = {
  records: { path: string; record: RunRecord }[];
  counts: { imported: number; hidden: number; nonFit: number; duplicate: number; failed: string[] };
  failedBy: Record<string, number>; // fixed reason labels only; error messages can quote file content
};

class Skip extends Error {}
const fail = (reason: string): never => {
  throw new Skip(reason);
};

export function importRuns(opts: {
  entries: ArchiveEntry[];
  read: (file: string) => Uint8Array | null;
  existing: Existing[];
  hidden: string[];
  zones: Zone[];
  tz: string;
  privacy?: 'hide' | 'full';
}): ImportResult {
  if (opts.privacy !== 'full') validateZones(opts.zones);
  const hidden = new Set(opts.hidden);
  const seen: Existing[] = [...opts.existing];
  const out: ImportResult = { records: [], counts: { imported: 0, hidden: 0, nonFit: 0, duplicate: 0, failed: [] }, failedBy: {} };
  for (const e of opts.entries) {
    const id = `import-${e.id}`;
    if (hidden.has(id)) {
      out.counts.hidden++;
      continue;
    }
    if (!/\.fit(\.gz)?$/i.test(e.file)) {
      out.counts.nonFit++;
      continue;
    }
    try {
      if (!/^\d+$/.test(e.id)) fail('bad-id'); // the id becomes a file path
      const raw = opts.read(e.file) ?? fail('missing-file');
      let bytes = raw;
      if (/\.gz$/i.test(e.file)) {
        try {
          bytes = new Uint8Array(gunzipSync(raw));
        } catch {
          fail('bad-gzip');
        }
      }
      let activity;
      try {
        activity = parseFit(bytes);
      } catch (err) {
        fail(/no running session/.test(String(err)) ? 'not-running' : 'bad-fit');
      }
      // Virtual runs (e.g. Zwift) carry real-world coordinates of courses never run: publish no route.
      if (e.type === 'Virtual Run') activity!.points = activity!.points.map(({ lat: _lat, lon: _lon, ...p }) => p);
      const hasGps = activity!.points.some((p) => p.lat !== undefined && p.lon !== undefined);
      let record: RunRecord;
      try {
        record = buildRun(activity!, { id, name: e.name || null, sportCode: sportCode(e.type, hasGps), tz: opts.tz, zones: opts.zones, privacy: opts.privacy });
      } catch {
        fail('build');
      }
      if (findDuplicate(record!, seen)) {
        out.counts.duplicate++;
        continue;
      }
      seen.push(record!);
      out.records.push({ path: `data/runs/${record!.start.slice(0, 4)}/${id}.json`, record: record! });
      out.counts.imported++;
    } catch (err) {
      const reason = err instanceof Skip ? err.message : 'other';
      out.counts.failed.push(e.id);
      out.failedBy[reason] = (out.failedBy[reason] ?? 0) + 1;
    }
  }
  return out;
}

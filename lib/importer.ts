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
};

export function importRuns(opts: {
  entries: ArchiveEntry[];
  read: (file: string) => Uint8Array | null;
  existing: Existing[];
  hidden: string[];
  zones: Zone[];
  tz: string;
}): ImportResult {
  validateZones(opts.zones);
  const hidden = new Set(opts.hidden);
  const seen: Existing[] = [...opts.existing];
  const out: ImportResult = { records: [], counts: { imported: 0, hidden: 0, nonFit: 0, duplicate: 0, failed: [] } };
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
      const raw = opts.read(e.file);
      if (!raw) throw new Error('missing file');
      const activity = parseFit(/\.gz$/i.test(e.file) ? new Uint8Array(gunzipSync(raw)) : raw);
      const hasGps = activity.points.some((p) => p.lat !== undefined && p.lon !== undefined);
      const record = buildRun(activity, { id, name: e.name || null, sportCode: sportCode(e.type, hasGps), tz: opts.tz, zones: opts.zones });
      if (findDuplicate(record, seen)) {
        out.counts.duplicate++;
        continue;
      }
      seen.push(record);
      out.records.push({ path: `data/runs/${record.start.slice(0, 4)}/${id}.json`, record });
      out.counts.imported++;
    } catch {
      out.counts.failed.push(e.id); // reason not kept: parse errors can quote file content
    }
  }
  return out;
}

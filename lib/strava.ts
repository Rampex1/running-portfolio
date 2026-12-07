// Strava account archive: activities.csv indexes each activity's original upload under activities/.
import { parseRows } from './csv.ts';

export type ArchiveEntry = { id: string; name: string; type: string; file: string };

const RUN_TYPES = new Set(['Run', 'Trail Run', 'Virtual Run']);
const COLUMNS = ['Activity ID', 'Activity Name', 'Activity Type', 'Filename'];

const rows = (csvText: string) => parseRows(csvText.replace(/^\uFEFF/, ''));

export function archiveEntries(csvText: string): ArchiveEntry[] {
  const [header = [], ...body] = rows(csvText);
  const [id, name, type, file] = COLUMNS.map((c) => {
    const i = header.indexOf(c);
    if (i < 0) throw new Error(`activities.csv has no "${c}" column`);
    return i;
  }) as [number, number, number, number];
  return body
    .filter((r) => RUN_TYPES.has(r[type] ?? ''))
    .map((r) => ({ id: r[id] ?? '', name: r[name] ?? '', type: r[type]!, file: r[file] ?? '' }));
}

// Count of every activity type in the archive, for the format check (types are not personal data).
export function activityTypes(csvText: string): Record<string, number> {
  const [header = [], ...body] = rows(csvText);
  const i = header.indexOf('Activity Type');
  const out: Record<string, number> = {};
  for (const r of body) if (r[i]) out[r[i]!] = (out[r[i]!] ?? 0) + 1;
  return out;
}

// COROS-style sport code for buildRun (COROS FITs leave subSport unset, so it's inferred).
export function sportCode(type: string, hasGps: boolean): 100 | 101 | 102 {
  if (type === 'Trail Run') return 102;
  if (type === 'Virtual Run' || !hasGps) return 101;
  return 100;
}

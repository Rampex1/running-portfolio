// Hourly sync planning (design §5.3 step 5): parse the COROS list and decide what to do with each listed run.
// Pure: no I/O. Start Coordinates in the list text are never read.
import { findDuplicate } from './dedupe.ts';
import { unwrapText } from './spike.ts';

export type Listed = { labelId: string; sportType: number; name: string | null; start: string; distance_m: number };
export type Existing = { id: string; start: string; distance_m: number; name: string | null };
export type Plan = {
  download: (Listed & { id: string })[];
  rename: { id: string; name: string | null }[];
  counts: { listed: number; ignored: number; hidden: number; unchanged: number; renamed: number; duplicate: number; retryLater: number; new: number };
};

export const RUN_CODES = [100, 101, 102, 103]; // outdoor, indoor, trail, track (findings/coros-access.md)
const RETRY_MS = 24 * 3600 * 1000;

const blocks = (text: string) => unwrapText(text).split(/^\s*\d+\. /m).slice(1);

// Every listed block, readable or not: list compares it with parseList to catch a COROS format change.
export const blockCount = (text: string): number => blocks(text).length;

export function parseList(text: string): Listed[] {
  const out: Listed[] = [];
  for (const block of blocks(text)) {
    const id = block.match(/LabelId: (\d+) \| SportType: (\d+)/);
    const start = block.match(/startTimestamp=(\d+)/);
    const km = block.match(/Distance: ([\d.]+) km/);
    if (!id || !start || !km) continue;
    out.push({
      labelId: id[1]!,
      sportType: Number(id[2]),
      name: block.match(/^\s*Location: (.*\S)\s*$/m)?.[1] ?? null,
      start: new Date(Number(start[1]) * 1000).toISOString(),
      distance_m: Math.round(Number(km[1]) * 1000),
    });
  }
  return out;
}

export function planSync(opts: { listed: Listed[]; existing: Existing[]; hidden: string[]; failures: Record<string, string>; now: Date }): Plan {
  const plan: Plan = {
    download: [],
    rename: [],
    counts: { listed: opts.listed.length, ignored: 0, hidden: 0, unchanged: 0, renamed: 0, duplicate: 0, retryLater: 0, new: 0 },
  };
  const byId = new Map(opts.existing.map((e) => [e.id, e]));
  const seen = [...opts.existing]; // grows with this batch, so one activity listed twice is downloaded once
  for (const l of opts.listed) {
    const id = `coros-${l.labelId}`;
    const known = byId.get(id);
    const failedAt = opts.failures[id];
    if (!RUN_CODES.includes(l.sportType)) plan.counts.ignored++;
    else if (opts.hidden.includes(id)) plan.counts.hidden++;
    else if (known && known.name === l.name) plan.counts.unchanged++;
    else if (known) {
      plan.rename.push({ id, name: l.name });
      plan.counts.renamed++;
    } else if (findDuplicate(l, seen)) plan.counts.duplicate++;
    else if (failedAt && opts.now.getTime() - Date.parse(failedAt) < RETRY_MS) plan.counts.retryLater++;
    else {
      plan.download.push({ ...l, id });
      seen.push({ id, start: l.start, distance_m: l.distance_m, name: l.name });
      plan.counts.new++;
    }
  }
  return plan;
}

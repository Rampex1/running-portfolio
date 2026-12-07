// One-time history import from a Strava account archive (design §5.4). Prints counts only, never names or coordinates.
// Usage: node --experimental-strip-types scripts/import.ts <export-dir> [--dry-run]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { importRuns } from '../lib/importer.ts';
import type { Zone } from '../lib/privacy.ts';
import type { RunRecord } from '../lib/run.ts';
import { activityTypes, archiveEntries } from '../lib/strava.ts';
import { at, main, readPrivate, routePrivacy } from './paths.ts';

await main(() => {
  const args = process.argv.slice(2);
  const flags = args.filter((a) => a.startsWith('-'));
  const positional = args.filter((a) => !a.startsWith('-'));
  if (flags.some((f) => f !== '--dry-run') || positional.length !== 1) throw new Error('usage: import.ts <export-dir> [--dry-run]');
  const dryRun = flags.includes('--dry-run');
  const privacy = routePrivacy();
  const zones = privacy === 'full' ? [] : readPrivate<Zone[]>('zones.json');
  const overrides = at('data/overrides.json');
  const hidden = existsSync(overrides) ? ((JSON.parse(readFileSync(overrides, 'utf8')) as { hidden?: string[] }).hidden ?? []) : [];
  const runsDir = at('data/runs');
  const existing = existsSync(runsDir)
    ? readdirSync(runsDir, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.json'))
        .map((f) => JSON.parse(readFileSync(join(runsDir, f), 'utf8')) as RunRecord)
    : [];

  const root = resolve(at(), positional[0]!);
  const read = (file: string): Uint8Array | null => {
    const p = resolve(root, file);
    if (!p.startsWith(root + sep) || !existsSync(p)) return null; // stay inside the export
    return new Uint8Array(readFileSync(p));
  };
  const csv = readFileSync(join(root, 'activities.csv'), 'utf8');
  const { records, counts, failedBy } = importRuns({
    entries: archiveEntries(csv),
    read,
    existing,
    hidden,
    zones,
    tz: process.env.TZ_HOME ?? 'America/Toronto',
    privacy,
  });
  if (!dryRun) {
    for (const { path, record } of records) {
      mkdirSync(dirname(at(path)), { recursive: true });
      writeFileSync(at(path), JSON.stringify(record) + '\n');
    }
  }
  console.log(JSON.stringify({ dryRun, privacy, existing: existing.length, types: activityTypes(csv), ...counts, failed: counts.failed.length, failedBy }));
  if (counts.failed.length) console.log(`failed ids: ${counts.failed.join(' ')}`);
});

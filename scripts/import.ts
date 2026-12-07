// One-time history import from a Strava account archive (design §5.4). Prints counts only, never names or coordinates.
// Usage: node --experimental-strip-types scripts/import.ts <export-dir> [--dry-run]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { importRuns } from '../lib/importer.ts';
import type { Zone } from '../lib/privacy.ts';
import type { RunRecord } from '../lib/run.ts';
import { archiveEntries } from '../lib/strava.ts';

const dir = process.argv[2];
const dryRun = process.argv.includes('--dry-run');
if (!dir) {
  console.error('usage: import.ts <export-dir> [--dry-run]');
  process.exit(2);
}
if (!existsSync('.private/zones.json')) throw new Error('.private/zones.json is missing; run scripts/zone.ts first');
const zones = JSON.parse(readFileSync('.private/zones.json', 'utf8')) as Zone[];
const hidden = existsSync('data/overrides.json')
  ? ((JSON.parse(readFileSync('data/overrides.json', 'utf8')) as { hidden?: string[] }).hidden ?? [])
  : [];
const existing = existsSync('data/runs')
  ? readdirSync('data/runs', { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join('data/runs', f), 'utf8')) as RunRecord)
  : [];

const root = resolve(dir);
const read = (file: string): Uint8Array | null => {
  const p = resolve(root, file);
  if (!p.startsWith(root + sep) || !existsSync(p)) return null; // stay inside the export
  return new Uint8Array(readFileSync(p));
};

const { records, counts } = importRuns({
  entries: archiveEntries(readFileSync(join(root, 'activities.csv'), 'utf8')),
  read,
  existing,
  hidden,
  zones,
  tz: process.env.TZ_HOME ?? 'America/Toronto',
});
if (!dryRun) {
  for (const { path, record } of records) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(record) + '\n');
  }
}
console.log(JSON.stringify({ dryRun, existing: existing.length, ...counts, failed: counts.failed.length }));
if (counts.failed.length) console.log(`failed ids: ${counts.failed.join(' ')}`);

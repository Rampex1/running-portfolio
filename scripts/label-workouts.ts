// Workout labels from the Strava archive's descriptions (lib/workouts.ts): writes data/workouts.json, run id → kind,
// for interval and threshold runs only (no entry means easy). Prints counts only: descriptions name friends and are
// never stored or printed. The labels are also training data for a later classifier of new COROS runs.
// Usage: node --experimental-strip-types scripts/label-workouts.ts <export-dir>
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseRows } from '../lib/csv.ts';
import { classify, type Workout } from '../lib/workouts.ts';
import { at, existingRuns, main } from './paths.ts';

await main(() => {
  const dir = process.argv[2];
  if (!dir || process.argv.length !== 3) throw new Error('usage: label-workouts.ts <export-dir>');
  const [header = [], ...body] = parseRows(readFileSync(join(resolve(at(), dir), 'activities.csv'), 'utf8').replace(/^﻿/, ''));
  const col = (c: string) => {
    const i = header.indexOf(c);
    if (i < 0) throw new Error(`activities.csv has no "${c}" column`);
    return i;
  };
  const [id, desc] = [col('Activity ID'), col('Activity Description')];
  const known = new Set(existingRuns().map((r) => r.id));
  const out: Record<string, Workout> = {};
  for (const r of body) {
    const run = `import-${r[id]}`;
    const kind = known.has(run) ? classify(r[desc]) : 'easy';
    if (kind !== 'easy') out[run] = kind;
  }
  const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(at('data/workouts.json'), JSON.stringify(sorted, null, 1) + '\n');
  const n = Object.values(out);
  console.log(JSON.stringify({ runs: known.size, interval: n.filter((k) => k === 'interval').length, threshold: n.filter((k) => k === 'threshold').length }));
});

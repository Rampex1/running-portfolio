// Workout labels from the Strava archive's descriptions (lib/workouts.ts classify), then the classifier for runs with
// no notes. His hand labels (data/workout-labels.json, from the labelling page) win over the note reader: race and
// skip keep a run out of training, and races (overrides or hand-labelled) never train it. Writes data/workouts.json (run id → interval or threshold; no entry means easy) and data/workout-model.json.
// Prints counts and accuracy only: descriptions name friends and are never stored or printed.
// Usage: node --experimental-strip-types scripts/label-workouts.ts <export-dir>
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseRows } from '../lib/csv.ts';
import { isRace } from '../lib/derive.ts';
import { parseOverrides } from '../lib/overrides.ts';
import { classify, features, kindOf, train, type Kind, type Workout } from '../lib/workouts.ts';
import { existsSync } from 'node:fs';
import { at, existingRuns, main } from './paths.ts';

// A note that looks like a workout but that classify reads as easy is an unsure label: kept out of training.
const unsure = (d: string, k: Kind) => k === 'easy' && /\d\s*[x×]|@\s*\d:\d\d|\br:/i.test(d);

await main(() => {
  const dir = process.argv[2];
  if (!dir || process.argv.length !== 3) throw new Error('usage: label-workouts.ts <export-dir>');
  const [header = [], ...body] = parseRows(readFileSync(join(resolve(at(), dir), 'activities.csv'), 'utf8').replace(/^\uFEFF/, ''));
  const col = (c: string) => {
    const i = header.indexOf(c);
    if (i < 0) throw new Error(`activities.csv has no "${c}" column`);
    return i;
  };
  const [id, desc] = [col('Activity ID'), col('Activity Description')];
  const notes = new Map(body.map((r) => [`import-${r[id]}`, (r[desc] ?? '').trim()]));
  const runs = existingRuns().filter((r) => notes.has(r.id));
  const o = parseOverrides(readFileSync(at('data/overrides.json'), 'utf8'));
  const hand = (existsSync(at('data/workout-labels.json')) ? JSON.parse(readFileSync(at('data/workout-labels.json'), 'utf8')) : {}) as Record<string, Kind | 'race' | 'skip'>;

  const out: Record<string, Workout> = {};
  const data: { x: number[]; y: Kind }[] = [];
  for (const r of runs) {
    const d = notes.get(r.id)!, h = hand[r.id];
    const k = h === 'race' || h === 'skip' ? classify(d) : h ?? classify(d);
    if (k !== 'easy') out[r.id] = k;
    if (h === 'race' || h === 'skip' || isRace(r, o) || (!h && unsure(d, k))) continue;
    data.push({ x: features(r), y: k });
  }
  writeFileSync(at('data/workouts.json'), JSON.stringify(Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b))), null, 1) + '\n');

  // 5-fold cross-validation (fixed interleaved folds), then the final model on every labelled run.
  let right = 0;
  for (let k = 0; k < 5; k++) {
    const m = train(data.filter((_, i) => i % 5 !== k).map((d) => d.x), data.filter((_, i) => i % 5 !== k).map((d) => d.y));
    data.forEach((d, i) => { if (i % 5 === k && kindOf(m, d.x) === d.y) right++; });
  }
  const model = train(data.map((d) => d.x), data.map((d) => d.y));
  const round = (a: number[]) => a.map((v) => Number(v.toPrecision(6)));
  writeFileSync(at('data/workout-model.json'), JSON.stringify({ mu: round(model.mu), sd: round(model.sd), W: model.W.map(round) }) + '\n');
  const n = Object.values(out);
  console.log(JSON.stringify({ runs: runs.length, interval: n.filter((k) => k === 'interval').length, threshold: n.filter((k) => k === 'threshold').length, trained_on: data.length, cv_accuracy: +(right / data.length).toFixed(3) }));
});

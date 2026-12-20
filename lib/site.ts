// The single data loader for every page (M5 ruling): hidden runs are removed once, here, before anything is derived.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { currentPRs, equivalence, isRace, prProgression, streak, todayIn, totals, yearsWithRuns } from './derive.ts';
import { editedRuns, parseOverrides, visibleRuns } from './overrides.ts';
import { loadPlans } from './plan.ts';
import type { RunRecord } from './run.ts';
import { dayEffort, kindTime, predict, type Model, type Workout } from './workouts.ts';

export type Site = ReturnType<typeof loadSite>;

export function loadSite(root: string, opts: { tz: string; now?: Date }) {
  const today = todayIn(opts.tz, opts.now);
  const file = join(root, 'data/overrides.json');
  const overrides = parseOverrides(existsSync(file) ? readFileSync(file, 'utf8') : null);
  const dir = join(root, 'data/runs');
  const all = existsSync(dir)
    ? readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.json'))
        .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as RunRecord)
    : [];
  const runs = editedRuns(visibleRuns(all, overrides), overrides).sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
  const progression = { all: prProgression(runs, overrides, 'all'), races: prProgression(runs, overrides, 'races') };
  const prs = { all: currentPRs(progression.all), races: currentPRs(progression.races) };
  const upcoming = overrides.upcoming && overrides.upcoming.date >= today ? overrides.upcoming : null;
  // Workout kinds (scripts/label-workouts.ts): his notes label every run from the Strava archive (no entry is easy);
  // runs synced since then have no notes, so the classifier trained on those labels guesses theirs.
  const json = <T>(f: string, empty: T): T => (existsSync(join(root, f)) ? JSON.parse(readFileSync(join(root, f), 'utf8')) : empty);
  const workouts = { ...json<Record<string, Workout>>('data/workouts.json', {}) };
  const model = json<Model | null>('data/workout-model.json', null);
  const hand = json<Record<string, string>>('data/workout-labels.json', {}); // hand labels; 'race' keeps a run off the card
  for (const r of runs) {
    const label = hand[r.id];
    if (label === 'easy') delete workouts[r.id];
    else if (label === 'interval' || label === 'threshold') workouts[r.id] = label;
    else if (model && r.source !== 'import' && label !== 'race' && !isRace(r, overrides)) {
      const predicted = predict(model, r);
      if (predicted !== 'easy') workouts[r.id] = predicted;
    }
  }
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 364 * 86_400_000).toISOString().slice(0, 10);
  const raceIds = new Set(runs.filter((r) => isRace(r, overrides) || hand[r.id] === 'race').map((r) => r.id));
  return {
    today,
    runs,
    overrides,
    totals: totals(runs, today),
    streak: streak(runs, today),
    progression,
    prs,
    equivalence: equivalence(prs.all),
    races: runs.filter((r) => isRace(r, overrides)),
    years: yearsWithRuns(runs),
    lastRun: runs[0] ?? null,
    upcoming,
    workouts,
    kinds: kindTime(runs, workouts, since, (id) => raceIds.has(id)), // running time per kind, last 12 months, races left out
    plans: loadPlans(root), // the coach's weeks (data/plans/), for the Training calendar
    effort: dayEffort(runs, (id) => (raceIds.has(id) ? 'race' : workouts[id] ?? 'easy')), // hardest run of each day
  };
}

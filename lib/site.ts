// The single data loader for every page (M5 ruling): hidden runs are removed once, here, before anything is derived.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { currentPRs, equivalence, isRace, prProgression, streak, todayIn, totals, yearsWithRuns } from './derive.ts';
import { editedRuns, parseOverrides, visibleRuns } from './overrides.ts';
import type { RunRecord } from './run.ts';
import { kindTime, type Workout } from './workouts.ts';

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
  // Workout labels (scripts/label-workouts.ts): run id → interval or threshold; a run with no label is easy.
  const wfile = join(root, 'data/workouts.json');
  const workouts = (existsSync(wfile) ? JSON.parse(readFileSync(wfile, 'utf8')) : {}) as Record<string, Workout>;
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 364 * 86_400_000).toISOString().slice(0, 10);
  const raceIds = new Set(runs.filter((r) => isRace(r, overrides)).map((r) => r.id));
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
  };
}

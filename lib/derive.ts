// Build-time aggregates (design §5.2 "Computed at build time"). Pure. A run's local date is the date part of its
// `start`, which import and sync write in TZ_HOME, so no time-zone maths happens here.
// Callers pass `visibleRuns(runs, overrides)` to every function: hidden runs must never reach a page. prProgression and
// yearInReview also filter, since they take the overrides anyway.
import { DISTANCES, type DistanceKey } from './distances.ts';
import { visibleRuns, type Overrides } from './overrides.ts';
import { isoInZone, type RunRecord } from './run.ts';

export type Sum = { runs: number; distance_m: number; moving_s: number };
export type Step = { date: string; time_s: number; run_id: string | null; source: 'effort' | 'race' | 'official'; delta_s: number | null };
type Progression = Partial<Record<DistanceKey, Step[]>>;

const DAY = 864e5;
const localDate = (r: RunRecord) => r.start.slice(0, 10);
const dayNum = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY;
const zero = (): Sum => ({ runs: 0, distance_m: 0, moving_s: 0 });

export const todayIn = (tz: string, now = new Date()): string => isoInZone(now, tz).slice(0, 10);

// ISO 8601 week: the week belongs to the year of its Thursday.
export function isoWeek(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7)); // that week's Thursday
  const year = d.getUTCFullYear();
  const week = 1 + Math.floor((d.getTime() - Date.UTC(year, 0, 1)) / DAY / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export function totals(runs: RunRecord[], today: string) {
  const out = { allTime: zero(), ytd: zero(), byYear: {} as Record<string, Sum>, byMonth: {} as Record<string, Sum>, byWeek: {} as Record<string, Sum>, byDay: {} as Record<string, Sum> };
  const add = (s: Sum, r: RunRecord) => {
    s.runs++;
    s.distance_m += r.distance_m;
    s.moving_s += r.moving_s;
  };
  for (const r of runs) {
    const d = localDate(r);
    add(out.allTime, r);
    if (d.slice(0, 4) === today.slice(0, 4)) add(out.ytd, r);
    add((out.byYear[d.slice(0, 4)] ??= zero()), r);
    add((out.byMonth[d.slice(0, 7)] ??= zero()), r);
    add((out.byWeek[isoWeek(d)] ??= zero()), r);
    add((out.byDay[d] ??= zero()), r);
  }
  return out;
}

export function streak(runs: RunRecord[], today: string): { current: number; longest: number; currentEnds: string | null } {
  const days = [...new Set(runs.map(localDate))].sort();
  let longest = 0;
  let len = 0;
  for (let i = 0; i < days.length; i++) {
    len = i > 0 && dayNum(days[i]!) - dayNum(days[i - 1]!) === 1 ? len + 1 : 1;
    longest = Math.max(longest, len);
  }
  const last = days.at(-1);
  const gap = last === undefined ? -1 : dayNum(today) - dayNum(last);
  const live = gap === 0 || gap === 1;
  return { current: live ? len : 0, longest, currentEnds: live ? last! : null };
}

// A race word, or a distance token that agrees with the measured distance ("1.5k" and "15k" are not 5k tokens).
const RACE_WORD = /race|marathon|parkrun|championship/i;
const TRAINING = /easy|tempo|workout|interval|repeat|long run|progress|recovery|warm|cool|@/i; // e.g. "10km Easy" is not a race
const TOKEN = /(?<![\d.])(5|10|21(?:\.1)?|42(?:\.2)?) ?km?\b/i;
const TOKEN_TARGET: Record<number, DistanceKey> = { 5: '5k', 10: '10k', 21: 'HM', 42: 'M' };

export function raceTarget(run: RunRecord): DistanceKey | null {
  return DISTANCES.find((d) => d.raceTarget && Math.abs(run.distance_m - d.m) / d.m <= 0.03)?.key ?? null;
}

// Treadmill runs are never races by name (D17): only races.add makes one a race.
function namedRace(run: RunRecord): boolean {
  const target = raceTarget(run);
  if (!run.name || !target || run.sport === 'treadmill' || TRAINING.test(run.name)) return false;
  const token = run.name.match(TOKEN);
  return token ? TOKEN_TARGET[Math.trunc(Number(token[1]))] === target : RACE_WORD.test(run.name);
}

export function isRace(run: RunRecord, o: Overrides): boolean {
  if (o.races?.remove?.includes(run.id)) return false;
  return Boolean(o.races?.add?.includes(run.id)) || namedRace(run);
}

// The efforts a run counts: none on a treadmill (no GPS), minus ignored GPS glitches, and minus a race's own distance
// (its result is the race time).
export function countedEfforts(run: RunRecord, o: Overrides): Partial<Record<DistanceKey, number>> {
  if (run.sport === 'treadmill') return {};
  const ignored = new Set((o.ignore_efforts ?? []).filter((e) => e.run === run.id).map((e) => e.distance));
  const target = isRace(run, o) ? raceTarget(run) : null;
  return Object.fromEntries(Object.entries(run.best_efforts).filter(([k]) => !ignored.has(k as DistanceKey) && k !== target)) as Partial<Record<DistanceKey, number>>;
}

export function prProgression(all: RunRecord[], o: Overrides, mode: 'all' | 'races'): Progression {
  type Cand = Omit<Step, 'delta_s'> & { distance: DistanceKey };
  const cands: Cand[] = [];
  for (const r of visibleRuns(all, o)) {
    const target = isRace(r, o) && !officialFor(r, o) ? raceTarget(r) : null; // a race with an official result counts that instead
    if (target) cands.push({ distance: target, date: localDate(r), time_s: r.elapsed_s, run_id: r.id, source: 'race' });
    if (mode === 'all') {
      const counted = countedEfforts(r, o);
      for (const d of DISTANCES) {
        const t = counted[d.key];
        if (d.bestEffort && t !== undefined) cands.push({ distance: d.key, date: localDate(r), time_s: t, run_id: r.id, source: 'effort' });
      }
    }
  }
  for (const p of o.prs ?? []) cands.push({ distance: p.distance, date: p.date, time_s: p.time_s, run_id: null, source: 'official' });
  // Same day: the fastest first, an official time first among equals, so input order never matters.
  cands.sort((a, b) => a.date.localeCompare(b.date) || a.time_s - b.time_s || Number(b.source === 'official') - Number(a.source === 'official'));
  const out: Progression = {};
  for (const c of cands) {
    const steps = (out[c.distance] ??= []);
    const best = steps.at(-1);
    const faster = !best || c.time_s < best.time_s;
    const officialTie = best && c.time_s === best.time_s && c.source === 'official' && best.source !== 'official';
    if (faster || officialTie) {
      const { distance: _d, ...step } = c;
      steps.push({ ...step, delta_s: best ? c.time_s - best.time_s : null });
    }
  }
  return out;
}

// The official result for a run: same day, and the nearest distance within 10 % of what the watch measured, so a 5K
// on a track-meet day keeps its own time even when the meet's 1500 m has an official one (the GPS mile of a 1500 m is 7 % off).
export function officialFor(run: RunRecord, o: Overrides): NonNullable<Overrides['prs']>[number] | undefined {
  const off = (p: { distance: DistanceKey }) => Math.abs(run.distance_m / DISTANCES.find((d) => d.key === p.distance)!.m - 1);
  return (o.prs ?? []).filter((p) => p.date === localDate(run) && off(p) <= 0.1).sort((a, b) => off(a) - off(b))[0];
}

// The races-only PR step a race set, if any, and whether it is still the current PR at that distance.
export function raceStep(run: RunRecord, o: Overrides, p: Progression): { distance: DistanceKey; step: Step; current: boolean } | null {
  const official = officialFor(run, o);
  for (const [distance, steps] of Object.entries(p) as [DistanceKey, Step[]][]) {
    const i = steps.findIndex((s) => s.run_id === run.id || (official && distance === official.distance && s.source === 'official' && s.date === official.date && s.time_s === official.time_s));
    if (i >= 0) return { distance, step: steps[i]!, current: i === steps.length - 1 };
  }
  return null;
}

export function currentPRs(p: Progression): Partial<Record<DistanceKey, Step>> {
  return Object.fromEntries(Object.entries(p).map(([k, steps]) => [k, steps!.at(-1)!]));
}

export const riegel = (time_s: number, from_m: number, to_m: number): number => time_s * (to_m / from_m) ** 1.06;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export function equivalence(prs: Partial<Record<DistanceKey, { time_s: number }>>) {
  const have = DISTANCES.filter((d) => prs[d.key]);
  const byDistance: Partial<Record<DistanceKey, { actual_s: number; predicted_s: number | null; gap_s: number | null; gap_pct: number | null }>> = {};
  let strongest: DistanceKey | null = null;
  let weakest: DistanceKey | null = null;
  for (const d of have) {
    const actual_s = prs[d.key]!.time_s;
    const others = have.filter((x) => x !== d).map((x) => riegel(prs[x.key]!.time_s, x.m, d.m));
    const predicted_s = others.length ? median(others) : null;
    const gap_s = predicted_s === null ? null : predicted_s - actual_s;
    const gap_pct = gap_s === null ? null : gap_s / actual_s; // ranked by percent, so a long race doesn't win on seconds alone
    byDistance[d.key] = { actual_s, predicted_s, gap_s, gap_pct };
    if (gap_pct === null) continue;
    if (strongest === null || gap_pct > byDistance[strongest]!.gap_pct!) strongest = d.key;
    if (weakest === null || gap_pct < byDistance[weakest]!.gap_pct!) weakest = d.key;
  }
  return { byDistance, strongest, weakest };
}

// Predicted times on the Records page (2026-12-08, replaces Riegel there): his potential at each distance if it were as
// strong as his best one. His own speed–distance curve, log(time) = a + b·log(distance): the slope b is fitted by least
// squares to his best time at every distance (the current records in `prog` and the GPS best efforts of every counted run,
// so workout speed counts), then the curve is moved down until it touches his strongest performance. So a prediction is
// never slower than its record, and equals it at his strongest distance (his choice: "surely my predicted is faster").
export function predictedTimes(all: RunRecord[], o: Overrides, prog: Progression, keys: readonly DistanceKey[]) {
  const best = new Map<DistanceKey, number>();
  const add = (k: DistanceKey, t: number | undefined) => {
    if (t && t < (best.get(k) ?? Infinity)) best.set(k, t);
  };
  for (const r of visibleRuns(all, o)) for (const [k, t] of Object.entries(countedEfforts(r, o))) add(k as DistanceKey, t);
  for (const x of DISTANCES) add(x.key, prog[x.key]?.at(-1)?.time_s);
  const pts = DISTANCES.filter((x) => best.has(x.key)).map((x) => [Math.log(x.m), Math.log(best.get(x.key)!)] as const);
  let curve: ((m: number) => number) | null = null;
  if (pts.length >= 2) {
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const b = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
    const a = Math.min(...pts.map(([x, y]) => y - b * x)); // through the strongest point; every other point sits on or above
    curve = (m) => Math.exp(a + b * Math.log(m));
  }
  const byDistance: Partial<Record<DistanceKey, { actual_s: number; predicted_s: number | null; gap_s: number | null; gap_pct: number | null }>> = {};
  for (const d of DISTANCES.filter((x) => keys.includes(x.key) && prog[x.key]?.length)) {
    const actual_s = prog[d.key]!.at(-1)!.time_s;
    const predicted_s = curve && curve(d.m);
    const gap_s = predicted_s === null ? null : predicted_s - actual_s;
    byDistance[d.key] = { actual_s, predicted_s, gap_s, gap_pct: gap_s === null ? null : gap_s / actual_s };
  }
  return { byDistance };
}

// mode 'races' counts race results and official results only (the site's choice since 2026-12-08); 'all' adds GPS efforts.
export function yearInReview(all: RunRecord[], o: Overrides, year: string, mode: 'all' | 'races' = 'all') {
  const runs = visibleRuns(all, o).filter((r) => localDate(r).slice(0, 4) === year);
  const t = totals(runs, `${year}-12-31`);
  const months = Object.entries(t.byMonth).sort((a, b) => b[1].distance_m - a[1].distance_m || a[0].localeCompare(b[0]));
  const longest = [...runs].sort((a, b) => b.distance_m - a.distance_m || a.start.localeCompare(b.start))[0];
  const prsSet = Object.entries(prProgression(all, o, mode)).flatMap(([distance, steps]) =>
    steps!.filter((s) => s.date.slice(0, 4) === year).map((s) => ({ ...s, distance: distance as DistanceKey })),
  );
  return {
    totals: t.allTime,
    biggestMonth: months[0] ? { month: months[0][0], distance_m: months[0][1].distance_m } : null,
    longestRun: longest ? { id: longest.id, distance_m: longest.distance_m } : null,
    prsSet,
    races: runs.filter((r) => isRace(r, o)).map((r) => r.id),
  };
}

export const yearsWithRuns = (runs: RunRecord[]): string[] => [...new Set(runs.map((r) => localDate(r).slice(0, 4)))].sort();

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

// Estimate current form from actual finishes, including slower races. A workout split is not an all-out result.
export function predictedTimes(all: RunRecord[], o: Overrides, prog: Progression, keys: readonly DistanceKey[], today: string, workouts: Record<string, string>) {
  const results = [...(o.prs ?? [])];
  const runs = visibleRuns(all, o).filter(r => localDate(r) <= today);
  for (const r of runs) {
    if (!isRace(r, o) || officialFor(r, o)) continue;
    const distance = raceTarget(r);
    if (distance) results.push({ distance, date: localDate(r), time_s: r.elapsed_s });
  }
  const history = results.flatMap((r) => {
    const age = dayNum(today) - dayNum(r.date);
    if (age < 0 || age > 730 || r.time_s <= 0) return [];
    const m = DISTANCES.find((d) => d.key === r.distance)!.m;
    return [{ m, t: r.time_s, age, weight: 2 ** (-age / 90) }];
  });
  const points = history.filter(p => p.age <= 365);
  // With three or more results, an unusually fast finish must not disqualify the rest.
  const scores = points.map((p) => riegel(p.t, p.m, 5000));
  const centre = scores.length >= 3 ? median(scores) : Math.min(...scores);
  const inRange = (p: (typeof history)[number]) => {
    const score = riegel(p.t, p.m, 5000);
    return score >= centre / 1.15 && score <= centre * 1.15;
  };
  const competitive = points.filter(inRange);
  const records = DISTANCES.flatMap(d => {
    const record = prog[d.key]?.findLast(step => step.date <= today);
    return record && keys.includes(d.key) ? [{ ...d, time: record.time_s }] : [];
  });

  // Compare like distances across at least a quarter. Short gaps exaggerate race-day noise.
  const trends = DISTANCES.flatMap(({ m }) => {
    const finishes = history.filter(p => p.m === m && inRange(p));
    const changes = finishes.flatMap(a => finishes.flatMap(b => {
      const days = a.age - b.age;
      if (days < 90 || b.age > 365) return [];
      // Logarithmic time dampens extrapolation as the four-month horizon grows relative to the evidence.
      return [Math.log(a.t / b.t) * Math.log1p(120 / days)];
    }));
    return changes.length ? [{ m, change: median(changes) }] : [];
  });

  // Compare the most recent fortnight to the preceding six weeks at the same scale.
  const recent = { km: 0, hard: 0 }, baseline = { km: 0, hard: 0 };
  const raceAge = Math.min(...points.map((p) => p.age));
  let idle = raceAge;
  let firstRecent = raceAge < 14 ? raceAge : -1;
  let lastPrior = raceAge >= 14 ? raceAge : Infinity;
  const block = () => ({ days: new Set<string>(), metres: 0, hard: 0 });
  const current = block(), prior = block();
  for (const r of runs) {
    const age = dayNum(today) - dayNum(localDate(r));
    if (age >= 168 || r.distance_m <= 0) continue;
    const hard = workouts[r.id] || isRace(r, o);
    const period = age < 84 ? current : prior;
    period.days.add(localDate(r));
    period.metres += r.distance_m;
    if (hard) period.hard++;
    if (age >= 56) continue;
    idle = Math.min(idle, age);
    if (age < 14) firstRecent = Math.max(firstRecent, age);
    else lastPrior = Math.min(lastPrior, age);
    const window = age < 14 ? recent : baseline;
    window.km += r.distance_m / 1000;
    if (hard) window.hard++;
  }
  const deficit = (current: number, prior: number) => prior ? Math.max(0, 1 - current * 3 / prior) : 0;
  const drop = (deficit(recent.km, baseline.km) + deficit(recent.hard, baseline.hard)) / 2;
  // shortcut: bounded layoff heuristic, recalibrate once there are post-break race results.
  const sparse = Math.max(0, drop - 0.5);
  // A comeback jog ends the idle streak, but the preceding break fades over the next fortnight.
  const breakEffect = (days: number) => Math.min(1, Math.max(0, (days - 7) / 14));
  const returning = firstRecent >= 0 && Number.isFinite(lastPrior)
    ? breakEffect(lastPrior - firstRecent) * (1 - firstRecent / 14) : 0;
  const adjustment = raceAge <= 7 ? 0 : Math.max(sparse, Math.max(breakEffect(idle), returning) * drop) * 0.05;
  const stale = idle >= 28;
  // Scale gains down when training drops. Extra mileage or harder sessions never earn a bonus.
  const support = stale || !prior.metres ? 0 : Math.min(1, current.days.size / prior.days.size,
    current.metres / prior.metres, current.hard / Math.max(1, prior.hard));
  const byDistance: Partial<Record<DistanceKey, { actual_s: number; predicted_s: number | null; potential_s: number }>> = {};
  for (const d of records) {
    const actual_s = d.time;
    let sum = 0, weight = 0;
    for (const p of competitive) {
      // Halve influence every 90 days and favour races close to the target distance.
      const w = p.weight * (Math.min(p.m, d.m) / Math.max(p.m, d.m)) ** 2;
      sum += w * riegel(p.t, p.m, d.m);
      weight += w;
    }
    const prepared = weight ? sum / weight : null;
    const predicted_s = prepared !== null && !stale ? prepared * (1 + adjustment) : null;
    let progress = 0, evidence = 0;
    for (const trend of trends) {
      const proximity = Math.min(trend.m, d.m) / Math.max(trend.m, d.m);
      progress += proximity * trend.change;
      evidence += proximity;
    }
    const gain = support * Math.max(0, progress) / Math.max(1, evidence);
    // A stale PR can lag demonstrated current form. Do not add the same improvement twice.
    const potential_s = Math.min(actual_s * Math.exp(-gain), prepared ?? Infinity);
    byDistance[d.key] = { actual_s, predicted_s, potential_s };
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

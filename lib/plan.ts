// Training plan (2026-12-08): his coach's weekly plan, read by Claude (scripts/plan.ts) into one file per week,
// data/plans/<monday>.json. Everything here is checked before it is written and again when the site loads it.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const PLAN_KINDS = ['easy', 'threshold', 'interval', 'race', 'rest'] as const; // Home's labels (lib/workouts.ts)
export type PlanKind = (typeof PLAN_KINDS)[number];
const STEP_TYPES = ['warmup', 'cooldown', 'run', 'reps', 'set'] as const;
type StepType = (typeof STEP_TYPES)[number];

export type Step = {
  type: StepType;
  count: number | null; // reps, or how many times a set repeats
  distance_m: number | null;
  duration_s: number | null;
  target_s: number | null; // time for one rep ("en 1:48"); target_to_s ends a range ("72 à 68")
  target_to_s: number | null;
  pace_s_km: number | null; // pace ("3:00/km"); pace_to_s_km ends a progression ("3:45 –> 3:25")
  pace_to_s_km: number | null;
  rest_s: number | null; // between reps ("r:2:30")
  rest_after_s: number | null; // after the set ("r:2:30-5" → 300)
  note: string | null; // anything else, in English ("or 30 s")
  steps: Step[] | null; // a set's own steps (never another set)
};
export type PlanDay = { date: string; weekday_fr: string; kind: PlanKind; title_en: string; est_km: number | null; original: string; steps: Step[] };
export type PlanWeek = { start: string; days: PlanDay[] };

// ---- The JSON schema Claude must answer in. Structured outputs need every field required and allow at most 16
// nullable fields in a schema, so Claude writes 0, "" or [] for "not given" and fromClaude() turns those into null.
const num = { type: 'number', description: '0 when not given' };
const stepProps = (inner: object | null) => ({
  type: { type: 'string', enum: inner ? [...STEP_TYPES] : STEP_TYPES.filter((t) => t !== 'set') },
  count: num,
  distance_m: num,
  duration_s: num,
  target_s: num,
  target_to_s: num,
  pace_s_km: num,
  pace_to_s_km: num,
  rest_s: num,
  rest_after_s: num,
  note: { type: 'string', description: '"" when none' },
  ...(inner && { steps: { type: 'array', items: inner, description: 'a set step only; [] for any other step' } }),
});
const object = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const innerStep = object(stepProps(null));
export const PLAN_SCHEMA = object({
  weeks: {
    type: 'array',
    items: object({
      start: { type: 'string', description: 'The Monday of the week, YYYY-MM-DD' },
      days: {
        type: 'array',
        items: object({
          date: { type: 'string', description: 'YYYY-MM-DD' },
          weekday_fr: { type: 'string', description: 'The French day name as written: Lundi … Dimanche' },
          kind: { type: 'string', enum: [...PLAN_KINDS] },
          title_en: { type: 'string', description: 'A short English summary, at most 60 characters' },
          est_km: num,
          original: { type: 'string', description: "The coach's line for the day, verbatim, without the checkbox and day name" },
          steps: { type: 'array', items: object(stepProps(innerStep)) },
        }),
      },
    }),
  },
});

// Claude's answer in the stored shape: 0, "" and a non-set's [] become null, and an inner step gets steps null.
export function fromClaude(x: unknown): unknown {
  const step = (s: Record<string, unknown>): Step => {
    const out = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v === 0 || v === '' ? null : v])) as Step;
    out.steps = s.type === 'set' && Array.isArray(s.steps) ? (s.steps as Record<string, unknown>[]).map(step) : null;
    return out;
  };
  const weeks = (x as { weeks?: { days?: { est_km?: unknown; steps?: unknown }[] }[] })?.weeks;
  if (!Array.isArray(weeks)) return x;
  for (const w of weeks)
    for (const d of w?.days ?? []) {
      if (d.est_km === 0) d.est_km = null;
      if (Array.isArray(d.steps)) d.steps = (d.steps as Record<string, unknown>[]).map(step);
    }
  return x;
}

// ---- Validation
const DAY = 86_400_000;
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']; // getUTCDay() order
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

function checkStep(s: Step, where: string, inSet: boolean) {
  const fail = (why: string) => {
    throw new Error(`${where}: ${why}`);
  };
  if (!s || typeof s !== 'object') fail('a step is not an object');
  if (!STEP_TYPES.includes(s.type) || (inSet && s.type === 'set')) fail(`bad step type ${s.type}`);
  for (const k of ['count', 'distance_m', 'duration_s', 'target_s', 'target_to_s', 'pace_s_km', 'pace_to_s_km', 'rest_s', 'rest_after_s'] as const) {
    const v = s[k];
    if (v !== null && (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > 100_000)) fail(`${k} ${v} is out of range`);
  }
  if (s.count !== null && (!Number.isInteger(s.count) || s.count > 60)) fail(`count ${s.count} is not a whole number up to 60`);
  if (s.note !== null && typeof s.note !== 'string') fail('note is not text');
  if (s.type === 'set') {
    if (!Array.isArray(s.steps) || !s.steps.length) fail('a set has no steps');
    s.steps!.forEach((x) => checkStep(x, where, true));
  } else if (s.steps !== null) fail(`a ${s.type} step has steps of its own`);
}

// Throws with the first problem found; returns the weeks with their days in date order.
export function validatePlan(x: unknown): PlanWeek[] {
  const weeks = (x as { weeks?: unknown })?.weeks;
  if (!Array.isArray(weeks) || !weeks.length) throw new Error('no weeks in the plan');
  return weeks.map((w: PlanWeek) => {
    if (!isDate(w?.start) || new Date(utc(w.start)).getUTCDay() !== 1) throw new Error(`week start ${w?.start} is not a Monday`);
    if (!Array.isArray(w.days) || !w.days.length) throw new Error(`week of ${w.start} has no days`);
    const seen = new Set<string>();
    for (const d of w.days) {
      const where = `${w.start} ${d?.date}`;
      if (!isDate(d?.date)) throw new Error(`${where}: not a date`);
      const off = (utc(d.date) - utc(w.start)) / DAY;
      if (off < 0 || off > 6) throw new Error(`${where}: outside the week of ${w.start}`);
      if (seen.has(d.date)) throw new Error(`${where}: day listed twice`);
      seen.add(d.date);
      if (typeof d.weekday_fr !== 'string' || fold(d.weekday_fr) !== WEEKDAYS[new Date(utc(d.date)).getUTCDay()]) throw new Error(`${where}: ${d.weekday_fr} is not that date's weekday`);
      if (!PLAN_KINDS.includes(d.kind)) throw new Error(`${where}: unknown kind ${d.kind}`);
      if (typeof d.title_en !== 'string' || !d.title_en.trim() || d.title_en.length > 80) throw new Error(`${where}: bad title`);
      if (d.est_km !== null && (typeof d.est_km !== 'number' || !(d.est_km > 0 && d.est_km <= 60))) throw new Error(`${where}: est_km ${d.est_km} is out of range`);
      if (typeof d.original !== 'string') throw new Error(`${where}: no original line`);
      if (!Array.isArray(d.steps)) throw new Error(`${where}: steps is not a list`);
      d.steps.forEach((s) => checkStep(s, where, false));
    }
    return { start: w.start, days: [...w.days].sort((a, b) => a.date.localeCompare(b.date)) };
  });
}

// Every saved week (data/plans/*.json), checked; a bad file stops the build rather than showing a wrong calendar.
export function loadPlans(root: string): PlanWeek[] {
  const dir = join(root, 'data/plans');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort()
    .flatMap((f) => validatePlan({ weeks: [JSON.parse(readFileSync(join(dir, f), 'utf8'))] }));
}

// Reads the coach's text with `parse` (Claude, in scripts/plan.ts), checks it, then writes one file per week; a week
// already saved is replaced. Nothing is written unless the whole answer checks out, or with dryRun.
export async function addPlan(root: string, text: string, today: string, parse: (text: string, today: string) => Promise<unknown>, dryRun = false): Promise<PlanWeek[]> {
  if (!text.trim()) throw new Error('the plan is empty');
  if (text.length > 20_000) throw new Error('the plan is longer than 20,000 characters');
  const weeks = validatePlan(await parse(text, today));
  if (!dryRun) {
    mkdirSync(join(root, 'data/plans'), { recursive: true });
    for (const w of weeks) writeFileSync(join(root, 'data/plans', `${w.start}.json`), JSON.stringify(w, null, 2) + '\n');
  }
  return weeks;
}

export function removePlan(root: string, week: string, dryRun = false): void {
  if (!isDate(week)) throw new Error(`${week} is not a date`);
  const f = join(root, 'data/plans', `${week}.json`);
  if (!existsSync(f)) throw new Error(`no plan saved for the week of ${week}`);
  if (!dryRun) rmSync(f);
}

export const planDays = (weeks: PlanWeek[]): Map<string, PlanDay> => new Map(weeks.flatMap((w) => w.days.map((d) => [d.date, d] as const)));

// ---- English labels for the calendar's detail view
const clock = (s: number) => {
  const r = Math.round(s);
  return r < 60 ? `${r} s` : `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
};
const span = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : clock(s));
const dist = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${+(m / 1000).toFixed(2)} km`);
const range = (a: number | null, b: number | null, f: (n: number) => string) => (a === null ? '' : b === null ? f(a) : `${f(a)} → ${f(b)}`);

export function stepLabel(s: Step): string {
  const what = s.distance_m !== null ? dist(s.distance_m) : s.duration_s !== null ? span(s.duration_s) : '';
  const target = range(s.target_s, s.target_to_s, clock);
  const pace = range(s.pace_s_km, s.pace_to_s_km, clock);
  const rest = [s.rest_s !== null && `${span(s.rest_s)} rest`, s.rest_after_s !== null && `${span(s.rest_after_s)} after`].filter(Boolean).join(', ');
  const note = s.note ? ` (${s.note})` : '';
  const head =
    s.type === 'set'
      ? `${s.count ?? 1} × (${(s.steps ?? []).map(stepLabel).join(' + ')})`
      : s.type === 'warmup' || s.type === 'cooldown'
        ? `${what} ${s.type === 'warmup' ? 'warm-up' : 'cool-down'}`.trim()
        : `${s.count && s.count > 1 ? `${s.count} × ` : ''}${what}`.trim();
  return [head, target && `in ${target}`, pace && `at ${pace}/km`].filter(Boolean).join(' ') + (rest ? ` · ${rest}` : '') + note;
}

// ---- The calendar: one month as Monday–Sunday weeks, each day with its plan, the runs done that day and a status.
export type DayStatus = 'done' | 'missed' | 'today' | 'upcoming' | 'rest' | 'unplanned' | null;
export type CalDay<R> = { date: string; inMonth: boolean; plan: PlanDay | null; runs: R[]; status: DayStatus };

export function calendarMonth<R extends { start: string }>(month: string, plans: Map<string, PlanDay>, runs: R[], today: string): CalDay<R>[][] {
  const first = utc(`${month}-01`);
  const lead = (new Date(first).getUTCDay() + 6) % 7; // days before the 1st back to Monday
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const cells = Math.ceil((lead + Math.round((next.getTime() - first) / DAY)) / 7) * 7;
  const weeks: CalDay<R>[][] = [];
  for (let i = 0; i < cells; i++) {
    const date = new Date(first + (i - lead) * DAY).toISOString().slice(0, 10);
    const plan = plans.get(date) ?? null;
    const done = runs.filter((r) => r.start.slice(0, 10) === date); // a run's start carries its local offset: the local day
    const status: DayStatus = plan
      ? plan.kind === 'rest'
        ? 'rest'
        : done.length
          ? 'done'
          : date < today
            ? 'missed'
            : date === today
              ? 'today'
              : 'upcoming'
      : done.length
        ? 'unplanned'
        : null;
    if (i % 7 === 0) weeks.push([]);
    weeks.at(-1)!.push({ date, inMonth: date.startsWith(month), plan, runs: done, status });
  }
  return weeks;
}

// Every month with a plan or a run, oldest first, through the current month.
export function calendarMonths(plans: Map<string, PlanDay>, runs: { start: string }[], today: string): string[] {
  const set = new Set([...plans.keys(), ...runs.map((r) => r.start.slice(0, 10)), today].map((d) => d.slice(0, 7)));
  return [...set].filter((m) => m <= today.slice(0, 7) || [...plans.keys()].some((d) => d.startsWith(m))).sort();
}

// lib/plan.ts (2026-12-08): checking Claude's reading of the coach's plan, writing and removing weeks, the English
// step labels and the calendar month. Synthetic plans in the coach's format; Claude is replaced by a stub.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PLAN_SCHEMA, addPlan, fromClaude, calendarMonth, calendarMonths, loadPlans, planDays, removePlan, stepLabel, validatePlan, type PlanDay, type Step } from '../lib/plan.ts';

const S = (over: Partial<Step>): Step => ({
  type: 'run', count: null, distance_m: null, duration_s: null, target_s: null, target_to_s: null, pace_s_km: null, pace_to_s_km: null,
  rest_s: null, rest_after_s: null, note: null, steps: null, ...over,
});
const D = (date: string, weekday_fr: string, over: Partial<PlanDay> = {}): PlanDay => ({
  date, weekday_fr, kind: 'easy', title_en: '10 km easy', est_km: 10, original: '10 km jog;', steps: [S({ distance_m: 10000 })], ...over,
});
const week = (start: string, days: PlanDay[]) => ({ start, days });
const good = () => ({ weeks: [week('2030-03-04', [D('2030-03-06', 'Mercredi'), D('2030-03-04', 'Lundi')])] });

// ---- validatePlan
test('validatePlan accepts a good week and sorts its days by date', () => {
  const [w] = validatePlan(good());
  assert.deepEqual(w!.days.map((d) => d.date), ['2030-03-04', '2030-03-06']);
});

test('validatePlan accepts a week that runs across two months, and accents or case in the day name', () => {
  assert.doesNotThrow(() => validatePlan({ weeks: [week('2030-04-29', [D('2030-04-29', 'lundi'), D('2030-05-05', 'DIMANCHE')])] }));
  assert.doesNotThrow(() => validatePlan({ weeks: [week('2030-04-29', [D('2030-05-03', ' Véndredi ')])] }));
});

test('validatePlan rejects a week whose start is not a Monday', () => {
  assert.throws(() => validatePlan({ weeks: [week('2030-03-05', [D('2030-03-06', 'Mercredi')])] }), /not a Monday/);
});

test("validatePlan rejects a day whose French name is not that date's weekday", () => {
  assert.throws(() => validatePlan({ weeks: [week('2030-03-04', [D('2030-03-06', 'Jeudi')])] }), /weekday/);
});

test('validatePlan rejects a day outside its week, and a day listed twice', () => {
  assert.throws(() => validatePlan({ weeks: [week('2030-03-04', [D('2030-03-11', 'Lundi')])] }), /outside the week/);
  assert.throws(() => validatePlan({ weeks: [week('2030-03-04', [D('2030-03-04', 'Lundi'), D('2030-03-04', 'Lundi')])] }), /twice/);
});

test('validatePlan rejects an unknown kind, a bad date, an empty title and an absurd distance', () => {
  assert.throws(() => validatePlan({ weeks: [week('2030-03-04', [D('2030-03-04', 'Lundi', { kind: 'tempo' as never })])] }), /unknown kind/);
  assert.throws(() => validatePlan({ weeks: [week('2030-03-04', [D('2030-02-30', 'Lundi')])] }), /not a date/);
  assert.throws(() => validatePlan({ weeks: [week('2030-03-04', [D('2030-03-04', 'Lundi', { title_en: ' ' })])] }), /title/);
  assert.throws(() => validatePlan({ weeks: [week('2030-03-04', [D('2030-03-04', 'Lundi', { est_km: 400 })])] }), /est_km/);
});

test('validatePlan rejects bad steps: a set in a set, a set without steps, steps on a rep, a negative or fractional count', () => {
  const day = (steps: Step[]) => ({ weeks: [week('2030-03-04', [D('2030-03-04', 'Lundi', { kind: 'interval', steps })])] });
  assert.throws(() => validatePlan(day([S({ type: 'set', count: 2, steps: [S({ type: 'set', steps: [S({})] })] })])), /bad step type/);
  assert.throws(() => validatePlan(day([S({ type: 'set', count: 2, steps: [] })])), /no steps/);
  assert.throws(() => validatePlan(day([S({ type: 'reps', count: 2, steps: [S({})] })])), /steps of its own/);
  assert.throws(() => validatePlan(day([S({ type: 'reps', count: -1 })])), /out of range/);
  assert.throws(() => validatePlan(day([S({ type: 'reps', count: 2.5 })])), /whole number/);
  assert.doesNotThrow(() => validatePlan(day([S({ type: 'set', count: 2, rest_after_s: 360, steps: [S({ type: 'reps', count: 1, distance_m: 1000 })] })])));
});

test('validatePlan rejects an answer with no weeks', () => {
  assert.throws(() => validatePlan({ weeks: [] }), /no weeks/);
  assert.throws(() => validatePlan(null), /no weeks/);
});

// ---- The schema Claude answers in: strict structured outputs need every object closed and every field required.
test('PLAN_SCHEMA closes every object and requires every property', () => {
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if (o.type === 'object') {
      assert.equal(o.additionalProperties, false);
      assert.deepEqual([...(o.required as string[])].sort(), Object.keys(o.properties as object).sort());
    }
    Object.values(o).forEach(walk);
  };
  walk(PLAN_SCHEMA);
});

test('PLAN_SCHEMA has at most 16 nullable (union) fields, the API limit', () => {
  const n = (JSON.stringify(PLAN_SCHEMA).match(/"anyOf"|"type":\[/g) ?? []).length;
  assert.ok(n <= 16, `${n} union fields`);
});

test('fromClaude turns 0, "" and a non-set\'s [] into null, and keeps a set\'s steps', () => {
  const z = { count: 0, distance_m: 0, duration_s: 0, target_s: 0, target_to_s: 0, pace_s_km: 0, pace_to_s_km: 0, rest_s: 0, rest_after_s: 0, note: '' };
  const raw = { weeks: [{ start: '2030-03-04', days: [D('2030-03-04', 'Lundi', { kind: 'interval', est_km: 0 as never, steps: [
    { ...z, type: 'warmup', distance_m: 2000, steps: [] },
    { ...z, type: 'set', count: 2, rest_after_s: 360, steps: [{ ...z, type: 'reps', count: 1, distance_m: 1000, target_s: 175, note: 'fast' }] },
  ] as never })] }] };
  const [w] = validatePlan(fromClaude(raw));
  const [day] = w!.days;
  assert.equal(day!.est_km, null);
  assert.deepEqual(day!.steps[0], S({ type: 'warmup', distance_m: 2000 }));
  assert.deepEqual(day!.steps[1]!.steps, [S({ type: 'reps', count: 1, distance_m: 1000, target_s: 175, note: 'fast' })]);
  assert.equal(day!.steps[1]!.rest_s, null);
});

// ---- addPlan / removePlan / loadPlans
const tmp = () => mkdtempSync(path.join(os.tmpdir(), 'plan-'));

test('addPlan writes one file per week, and a week added again replaces the saved one', async () => {
  const root = tmp();
  const two = { weeks: [good().weeks[0], week('2030-03-11', [D('2030-03-12', 'Mardi')])] };
  const weeks = await addPlan(root, 'Semaine du 4 au 10 mars: …', '2030-03-01', async () => two);
  assert.deepEqual(weeks.map((w) => w.start), ['2030-03-04', '2030-03-11']);
  assert.deepEqual(readdirSync(path.join(root, 'data/plans')).sort(), ['2030-03-04.json', '2030-03-11.json']);
  await addPlan(root, 'again', '2030-03-01', async () => ({ weeks: [week('2030-03-04', [D('2030-03-08', 'Vendredi', { title_en: 'Changed' })])] }));
  const saved = JSON.parse(readFileSync(path.join(root, 'data/plans/2030-03-04.json'), 'utf8'));
  assert.deepEqual(saved.days.map((d: PlanDay) => d.title_en), ['Changed']);
  assert.equal(loadPlans(root).length, 2);
});

test('addPlan passes the text and today to the reader', async () => {
  let seen: string[] = [];
  await addPlan(tmp(), 'the text', '2030-03-01', async (t, d) => ((seen = [t, d]), good()), true);
  assert.deepEqual(seen, ['the text', '2030-03-01']);
});

test('addPlan writes nothing when the answer does not check out, or on a dry run, or for an empty plan', async () => {
  const root = tmp();
  await assert.rejects(addPlan(root, 'x', '2030-03-01', async () => ({ weeks: [week('2030-03-05', [D('2030-03-06', 'Mercredi')])] })), /Monday/);
  await addPlan(root, 'x', '2030-03-01', async () => good(), true);
  await assert.rejects(addPlan(root, '  \n', '2030-03-01', async () => good()), /empty/);
  assert.equal(existsSync(path.join(root, 'data/plans')), false);
});

test('removePlan deletes one saved week; a missing week or a bad date is an error; a dry run keeps the file', async () => {
  const root = tmp();
  await addPlan(root, 'x', '2030-03-01', async () => good());
  removePlan(root, '2030-03-04', true);
  assert.ok(existsSync(path.join(root, 'data/plans/2030-03-04.json')));
  removePlan(root, '2030-03-04');
  assert.equal(existsSync(path.join(root, 'data/plans/2030-03-04.json')), false);
  assert.throws(() => removePlan(root, '2030-03-04'), /no plan saved/);
  assert.throws(() => removePlan(root, '../overrides'), /not a date/);
});

test('loadPlans of a repo without plans is empty, and a bad saved file stops the build', () => {
  assert.deepEqual(loadPlans(tmp()), []);
  const root = tmp();
  mkdirSync(path.join(root, 'data/plans'), { recursive: true });
  writeFileSync(path.join(root, 'data/plans/2030-03-05.json'), JSON.stringify(week('2030-03-05', [D('2030-03-06', 'Mercredi')])));
  assert.throws(() => loadPlans(root), /not a Monday/);
});

// ---- stepLabel
test('stepLabel reads warm-up, reps with time, pace and recovery, a progression, a set and a note', () => {
  assert.equal(stepLabel(S({ type: 'warmup', distance_m: 2000 })), '2 km warm-up');
  assert.equal(stepLabel(S({ type: 'cooldown', distance_m: 2000 })), '2 km cool-down');
  assert.equal(stepLabel(S({ type: 'reps', count: 2, distance_m: 600, target_s: 108, pace_s_km: 180, rest_s: 150, rest_after_s: 300 })), '2 × 600 m in 1:48 at 3:00/km · 2:30 rest, 5 min after');
  assert.equal(stepLabel(S({ type: 'reps', count: 6, distance_m: 1000, pace_s_km: 225, pace_to_s_km: 205, rest_s: 150 })), '6 × 1 km at 3:45 → 3:25/km · 2:30 rest');
  assert.equal(stepLabel(S({ type: 'reps', count: 6, distance_m: 400, target_s: 72, target_to_s: 68, rest_s: 90 })), '6 × 400 m in 1:12 → 1:08 · 1:30 rest');
  assert.equal(stepLabel(S({ type: 'reps', count: 5, duration_s: 60, pace_s_km: 190, rest_s: 60 })), '5 × 1 min at 3:10/km · 1 min rest');
  assert.equal(stepLabel(S({ type: 'reps', count: 5, distance_m: 200, rest_s: 45, note: 'or 30 s' })), '5 × 200 m · 45 s rest (or 30 s)');
  assert.equal(
    stepLabel(S({ type: 'set', count: 2, rest_after_s: 360, steps: [S({ type: 'reps', count: 1, distance_m: 1000, target_s: 175, rest_s: 240 }), S({ type: 'reps', count: 1, distance_m: 200, target_s: 33 })] })),
    '2 × (1 km in 2:55 · 4 min rest + 200 m in 33 s) · 6 min after',
  );
  assert.equal(stepLabel(S({ distance_m: 12000, note: 'includes the reps below' })), '12 km (includes the reps below)');
});

// ---- calendarMonth / calendarMonths
const runOn = (date: string) => ({ start: `${date}T08:00:00-05:00` });

test('calendarMonth lays a month out Monday to Sunday, padded with the neighbouring days', () => {
  const weeks = calendarMonth('2030-03', new Map(), [], '2030-03-15'); // 1 March 2030 is a Friday
  assert.ok(weeks.every((w) => w.length === 7));
  assert.equal(weeks[0]![0]!.date, '2030-02-25');
  assert.equal(weeks[0]![4]!.date, '2030-03-01');
  assert.equal(weeks.at(-1)!.at(-1)!.date, '2030-03-31');
  assert.equal(weeks.flat().filter((d) => d.inMonth).length, 31);
});

test('calendarMonth: done, missed, today, upcoming, rest and an unplanned run', () => {
  const plans = planDays(validatePlan({ weeks: [week('2030-03-04', [
    D('2030-03-04', 'Lundi'), D('2030-03-05', 'Mardi'), D('2030-03-06', 'Mercredi'), D('2030-03-07', 'Jeudi'), D('2030-03-08', 'Vendredi', { kind: 'rest', steps: [] }),
  ])] }));
  const days = new Map(calendarMonth('2030-03', plans, [runOn('2030-03-04'), runOn('2030-03-09'), runOn('2030-03-09')], '2030-03-06').flat().map((d) => [d.date, d]));
  assert.equal(days.get('2030-03-04')!.status, 'done');
  assert.equal(days.get('2030-03-05')!.status, 'missed');
  assert.equal(days.get('2030-03-06')!.status, 'today');
  assert.equal(days.get('2030-03-07')!.status, 'upcoming');
  assert.equal(days.get('2030-03-08')!.status, 'rest');
  assert.equal(days.get('2030-03-09')!.status, 'unplanned');
  assert.equal(days.get('2030-03-09')!.runs.length, 2);
  assert.equal(days.get('2030-03-10')!.status, null);
});

test("calendarMonth matches a run by its local date (the start's own offset), not UTC", () => {
  const plans = planDays(validatePlan(good()));
  const late = { start: '2030-03-04T22:30:00-05:00' }; // 03:30 UTC on the 5th
  assert.equal(calendarMonth('2030-03', plans, [late], '2030-03-20').flat().find((d) => d.date === '2030-03-04')!.status, 'done');
});

test('calendarMonths: every month with a run or a plan, through this month, plus future months with a plan', () => {
  const plans = planDays(validatePlan({ weeks: [week('2030-06-03', [D('2030-06-03', 'Lundi')])] }));
  assert.deepEqual(calendarMonths(plans, [runOn('2030-01-10'), runOn('2030-03-02')], '2030-03-15'), ['2030-01', '2030-03', '2030-06']);
});

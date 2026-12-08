// /training/ as the plan calendar (2026-12-08, replacing the M11 charts at the user's request) and /plan/, on a
// synthetic site: the real src/ built against a temp root whose data/ holds a few runs and two planned weeks.
//   March 2025: Mon 3 planned and run (done), Tue 4 planned, no run (missed), Thu 6 rest, Sat 8 an unplanned run
//   January 2099: a planned week, so a future month gets a page and its days are upcoming
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RunRecord } from '../lib/run.ts';
import type { PlanDay, Step } from '../lib/plan.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const BASE = '/running-portfolio/';
let out = '';

const run = (id: string, start: string): RunRecord => ({
  id, source: 'import', sport: 'run', name: null, start, distance_m: 10000, moving_s: 3000, elapsed_s: 3000,
  elev_gain_m: null, avg_hr: null, max_hr: null, avg_cadence: null, splits: [], best_efforts: {}, route: null, hr_series: [], pace_series: [],
});
const S = (over: Partial<Step>): Step => ({
  type: 'run', count: null, distance_m: null, duration_s: null, target_s: null, target_to_s: null, pace_s_km: null, pace_to_s_km: null,
  rest_s: null, rest_after_s: null, note: null, steps: null, ...over,
});
const D = (date: string, weekday_fr: string, over: Partial<PlanDay> = {}): PlanDay => ({
  date, weekday_fr, kind: 'easy', title_en: '10 km easy', est_km: 10, original: '10 km jog;', steps: [S({ distance_m: 10000 })], ...over,
});
const RUNS = [run('done-run', '2025-03-03T07:00:00-05:00'), run('extra-run', '2025-03-08T09:00:00-05:00'), run('feb-run', '2025-02-10T09:00:00-05:00')];
const PLANS = [
  {
    start: '2025-03-03',
    days: [
      D('2025-03-03', 'Lundi'),
      D('2025-03-04', 'Mardi', { kind: 'interval', title_en: '6 × 400 m', est_km: 7, original: '2km WU + 6x400m en 70 r:1:15 + 2CD.', steps: [S({ type: 'warmup', distance_m: 2000 }), S({ type: 'reps', count: 6, distance_m: 400, target_s: 70, rest_s: 75 }), S({ type: 'cooldown', distance_m: 2000 })] }),
      D('2025-03-06', 'Jeudi', { kind: 'rest', title_en: 'Rest', est_km: null, original: 'Repos.', steps: [] }),
    ],
  },
  { start: '2099-01-05', days: [D('2099-01-07', 'Mercredi', { kind: 'race', title_en: '1500 m time trial', est_km: 1.5, original: '1500m TT.', steps: [] })] },
];

before(() => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'training-'));
  cpSync(path.join(repo, 'src'), path.join(root, 'src'), { recursive: true }); // Astro can't compile a symlinked src/
  for (const d of ['public', 'lib', 'node_modules']) symlinkSync(path.join(repo, d), path.join(root, d));
  for (const f of ['astro.config.mjs', 'package.json', 'tsconfig.json']) copyFileSync(path.join(repo, f), path.join(root, f));
  for (const r of RUNS) {
    mkdirSync(path.join(root, 'data/runs', r.start.slice(0, 4)), { recursive: true });
    writeFileSync(path.join(root, 'data/runs', r.start.slice(0, 4), `${r.id}.json`), JSON.stringify(r));
  }
  mkdirSync(path.join(root, 'data/plans'), { recursive: true });
  for (const w of PLANS) writeFileSync(path.join(root, 'data/plans', `${w.start}.json`), JSON.stringify(w));
  out = path.join(root, 'dist');
  const env = { ...process.env };
  delete env.TZ_HOME;
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: root, env, encoding: 'utf8', timeout: 300_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
});

const page = (p: string) => readFileSync(path.join(out, p, 'index.html'), 'utf8');
const text = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const day = (html: string, date: string) => html.match(new RegExp(`<li[^>]*data-date="${date}"[\\s\\S]*?(?=<li[^>]*data-date|</ol>)`))?.[0] ?? '';
const attr = (s: string, a: string) => s.match(new RegExp(`\\b${a}="([^"]*)"`))?.[1];
const resolves = (href: string) => existsSync(path.join(out, href.replace(BASE, ''), 'index.html'));

test('/training/ is the current month, with a link to add a plan and no old charts', () => {
  const html = page('training');
  assert.match(html, /<section[^>]*class="card cal"[^>]*data-month="\d{4}-\d{2}"/);
  assert.ok(html.includes(`href="${BASE}plan/"`), 'no link to /plan/');
  assert.doesNotMatch(html, /chart monthly|pace-hr|class="card bands"|<table class="years"/);
});

test('a month page lays out Monday to Sunday: 7 cells a week, every day of the month once', () => {
  const html = page('training/2025-03');
  const dates = [...html.matchAll(/<li[^>]*data-date="([\d-]+)"/g)].map((m) => m[1]!);
  assert.equal(dates.length % 7, 0);
  assert.equal(dates[0], '2025-02-24'); // 1 March 2025 is a Saturday
  assert.equal(dates.filter((d) => d.startsWith('2025-03')).length, 31);
});

test('a planned day with a run is done and shows only its label; the details give the title and link the run', () => {
  const li = day(page('training/2025-03'), '2025-03-03');
  assert.equal(attr(li, 'data-status'), 'done');
  assert.equal(attr(li, 'data-kind'), 'easy');
  assert.match(text(li), /Done/);
  assert.equal(text(li.match(/<summary[\s\S]*?<\/summary>/)![0]), 'Easy run');
  assert.match(text(li.match(/<div class="cal-pop"[\s\S]*<\/div>/)![0]), /10 km easy/);
  assert.doesNotMatch(text(li), /5:00\/km|10\.0 km/, "the run's own distance and pace are not shown (user, 2026-12-08)");
  const href = attr(li.match(/<a class="cal-run"[^>]*>/)![0], 'href')!;
  assert.equal(href, `${BASE}runs/done-run/`);
  assert.ok(resolves(href), `${href} was not built`);
});

test("a past planned day with no run is missed, and its details give the steps and the coach's own line", () => {
  const li = day(page('training/2025-03'), '2025-03-04');
  assert.equal(attr(li, 'data-status'), 'missed');
  assert.match(text(li), /Missed/);
  assert.equal(text(li.match(/<summary[\s\S]*?<\/summary>/)![0]), 'Interval');
  const details = li.match(/<details[\s\S]*?<\/details>/)![0];
  assert.match(text(details), /6 × 400 m in 1:10 · 1:15 rest/);
  assert.match(text(details), /2 km warm-up/);
  assert.match(details, /<p class="cal-orig" lang="fr">2km WU \+ 6x400m en 70 r:1:15 \+ 2CD\.<\/p>/);
  assert.doesNotMatch(li, /class="cal-run"/);
});

test('a rest day is marked rest; a run on an unplanned day still shows', () => {
  const html = page('training/2025-03');
  assert.equal(attr(day(html, '2025-03-06'), 'data-status'), 'rest');
  assert.equal(text(day(html, '2025-03-06').match(/<summary[\s\S]*?<\/summary>/)![0]), 'Rest');
  const extra = day(html, '2025-03-08');
  assert.equal(attr(extra, 'data-status'), 'unplanned');
  assert.equal(attr(extra, 'data-kind'), 'easy'); // the kind it was run at (site.effort)
  assert.equal(text(extra.match(/<summary[\s\S]*?<\/summary>/)![0]), 'Easy run');
  assert.ok(extra.includes(`href="${BASE}runs/extra-run/"`));
});

test('the month header counts planned, done and missed days (rest days are not planned sessions)', () => {
  assert.match(text(page('training/2025-03')), /2 planned · 1 done · 1 missed/);
});

test('previous and next month links resolve; a future month with a plan has a page with upcoming days', () => {
  const html = page('training/2025-03');
  const prev = attr(html.match(/<a[^>]*rel="prev"[^>]*>/)![0], 'href')!;
  const next = attr(html.match(/<a[^>]*rel="next"[^>]*>/)![0], 'href')!;
  assert.equal(prev, `${BASE}training/2025-02/`);
  assert.ok(resolves(prev) && resolves(next), `${prev} or ${next} was not built`);
  const future = page('training/2099-01');
  assert.equal(attr(day(future, '2099-01-07'), 'data-status'), 'upcoming');
  assert.equal(attr(day(future, '2099-01-07'), 'data-kind'), 'race');
});

test('a month with no plan says so', () => {
  assert.match(text(page('training/2025-02')), /No plan this month/);
});

test('/plan/ is not indexed, lists the saved weeks newest first with a Remove button each, and has the form', () => {
  const html = page('plan');
  assert.match(html, /<meta name="robots" content="noindex"/);
  assert.match(html, /<textarea id="text"/);
  assert.deepEqual([...html.matchAll(/data-remove="([\d-]+)"/g)].map((m) => m[1]), ['2099-01-05', '2025-03-03']);
});

test("/plan/'s script starts the plan workflow on this repository and reaches no other host", () => {
  const html = page('plan');
  const hosts = new Set([...html.matchAll(/https?:\/\/([^/\s"'`<>()\\]+)/g)].map((m) => m[1]));
  assert.deepEqual([...hosts].filter((h) => h !== 'rampex1.github.io'), ['api.github.com']);
  assert.ok(html.includes('https://api.github.com/repos/Rampex1/running-portfolio/actions'));
  assert.ok(html.includes('/workflows/plan.yml/dispatches'));
  const script = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/g)!.join('');
  assert.ok(script.length < 6000, `${script.length} bytes of inline script`);
});

test('the Training tab is current on every calendar page', () => {
  for (const p of ['training', 'training/2025-03']) assert.match(page(p), new RegExp(`<a href="${BASE}training/" aria-current="page"`));
});

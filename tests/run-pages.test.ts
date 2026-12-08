// M10 run pages: build the real site once into a temp dir and check that every visible run has a page at
// /runs/<id>/, then check three sampled pages (the last run, the 2026-04-18 race, the newest run with a route) against
// their run records: header, race badge, stats, route, charts, splits and the counted best efforts. The build runs with
// TZ_HOME unset, so both sides use America/Toronto.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as derive from '../lib/derive.ts';
import { DISTANCES } from '../lib/distances.ts';
import { splitKm } from '../lib/efforts.ts';
import { routeShape } from '../lib/home.ts';
import type { RunRecord } from '../lib/run.ts';
import { loadSite } from '../lib/site.ts';
import { day, km, pace, time } from '../src/format.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const site = loadSite(repo, { tz: 'America/Toronto' });
let out = '';

const files = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(out, f)).isFile());

before(() => {
  out = mkdtempSync(path.join(os.tmpdir(), 'runs-'));
  const env = { ...process.env };
  delete env.TZ_HOME;
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: repo, env, encoding: 'utf8', timeout: 300_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
});

const decode = (s: string) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (s: string) => decode(s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A time as a whole token: "4:22" does not match inside "14:22" or "4:22:10".
const hasTime = (s: string, t: string) => new RegExp(`(?<![\\d:])${esc(t)}(?![\\d:])`).test(s);
// Start tags named `name` (or every tag, for '\w+') as attribute maps; a bare attribute has the value ''.
function tags(s: string, name: string): Record<string, string>[] {
  return [...s.matchAll(new RegExp(`<(${name})(\\s[^>]*)?>`, 'gi'))].map((m) =>
    Object.fromEntries([...(m[2] ?? '').matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((a) => [a[1]!.toLowerCase(), a[2] ?? a[3] ?? a[4] ?? ''])),
  );
}
// Every whole element (start tag to its matching end tag) in `s` of a <tag> whose start tag matches `attrs`.
function blocks(s: string, tag: string, attrs: RegExp): string[] {
  const found: string[] = [];
  for (const start of s.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'gi'))) {
    if (!attrs.test(start[0])) continue;
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
    re.lastIndex = start.index;
    let depth = 0;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      depth += m[1] ? -1 : 1;
      if (depth === 0) {
        found.push(s.slice(start.index, m.index + m[0].length));
        break;
      }
    }
  }
  return found;
}
const block = (s: string, tag: string, attrs: RegExp) => blocks(s, tag, attrs)[0];
const classes = (...names: string[]) => new RegExp(`\\bclass="${names.map((n) => `(?=[^"]*\\b${n}\\b)`).join('')}[^"]*"`);
const titles = (s: string) => [...s.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => m[1]!);
const jsBytes = (html: string) => {
  const external = files().filter((f) => f.endsWith('.js')).reduce((n, f) => n + statSync(path.join(out, f)).size, 0);
  const inline = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].reduce((n, m) => n + Buffer.byteLength(m[1]!), 0);
  return external + inline;
};

const read = (id: string) => {
  const f = path.join(out, 'runs', id, 'index.html');
  assert.ok(existsSync(f), `runs/${id}/index.html was not built`);
  return readFileSync(f, 'utf8');
};
const head = (html: string) => {
  const h = block(html, 'div', classes('run-head'));
  assert.ok(h, 'no <div class="run-head">');
  return h;
};
const counted = (r: RunRecord) => derive.countedEfforts(r, site.overrides);

// ---- one page per run ----

test('there is one runs/<id>/index.html per visible run', () => {
  const dir = path.join(out, 'runs');
  const built = existsSync(dir) ? readdirSync(dir).filter((id) => existsSync(path.join(dir, id, 'index.html'))) : [];
  assert.equal(built.length, site.runs.length);
  assert.deepEqual(built.sort(), site.runs.map((r) => r.id).sort());
});

test('no run page is built for a hidden run', () => {
  for (const id of site.overrides.hidden ?? []) assert.ok(!existsSync(path.join(out, 'runs', id)), `runs/${id}/ was built`);
});

// ---- sampled pages ----

const race0418 = site.races.find((r) => r.start.slice(0, 10) === '2026-04-18');
const SAMPLES: [string, RunRecord | undefined][] = [
  ['last run', site.lastRun ?? undefined],
  ['2026-04-18 race', race0418],
  ['newest run with a route', site.runs.find((r) => r.route !== null)],
];

for (const [label, run] of SAMPLES) {
  const sample = () => {
    assert.ok(run, `no ${label} in data/`);
    return { r: run, html: read(run.id) };
  };

  test(`${label}: the run-head <h1> shows the run name`, () => {
    const { r, html } = sample();
    const h1 = block(head(html), 'h1', /./);
    assert.ok(h1, 'no <h1> in the run-head');
    assert.ok(text(h1).includes(r.name ?? 'Run'), `"${text(h1)}" lacks "${r.name ?? 'Run'}"`);
  });

  test(`${label}: the run-head shows the date but not the start time of day`, () => {
    const { r, html } = sample();
    const t = text(head(html));
    const hhmm = r.start.slice(11, 16);
    assert.ok(!(r.name ?? '').includes(hhmm), `precondition: the name contains ${hhmm}`);
    assert.ok(t.includes(day(r.start)), `no ${day(r.start)} in ${t}`);
    assert.ok(!t.includes(hhmm), `the run-head shows the start time ${hhmm}: ${t}`);
  });

  test(`${label}: the run-head has a "Race" badge exactly when the run is a race`, () => {
    const { r, html } = sample();
    const n = blocks(head(html), 'span', classes('badge')).filter((b) => text(b) === 'Race').length;
    assert.equal(n, derive.isRace(r, site.overrides) ? 1 : 0);
  });

  test(`${label}: the stats show the distance to 2 decimals`, () => {
    const { r, html } = sample();
    assert.ok(text(html).includes(km(r.distance_m, 2)), `no ${km(r.distance_m, 2)}`);
  });

  test(`${label}: the stats show the moving pace followed by /km`, () => {
    const { r, html } = sample();
    const p = pace(r.moving_s, r.distance_m);
    assert.match(text(html), new RegExp(`(?<![\\d:])${esc(p)}\\s*/km`), `no ${p} /km`);
  });

  test(`${label}: the stats show the average heart rate in bpm when it is set`, () => {
    const { r, html } = sample();
    if (r.avg_hr === null) return;
    assert.match(text(html), new RegExp(`(?<![\\d.])${r.avg_hr}\\s*bpm`), `no ${r.avg_hr} bpm`);
  });

  test(`${label}: <svg class="route"> appears exactly when the route has a shape`, () => {
    const { r, html } = sample();
    assert.equal(/<svg\b[^>]*\bclass="route\b/.test(html), routeShape(r.route ?? null, 640, 360) !== null);
  });

  test(`${label}: a pace chart appears exactly when pace_series is non-empty, with one <title> per split`, () => {
    const { r, html } = sample();
    const fig = block(html, 'figure', classes('chart', 'pace'));
    assert.equal(fig !== undefined, r.pace_series.length > 0, 'pace chart presence');
    if (fig) assert.equal(titles(fig).length, r.splits.length);
  });

  test(`${label}: an HR chart appears exactly when hr_series is non-empty`, () => {
    const { r, html } = sample();
    assert.equal(block(html, 'figure', classes('chart', 'hr')) !== undefined, r.hr_series.length > 0);
  });

  test(`${label}: the splits table has one body row per split`, () => {
    const { r, html } = sample();
    const table = block(html, 'table', classes('splits'));
    if (r.splits.length === 0 && !table) return;
    assert.ok(table, 'no <table class="splits">');
    const tbody = block(table, 'tbody', /./);
    assert.ok(tbody, 'no <tbody> in the splits table');
    assert.equal(blocks(tbody, 'tr', /./).length, r.splits.length);
  });

  test(`${label}: the efforts table has one row per counted effort, in DISTANCES order, each with its time`, () => {
    const { r, html } = sample();
    const c = counted(r);
    const want = DISTANCES.map((d) => d.key).filter((k) => c[k] !== undefined);
    const table = block(html, 'table', classes('efforts'));
    if (want.length === 0 && !table) return;
    assert.ok(table, 'no <table class="efforts">');
    assert.deepEqual(tags(table, 'tr').filter((t) => 'data-distance' in t).map((t) => t['data-distance']), want);
    for (const k of want) {
      const row = block(table, 'tr', new RegExp(`\\bdata-distance="${esc(k)}"`))!;
      assert.ok(hasTime(text(row), time(c[k]!)), `${k}: no ${time(c[k]!)} in ${text(row)}`);
    }
  });

  test(`${label}: an effort row has a PR badge exactly when the run set that all-efforts PR step`, () => {
    const { r, html } = sample();
    const table = block(html, 'table', classes('efforts')) ?? '';
    for (const k of DISTANCES.map((d) => d.key).filter((k) => counted(r)[k] !== undefined)) {
      const row = block(table, 'tr', new RegExp(`\\bdata-distance="${esc(k)}"`));
      assert.ok(row, `no efforts row ${k}`);
      const n = blocks(row, 'span', classes('badge', 'pr')).filter((b) => text(b) === 'PR').length;
      const pr = site.progression.all[k]?.some((s) => s.run_id === r.id) ?? false;
      assert.equal(n, pr ? 1 : 0, k);
    }
  });
}

// ---- the 2026-04-18 race ----

const race = () => {
  assert.ok(race0418, 'no race on 2026-04-18');
  return { r: race0418, html: read(race0418.id) };
};

test('2026-04-18 race: the run-head shows the official 37:14 and "Official" outside the name', () => {
  const { html } = race();
  const h = head(html);
  const rest = text(h.replace(block(h, 'h1', /./) ?? '', ''));
  assert.ok(hasTime(rest, '37:14'), `no 37:14 outside the <h1>: ${rest}`);
  assert.ok(rest.includes('Official'), `no "Official": ${rest}`);
});

test('2026-04-18 race: the efforts table has no 10k row', () => {
  const { html } = race();
  const table = block(html, 'table', classes('efforts')) ?? '';
  assert.ok(!/\bdata-distance="10k"/.test(table), 'the race lists its own 10k effort');
});

test('2026-04-18 race: its GPS 10k effort (36:58) appears nowhere on the page', () => {
  const { r, html } = race();
  assert.equal(time(r.best_efforts['10k']!), '36:58', 'precondition: the 10k effort is 36:58');
  assert.ok(!hasTime(html, '36:58'), 'the page shows 36:58');
});

// ---- JS budget ----

test('a run page: inline and external JavaScript together total at most 20 KiB', () => {
  const { html } = race();
  const n = jsBytes(html);
  assert.ok(n <= 20480, `${n} bytes of JS`);
});

test('/races: inline and external JavaScript together total at most 20 KiB', () => {
  const f = path.join(out, 'races/index.html');
  assert.ok(existsSync(f), 'races/index.html was not built');
  const n = jsBytes(readFileSync(f, 'utf8'));
  assert.ok(n <= 20480, `${n} bytes of JS`);
});

// ---- M10 implementation: split paces (a full split's km is its index, not its length) ----
test('2026-04-18 race: every splits row shows that kilometre\'s own pace', () => {
  const r = site.races.find((x) => x.start.startsWith('2026-04-18'))!;
  const tbody = block(block(read(r.id), 'table', classes('splits'))!, 'tbody', /./)!;
  const rows = blocks(tbody, 'tr', /./).map((tr) => text(tr));
  assert.equal(rows.length, r.splits.length);
  r.splits.forEach((s, i) => assert.ok(hasTime(rows[i]!, pace(s.s, splitKm(s) * 1000)), `row ${i + 1}: ${rows[i]}`));
});

// ---- M10 review fixes: a race without an official time, and a run that set all-efforts PRs ----
test('the current 5K race PR page shows its race time, its distance and a current PR badge in the header', () => {
  const step = site.prs.races['5k']!;
  assert.ok(step.run_id, 'the 5K races PR is not a run');
  const r = site.runs.find((x) => x.id === step.run_id)!;
  const head = block(read(r.id), 'div', classes('run-head'))!;
  const meta = text(head.replace(/<h1\b[\s\S]*?<\/h1>/, ''));
  assert.ok(hasTime(meta, time(r.elapsed_s)), meta);
  assert.ok(meta.includes('5K'), meta);
  assert.match(head, /class="badge pr current"[^>]*>PR</);
});

test('a run that set all-efforts PRs has a PR badge on exactly those effort rows (at least one)', () => {
  const id = site.prs.all['10k']!.run_id!;
  const table = block(read(id), 'table', classes('efforts'))!;
  const want = DISTANCES.filter((d) => site.progression.all[d.key]?.some((s) => s.run_id === id) && derive.countedEfforts(site.runs.find((x) => x.id === id)!, site.overrides)[d.key] !== undefined).map((d) => d.key);
  assert.ok(want.length > 0);
  const got = blocks(table, 'tr', /data-distance=/).filter((tr) => /class="badge pr/.test(tr)).map((tr) => tr.match(/data-distance="([^"]+)"/)![1]);
  assert.deepEqual(got, want);
});

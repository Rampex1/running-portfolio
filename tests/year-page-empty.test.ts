// M13 review: the year pages' empty branches and the record badge, on a synthetic site (no real data, no coordinates).
// The real src/ is built against a temp root whose data/ holds three runs:
//   2023  a 5K effort of 20:00, first ever, later beaten  -> a records row without a badge; no races
//   2024  a slower 5K effort, not a race                   -> "No new records in 2024", "No races in 2024"
//   2025  a 5K race in 18:20                               -> a records row with the red badge; one race
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RunRecord } from '../lib/run.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
let out = '';

const run = (id: string, start: string, over: Partial<RunRecord>): RunRecord => ({
  id, source: 'import', sport: 'run', name: null, start, distance_m: 5000, moving_s: 1500, elapsed_s: 1500,
  elev_gain_m: null, avg_hr: null, max_hr: null, avg_cadence: null, splits: [], best_efforts: {}, route: null,
  hr_series: [], pace_series: [], ...over,
});
const RUNS = [
  run('first', '2023-05-01T08:00:00-04:00', { best_efforts: { '5k': 1200 } }),
  run('slow', '2024-05-01T08:00:00-04:00', { distance_m: 8000, moving_s: 2600, elapsed_s: 2600, best_efforts: { '5k': 1500 } }),
  run('race', '2025-05-01T08:00:00-04:00', { name: 'City 5K Race', moving_s: 1100, elapsed_s: 1100, best_efforts: { '5k': 1100 } }),
];

before(() => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'year-empty-'));
  cpSync(path.join(repo, 'src'), path.join(root, 'src'), { recursive: true }); // Astro can't compile a symlinked src/
  for (const d of ['public', 'lib', 'node_modules']) symlinkSync(path.join(repo, d), path.join(root, d));
  for (const f of ['astro.config.mjs', 'package.json', 'tsconfig.json']) copyFileSync(path.join(repo, f), path.join(root, f));
  for (const r of RUNS) {
    mkdirSync(path.join(root, 'data/runs', r.start.slice(0, 4)), { recursive: true });
    writeFileSync(path.join(root, 'data/runs', r.start.slice(0, 4), `${r.id}.json`), JSON.stringify(r));
  }
  // Race results only (user, 2026-12-08): 2023's record is an official result with no race run of its own.
  writeFileSync(path.join(root, 'data/overrides.json'), JSON.stringify({ prs: [{ distance: '5k', time_s: 1200, date: '2023-06-10', event: 'Spring 5K' }] }));
  out = path.join(root, 'dist');
  const env = { ...process.env };
  delete env.TZ_HOME;
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: root, env, encoding: 'utf8', timeout: 300_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
});

const page = (y: string) => readFileSync(path.join(out, 'year', y, 'index.html'), 'utf8');
const text = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const section = (s: string, cls: string) => s.match(new RegExp(`<section[^>]*class="[^"]*\\b${cls}\\b[^"]*"[\\s\\S]*?</section>`))?.[0] ?? '';
const row = (s: string, k: string) => s.match(new RegExp(`<tr[^>]*data-distance="${k}"[\\s\\S]*?</tr>`))?.[0];

test('a year with no new record and no race says so, with no rows and no race list', () => {
  const html = page('2024');
  assert.match(text(section(html, 'records')), /No new records in 2024/);
  assert.equal(row(html, '5k'), undefined);
  assert.match(text(html), /No races in 2024/);
  assert.doesNotMatch(html, /<ol class="races"/);
});

test('a year with a record but no race lists the record and says "No races"', () => {
  const html = page('2023');
  assert.ok(row(html, '5k'), 'no 5K row in 2023');
  assert.match(text(html), /No races in 2023/);
});

test('the red badge marks a record only while it still stands', () => {
  assert.doesNotMatch(row(page('2023'), '5k')!, /badge pr current/, '2023 5K was beaten in 2025');
  assert.match(row(page('2025'), '5k')!, /badge pr current/);
});

test('a first-ever time is not called an improvement', () => {
  assert.match(text(row(page('2023'), '5k')!), /first time recorded/);
  assert.match(text(row(page('2025'), '5k')!), /faster once/);
});

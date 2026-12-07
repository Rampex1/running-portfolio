// D15: route privacy is an explicit setting. 'full' publishes whole routes (glitches still removed); the default hides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRun } from '../lib/run.ts';
import { importRuns } from '../lib/importer.ts';
import { decode } from '../lib/polyline.ts';
import type { Activity, Point } from '../lib/fit.ts';
import { distM, loopRoute, makeFit, toLatLon, FAR_ZONE } from './helpers/fit.ts';

const activity = (points: Point[]): Activity => ({
  start: new Date('2026-06-01T10:00:00Z'),
  sport: 'running',
  totals: { distance_m: 5140, moving_s: 1285, elapsed_s: 1285 },
  points,
});
const decoded = (route: string[] | null) => (route ?? []).flatMap((s) => decode(s).map(([lat, lon]) => ({ lat, lon })));

test("privacy 'full' keeps the route from the very first to the very last fix, without zones", () => {
  const pts = loopRoute();
  const r = buildRun(activity(pts), { id: 'coros-1', name: null, tz: 'UTC', zones: [], privacy: 'full' });
  const d = decoded(r.route);
  assert.ok(distM(d[0]!, pts[0]!) < 1.5, 'starts at the raw start');
  assert.ok(distM(d[d.length - 1]!, pts[pts.length - 1]!) < 1.5, 'ends at the raw end');
  assert.equal(d.length, pts.length);
});

test("privacy 'full' still drops a wild GPS fix", () => {
  const pts: Point[] = loopRoute();
  const wild = toLatLon(5000, 5000);
  pts[300] = { ...pts[300]!, ...wild };
  const r = buildRun(activity(pts), { id: 'coros-1', name: null, tz: 'UTC', zones: [], privacy: 'full' });
  assert.ok(Math.min(...decoded(r.route).map((p) => distM(p, wild))) > 1000);
});

test('without a privacy setting, routes are still trimmed and zones still required', () => {
  const pts = loopRoute();
  const r = buildRun(activity(pts), { id: 'coros-1', name: null, tz: 'UTC', zones: [FAR_ZONE] });
  assert.ok(Math.min(...decoded(r.route).map((p) => distM(p, pts[0]!))) > 200);
  assert.throws(() => buildRun(activity(pts), { id: 'coros-1', name: null, tz: 'UTC', zones: [] }));
});

test("importRuns with privacy 'full' needs no zones", () => {
  const out = importRuns({
    entries: [{ id: '1', name: 'a', type: 'Run', file: 'a.fit' }],
    read: () => makeFit({ start: new Date('2026-06-01T10:00:00Z'), points: loopRoute() }),
    existing: [],
    hidden: [],
    zones: [],
    tz: 'UTC',
    privacy: 'full',
  });
  assert.equal(out.counts.imported, 1);
});

const repo = fileURLToPath(new URL('..', import.meta.url));
function importScript(root: string) {
  return spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(repo, 'scripts/import.ts'), 'export'], {
    cwd: os.tmpdir(),
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', PORTFOLIO_ROOT: root },
  });
}
function exportDir() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'pm-'));
  mkdirSync(path.join(root, 'export/activities'), { recursive: true });
  writeFileSync(path.join(root, 'export/activities/1.fit'), makeFit({ start: new Date('2026-06-01T10:00:00Z'), points: loopRoute() }));
  writeFileSync(path.join(root, 'export/activities.csv'), 'Activity ID,Activity Name,Activity Type,Filename\n1,a,Run,activities/1.fit\n');
  return root;
}

test('import.ts with privacy.json {"routes":"full"} imports without .private and publishes the full route', () => {
  const root = exportDir();
  writeFileSync(path.join(root, 'privacy.json'), '{"routes":"full"}\n');
  const r = importScript(root);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const rec = JSON.parse(readFileSync(path.join(root, 'data/runs/2026/import-1.json'), 'utf8'));
  assert.ok(distM(decoded(rec.route)[0]!, loopRoute()[0]!) < 1.5);
});

test('import.ts without privacy.json still requires zones; an unknown value fails closed', () => {
  const root = exportDir();
  assert.notEqual(importScript(root).status, 0);
  writeFileSync(path.join(root, 'privacy.json'), '{"routes":"ful"}\n');
  assert.notEqual(importScript(root).status, 0);
});

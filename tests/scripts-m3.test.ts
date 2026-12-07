// The M3 scripts, run in a throwaway repo root (PORTFOLIO_ROOT): fail closed, no coordinates on stdout, permissions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFit, loopRoute } from './helpers/fit.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
function sh(script: string, args: string[], root: string, input = '') {
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(repo, 'scripts', script), ...args], {
    cwd: os.tmpdir(),
    input,
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', PORTFOLIO_ROOT: root },
  });
  return { code: r.status, out: r.stdout + r.stderr };
}
const fresh = () => mkdtempSync(path.join(os.tmpdir(), 'm3-'));
const mode = (p: string) => (statSync(p).mode & 0o777).toString(8);

function withExport(root: string) {
  mkdirSync(path.join(root, 'export/activities'), { recursive: true });
  writeFileSync(path.join(root, 'export/activities/1.fit'), makeFit({ start: new Date('2026-06-01T10:00:00Z'), points: loopRoute() }));
  writeFileSync(path.join(root, 'export/activities.csv'), 'Activity ID,Activity Name,Activity Type,Filename\n1,"Secret Name",Run,activities/1.fit\n');
}

test('zone.ts reads coordinates from stdin, prints none, and writes 0700/0600', () => {
  const root = fresh();
  const r = sh('zone.ts', [], root, '45.123456 -73.654321\n');
  assert.equal(r.code, 0, r.out);
  assert.ok(!/45\.12|73\.65/.test(r.out), 'printed coordinates');
  assert.equal(mode(path.join(root, '.private')), '700');
  assert.equal(mode(path.join(root, '.private/zones.json')), '600');
  assert.equal(mode(path.join(root, '.private/home.json')), '600');
});

test('zone.ts rejects empty or out-of-range input and coordinates on argv', () => {
  for (const input of ['\n', ' \n', '0 0\n', '95 10\n', 'abc def\n']) {
    assert.notEqual(sh('zone.ts', [], fresh(), input).code, 0, JSON.stringify(input));
  }
  assert.notEqual(sh('zone.ts', ['45', '-73'], fresh()).code, 0);
});

test('a malformed .private file fails without quoting its content', () => {
  const root = fresh();
  mkdirSync(path.join(root, '.private'));
  writeFileSync(path.join(root, '.private/zones.json'), '[{"lat": 45.987654, "lon": −73.123456, "radius_m": 600}]');
  withExport(root);
  const r = sh('import.ts', ['export', '--dry-run'], root);
  assert.notEqual(r.code, 0);
  assert.ok(!/45\.98|73\.12/.test(r.out), 'quoted the file');
});

test('import.ts refuses without zones, rejects unknown flags, and --dry-run writes nothing', () => {
  const root = fresh();
  withExport(root);
  assert.notEqual(sh('import.ts', ['export'], root).code, 0);
  assert.equal(sh('zone.ts', [], root, '45.0 -73.0\n').code, 0);
  assert.notEqual(sh('import.ts', ['export', '--dryrun'], root).code, 0);
  const dry = sh('import.ts', ['export', '--dry-run'], root);
  assert.equal(dry.code, 0, dry.out);
  assert.equal(existsSync(path.join(root, 'data')), false);
});

test('import.ts writes records under the root, prints no names or coordinates, and re-runs idempotently', () => {
  const root = fresh();
  withExport(root);
  sh('zone.ts', [], root, '45.0 -73.0\n');
  const r = sh('import.ts', ['export'], root);
  assert.equal(r.code, 0, r.out);
  assert.ok(!/Secret Name|45\.0\d|-73\.0\d/.test(r.out), r.out);
  assert.deepEqual(readdirSync(path.join(root, 'data/runs/2026')), ['import-1.json']);
  const again = sh('import.ts', ['export'], root);
  assert.match(again.out, /"imported":0/);
});

test('endpoints-plot.ts warns loudly when no endpoint is near home', () => {
  const root = fresh();
  withExport(root);
  sh('zone.ts', [], root, '10.0 10.0\n'); // home far from every route
  sh('import.ts', ['export'], root);
  const r = sh('endpoints-plot.ts', [], root);
  assert.match(r.out, /WARNING/);
  assert.equal(mode(path.join(root, '.private/endpoints.html')), '600');
});

// M4 hourly sync CLI (scripts/sync.ts), one workflow step per command, run against the fake coros-mcp in throwaway dirs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAR_ZONE, loopRoute, makeFit } from './helpers/fit.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const fake = fileURLToPath(new URL('./fixtures/coros-fake.mjs', import.meta.url));
const TOKEN = JSON.stringify({ access_token: 'OLDACCESS111', refresh_token: 'OLDREFRESH111', expires_at_epoch: 1999999999, client_id: 'c' });

const ID_A = '333333333333333333';
const ID_B = '444444444444444444';
const START_A = new Date('2026-06-01T10:00:00Z');
const START_B = new Date('2026-06-03T10:00:00Z');
const DIST = 5000;

type Run = { labelId: string; start: Date; km?: string; location?: string | null; sportType?: number };

function listText(runs: Run[]): string {
  const blocks = runs.map((r, i) => {
    const ts = r.start.getTime() / 1000;
    const loc = r.location === null ? '' : `   Location: ${r.location ?? 'Secretville Run'}\n`;
    return (
      `${i + 1}. Outdoor Run — ${r.start.toISOString().slice(0, 10)}\n${loc}` +
      '   Start Coordinates: 45.123456, -73.654321\n' +
      `   Time Window: startTimestamp=${ts} | endTimestamp=${ts + 1800}\n` +
      `   Duration: 30:00 | Distance: ${r.km ?? '5.00'} km\n` +
      '   Average Pace: 6:00 /km | Avg HR: 150 bpm | Calories: 500 kcal\n' +
      `   LabelId: ${r.labelId} | SportType: ${r.sportType ?? 100}`
    );
  });
  return `Sport Records — 2026-05-25 to 2026-06-07 (${runs.length} records)\n========================\n\n` + blocks.join('\n\n');
}

const fitOf = (start: Date) => makeFit({ start, points: loopRoute(), totals: { distance_m: DIST } });

// A fresh RUNNER_TEMP, PORTFOLIO_ROOT (privacy 'full' unless told otherwise), list file and FIT dir.
function setup(runs: Run[], opts: { privacy?: string | null; fits?: Record<string, Uint8Array> } = {}) {
  const temp = mkdtempSync(path.join(os.tmpdir(), 'sync-temp-'));
  const root = mkdtempSync(path.join(os.tmpdir(), 'sync-root-'));
  const fixtures = mkdtempSync(path.join(os.tmpdir(), 'sync-fx-'));
  const fitDir = path.join(fixtures, 'fit');
  mkdirSync(fitDir);
  const privacy = opts.privacy === undefined ? '{"routes":"full"}\n' : opts.privacy;
  if (privacy !== null) writeFileSync(path.join(root, 'privacy.json'), privacy);
  writeFileSync(path.join(fixtures, 'list.txt'), listText(runs));
  for (const r of runs) writeFileSync(path.join(fitDir, `${r.labelId}.fit`), opts.fits?.[r.labelId] ?? fitOf(r.start));
  const calls = path.join(fixtures, 'calls.log');
  const ghLog = path.join(fixtures, 'gh.log');
  const binDir = path.join(fixtures, 'bin');
  mkdirSync(binDir);
  writeFileSync(path.join(binDir, 'gh'), `#!/bin/sh\necho "gh $*" >> '${ghLog}'\ncat > /dev/null\n`);
  chmodSync(path.join(binDir, 'gh'), 0o755);
  const env: Record<string, string> = {
    PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ''}`,
    RUNNER_TEMP: temp,
    PORTFOLIO_ROOT: root,
    COROS_MCP_BIN: fake,
    MCP_ISSUER_URL: 'https://mcpus.coros.com',
    TZ_HOME: 'America/Toronto',
    GITHUB_REPOSITORY: 'x/y',
    FAKE_LIST: path.join(fixtures, 'list.txt'),
    FAKE_FIT_DIR: fitDir,
    FAKE_CALLS: calls,
  };
  const run = (cmd: string, extra: Record<string, string> = {}, args: string[] = []) => {
    const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(repo, 'scripts/sync.ts'), cmd, ...args], {
      cwd: os.tmpdir(),
      encoding: 'utf8',
      env: { ...env, ...extra },
    });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const downloads = () => (existsSync(calls) ? readFileSync(calls, 'utf8').split('\n').filter((l) => l.startsWith('download ')) : []);
  const ghCalled = () => existsSync(ghLog);
  const file = (...p: string[]) => path.join(root, ...p);
  const record = (id: string, year = '2026') => JSON.parse(readFileSync(file('data/runs', year, `coros-${id}.json`), 'utf8'));
  // restore + list, asserted to succeed: the state every process test starts from.
  const ready = (extra: Record<string, string> = {}) => {
    const a = run('restore', { COROS_TOKEN_JSON: TOKEN, ...extra });
    assert.equal(a.code, 0, a.out);
    const b = run('list', extra);
    assert.equal(b.code, 0, b.out);
    return a.out + b.out;
  };
  return { temp, root, run, ready, downloads, ghCalled, file, record, tokenPath: path.join(temp, 'token.json') };
}

const countsLine = (out: string): Record<string, unknown> => {
  const line = out.split('\n').find((l) => l.trim().startsWith('{') && l.includes('"dryRun"'));
  assert.ok(line, `no counts line in:\n${out}`);
  return JSON.parse(line) as Record<string, unknown>;
};

// Every file under dir, with contents, for "nothing changed" checks.
function snapshot(dir: string): Record<string, string> {
  if (!existsSync(dir)) return {};
  const out: Record<string, string> = {};
  for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    const p = path.join(dir, f);
    try {
      out[f] = readFileSync(p, 'utf8');
    } catch {
      out[f] = '<dir>';
    }
  }
  return out;
}

const noLeaks = (out: string, extra: string[] = []) => {
  for (const leak of ['45.123456', '73.654321', 'Start Coordinates', 'Secretville', ID_A, ID_B, ...extra]) {
    assert.ok(!out.includes(leak), `output leaked ${leak}:\n${out}`);
  }
};

// ---- carried over from the spike ----

test('restore prints both mask lines before anything else and writes the token under RUNNER_TEMP', () => {
  const s = setup([]);
  const r = s.run('restore', { COROS_TOKEN_JSON: TOKEN });
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.out.trim().split('\n').slice(0, 2), ['::add-mask::OLDACCESS111', '::add-mask::OLDREFRESH111']);
  assert.equal(JSON.parse(readFileSync(s.tokenPath, 'utf8')).refresh_token, 'OLDREFRESH111');
});

test('restore fails fast when MCP_ISSUER_URL is empty', () => {
  const s = setup([]);
  const r = s.run('restore', { COROS_TOKEN_JSON: TOKEN, MCP_ISSUER_URL: '' });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /MCP_ISSUER_URL/);
});

test('a token rotated during list is masked right after the call', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  assert.equal(s.run('restore', { COROS_TOKEN_JSON: TOKEN }).code, 0);
  const r = s.run('list', { FAKE_ROTATE: '1' });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /::add-mask::NEWACCESS999/);
  assert.match(r.out, /::add-mask::NEWREFRESH999/);
});

test('list writes the parsed runs to RUNNER_TEMP/list.json', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  s.ready();
  const list = JSON.parse(readFileSync(path.join(s.temp, 'list.json'), 'utf8'));
  assert.deepEqual(list, [{ labelId: ID_A, sportType: 100, name: 'Secretville Run', start: START_A.toISOString(), distance_m: DIST }]);
});

test('save-token with no token file fails and never calls gh', () => {
  const s = setup([]);
  const r = s.run('save-token');
  assert.notEqual(r.code, 0);
  assert.equal(s.ghCalled(), false);
});

test('save-token after a token rotation saves it through gh', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  s.ready({ FAKE_ROTATE: '1' });
  const r = s.run('save-token');
  assert.equal(r.code, 0, r.out);
  assert.equal(s.ghCalled(), true);
});

// ---- process ----

test('restore, list and process never print coordinates, place names, labelIds or FIT bytes', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  const b64 = Buffer.from(fitOf(START_A)).toString('base64');
  const out = s.ready();
  const p = s.run('process');
  assert.equal(p.code, 0, p.out);
  noLeaks(out + p.out, [b64.slice(0, 16), b64.slice(200, 232)]);
});

test('process writes a new run to data/runs/<local year>/coros-<labelId>.json as compact JSON', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  s.ready();
  const p = s.run('process');
  assert.equal(p.code, 0, p.out);
  const text = readFileSync(s.file('data/runs/2026', `coros-${ID_A}.json`), 'utf8');
  assert.ok(!text.trimEnd().includes('\n'), 'not compact');
  const rec = JSON.parse(text);
  assert.equal(rec.id, `coros-${ID_A}`);
  assert.equal(rec.source, 'coros');
  assert.equal(rec.sport, 'run');
  assert.equal(rec.name, 'Secretville Run');
  assert.equal(Date.parse(rec.start), START_A.getTime());
  assert.ok(Math.abs(rec.distance_m - DIST) < 50, `distance ${rec.distance_m}`);
  assert.ok(Array.isArray(rec.route) && rec.route.length > 0, 'route');
  assert.deepEqual(s.downloads(), [`download ${ID_A}`]);
  const c = countsLine(p.out);
  assert.equal(c.dryRun, false);
  assert.equal(c.new, 1);
  assert.equal(c.written, 1);
  assert.equal(c.failed, 0);
  assert.equal(JSON.parse(readFileSync(path.join(s.temp, 'result.json'), 'utf8')).failed, 0);
  assert.equal(s.run('report').code, 0);
});

test('a second process downloads nothing and leaves the files unchanged', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  s.ready();
  assert.equal(s.run('process').code, 0);
  const before = snapshot(s.root);
  const p = s.run('process');
  assert.equal(p.code, 0, p.out);
  assert.deepEqual(snapshot(s.root), before);
  assert.equal(s.downloads().length, 1);
});

test('the year folder follows TZ_HOME: 03:00 UTC on 1 Jan 2026 is 2025 in Toronto', () => {
  const start = new Date('2026-01-01T03:00:00Z');
  const s = setup([{ labelId: ID_A, start }]);
  s.ready();
  assert.equal(s.run('process').code, 0);
  assert.equal(s.record(ID_A, '2025').id, `coros-${ID_A}`);
});

test('a changed Location renames the existing file and downloads nothing', () => {
  const s = setup([{ labelId: ID_A, start: START_A, location: 'New' }]);
  const old = { id: `coros-${ID_A}`, source: 'coros', sport: 'run', name: 'Old', start: '2026-06-01T06:00:00-04:00', distance_m: DIST, moving_s: 1500, elapsed_s: 1500, elev_gain_m: null, avg_hr: null, max_hr: null, avg_cadence: null, splits: [], best_efforts: {}, route: null, hr_series: [], pace_series: [] };
  mkdirSync(s.file('data/runs/2026'), { recursive: true });
  writeFileSync(s.file('data/runs/2026', `coros-${ID_A}.json`), JSON.stringify(old) + '\n');
  s.ready();
  const p = s.run('process');
  assert.equal(p.code, 0, p.out);
  assert.deepEqual(s.record(ID_A), { ...old, name: 'New' });
  assert.equal(s.downloads().length, 0);
  assert.equal(countsLine(p.out).renamed, 1);
  assert.ok(!p.out.includes('"New"') && !p.out.includes('Old'), 'printed a name');
});

test('a hidden run is neither downloaded nor written', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  mkdirSync(s.file('data'), { recursive: true });
  writeFileSync(s.file('data/overrides.json'), JSON.stringify({ hidden: [`coros-${ID_A}`] }));
  s.ready();
  const p = s.run('process');
  assert.equal(p.code, 0, p.out);
  assert.equal(existsSync(s.file('data/runs/2026', `coros-${ID_A}.json`)), false);
  assert.equal(s.downloads().length, 0);
  assert.equal(countsLine(p.out).hidden, 1);
});

test('a run already imported (+30 s, +0.5 % distance) is not downloaded', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  mkdirSync(s.file('data/runs/2026'), { recursive: true });
  const imported = { id: 'import-9', source: 'import', sport: 'run', name: 'x', start: new Date(START_A.getTime() + 30_000).toISOString(), distance_m: DIST * 1.005, moving_s: 1500, elapsed_s: 1500, elev_gain_m: null, avg_hr: null, max_hr: null, avg_cadence: null, splits: [], best_efforts: {}, route: null, hr_series: [], pace_series: [] };
  writeFileSync(s.file('data/runs/2026/import-9.json'), JSON.stringify(imported) + '\n');
  s.ready();
  const p = s.run('process');
  assert.equal(p.code, 0, p.out);
  assert.equal(existsSync(s.file('data/runs/2026', `coros-${ID_A}.json`)), false);
  assert.equal(s.downloads().length, 0);
  assert.equal(countsLine(p.out).duplicate, 1);
});

test('one corrupt FIT of two: the good run is written, the bad id recorded, exit 0; report then fails', () => {
  const bad = fitOf(START_B).slice(0, 60);
  const s = setup([{ labelId: ID_A, start: START_A }, { labelId: ID_B, start: START_B }], { fits: { [ID_B]: bad } });
  s.ready();
  const p = s.run('process');
  assert.equal(p.code, 0, p.out);
  noLeaks(p.out);
  assert.equal(s.record(ID_A).id, `coros-${ID_A}`);
  assert.equal(existsSync(s.file('data/runs/2026', `coros-${ID_B}.json`)), false);
  const failures = JSON.parse(readFileSync(s.file('data/sync-failures.json'), 'utf8'));
  assert.deepEqual(Object.keys(failures), [`coros-${ID_B}`]);
  assert.ok(!Number.isNaN(Date.parse(failures[`coros-${ID_B}`])), 'failure time is not an ISO date');
  assert.equal(countsLine(p.out).failed, 1);
  assert.equal(JSON.parse(readFileSync(path.join(s.temp, 'result.json'), 'utf8')).failed, 1);
  assert.notEqual(s.run('report').code, 0);
});

test('a successful retry removes the id from sync-failures.json', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  mkdirSync(s.file('data'), { recursive: true });
  writeFileSync(s.file('data/sync-failures.json'), JSON.stringify({ [`coros-${ID_A}`]: new Date(Date.now() - 25 * 3600_000).toISOString() }));
  s.ready();
  assert.equal(s.run('process').code, 0);
  assert.equal(s.record(ID_A).id, `coros-${ID_A}`);
  const f = s.file('data/sync-failures.json');
  if (existsSync(f)) assert.equal(`coros-${ID_A}` in JSON.parse(readFileSync(f, 'utf8')), false);
});

test('a rejected refresh on the second run: first written, exit 0; save-token and report fail, gh untouched', () => {
  const s = setup([{ labelId: ID_A, start: START_A }, { labelId: ID_B, start: START_B }]);
  s.ready();
  const p = s.run('process', { FAKE_REFRESH_FAIL: ID_B });
  assert.equal(p.code, 0, p.out);
  noLeaks(p.out);
  assert.equal(s.record(ID_A).id, `coros-${ID_A}`);
  assert.equal(existsSync(s.tokenPath), false);
  assert.ok(`coros-${ID_B}` in JSON.parse(readFileSync(s.file('data/sync-failures.json'), 'utf8')));
  assert.notEqual(s.run('save-token').code, 0);
  assert.equal(s.ghCalled(), false);
  assert.notEqual(s.run('report').code, 0);
});

test('a quota error stops processing without writing runs or failures; report passes', () => {
  const s = setup([{ labelId: ID_A, start: START_A }, { labelId: ID_B, start: START_B }]);
  s.ready();
  const p = s.run('process', { FAKE_QUOTA: ID_A });
  assert.equal(p.code, 0, p.out);
  assert.deepEqual(s.downloads(), [`download ${ID_A}`]);
  assert.equal(existsSync(s.file('data/runs')), false);
  assert.equal(existsSync(s.file('data/sync-failures.json')), false);
  assert.ok(countsLine(p.out).quota, 'counts line does not flag the quota stop');
  assert.equal(s.run('report').code, 0);
});

test('process --dry-run plans and prints counts, downloads nothing and writes nothing under the root', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  s.ready();
  const before = snapshot(s.root);
  const p = s.run('process', {}, ['--dry-run']);
  assert.equal(p.code, 0, p.out);
  const c = countsLine(p.out);
  assert.equal(c.dryRun, true);
  assert.equal(c.new, 1);
  assert.equal(s.downloads().length, 0);
  assert.deepEqual(snapshot(s.root), before);
});

test('process rejects an unknown flag without downloading', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  s.ready();
  assert.notEqual(s.run('process', {}, ['--dryrun']).code, 0);
  assert.equal(s.downloads().length, 0);
  assert.equal(existsSync(s.file('data')), false);
});

test('hidden routes without PRIVATE_ZONES (or with invalid zones) fail before any download', () => {
  for (const privacy of ['{"routes":"hidden"}\n', null]) {
    for (const zones of [undefined, 'not json']) {
      const s = setup([{ labelId: ID_A, start: START_A }], { privacy });
      s.ready();
      const p = s.run('process', zones === undefined ? {} : { PRIVATE_ZONES: zones });
      assert.notEqual(p.code, 0, `privacy ${privacy} zones ${zones}`);
      assert.equal(s.downloads().length, 0);
      assert.equal(existsSync(s.file('data/runs')), false);
    }
  }
});

test('hidden routes with PRIVATE_ZONES set write the run and never print the zones', () => {
  const s = setup([{ labelId: ID_A, start: START_A }], { privacy: '{"routes":"hidden"}\n' });
  s.ready();
  const p = s.run('process', { PRIVATE_ZONES: JSON.stringify([FAR_ZONE]) });
  assert.equal(p.code, 0, p.out);
  assert.equal(s.record(ID_A).id, `coros-${ID_A}`);
  assert.ok(!p.out.includes(String(FAR_ZONE.lat).slice(0, 7)), 'printed a zone');
});

// ---- report ----

test('report fails when result.json is missing', () => {
  const s = setup([]);
  assert.equal(s.run('restore', { COROS_TOKEN_JSON: TOKEN }).code, 0);
  assert.notEqual(s.run('report').code, 0);
});

test('report fails when the token file is invalid even if nothing failed', () => {
  const s = setup([]);
  writeFileSync(path.join(s.temp, 'result.json'), JSON.stringify({ failed: 0 }));
  writeFileSync(s.tokenPath, '{"access_token":""}');
  assert.notEqual(s.run('report').code, 0);
});

// ---- git: heartbeat and commit ----

const GIT_ENV = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', HOME: os.tmpdir() };
const ID = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'init.defaultBranch=main'];
function git(cwd: string, args: string[], env: Record<string, string> = {}) {
  const r = spawnSync('git', [...ID, ...args], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...GIT_ENV, ...env } });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function repoWithCommitAged(days: number) {
  const s = setup([]);
  git(s.root, ['init', '-q']);
  writeFileSync(s.file('README.md'), 'x\n');
  git(s.root, ['add', '.']);
  const date = new Date(Date.now() - days * 864e5).toISOString();
  git(s.root, ['commit', '-q', '-m', 'old'], { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
  return s;
}

test('heartbeat writes data/heartbeat when the last commit is 51 days old', () => {
  const s = repoWithCommitAged(51);
  const r = s.run('heartbeat', GIT_ENV);
  assert.equal(r.code, 0, r.out);
  assert.equal(existsSync(s.file('data/heartbeat')), true);
});

test('heartbeat writes nothing when the last commit is 1 day old', () => {
  const s = repoWithCommitAged(1);
  const r = s.run('heartbeat', GIT_ENV);
  assert.equal(r.code, 0, r.out);
  assert.equal(existsSync(s.file('data/heartbeat')), false);
});

test('commit rebases onto a concurrent push and pushes the data; with no changes it commits nothing', () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'sync-git-'));
  const bare = path.join(base, 'bare.git');
  const a = path.join(base, 'a');
  const b = path.join(base, 'b');
  git(base, ['init', '-q', '--bare', bare]);
  git(base, ['clone', '-q', bare, b]);
  git(b, ['symbolic-ref', 'HEAD', 'refs/heads/main']);
  writeFileSync(path.join(b, 'README.md'), 'x\n');
  git(b, ['add', '.']);
  git(b, ['commit', '-q', '-m', 'initial']);
  git(b, ['push', '-q', 'origin', 'main']);
  git(base, ['clone', '-q', bare, a]);
  writeFileSync(path.join(b, 'other.txt'), 'concurrent\n');
  git(b, ['add', '.']);
  git(b, ['commit', '-q', '-m', 'concurrent']);
  git(b, ['push', '-q', 'origin', 'main']);

  const s = setup([]);
  const env = { ...GIT_ENV, PORTFOLIO_ROOT: a, PUSH_URL: bare };
  mkdirSync(path.join(a, 'data/runs/2026'), { recursive: true });
  writeFileSync(path.join(a, 'data/runs/2026/coros-1.json'), '{"id":"coros-1"}\n');
  const r = s.run('commit', env);
  assert.equal(r.code, 0, r.out);
  const log = git(base, ['--git-dir', bare, 'log', '--format=%s', 'main']).split('\n');
  assert.equal(log.length, 3, log.join('|'));
  assert.ok(log.includes('initial') && log.includes('concurrent'), log.join('|'));
  assert.equal(git(base, ['--git-dir', bare, 'show', 'main:data/runs/2026/coros-1.json']), '{"id":"coros-1"}');
  assert.equal(git(base, ['--git-dir', bare, 'show', 'main:other.txt']), 'concurrent');

  const head = git(a, ['rev-parse', 'HEAD']);
  const again = s.run('commit', env);
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /no changes/i);
  assert.equal(git(a, ['rev-parse', 'HEAD']), head);
  assert.equal(git(base, ['--git-dir', bare, 'log', '--format=%s', 'main']).split('\n').length, 3);
});

// ---- Review fixes (M4) ----

test('list fails, without printing labelIds, when a listed block cannot be read (format change)', () => {
  const s = setup([{ labelId: ID_A, start: START_A }, { labelId: ID_B, start: START_B, km: '3.10 mi' }]);
  // "Distance: 3.10 mi km" is not understood: the second block is unreadable.
  assert.equal(s.run('restore', { COROS_TOKEN_JSON: TOKEN }).code, 0);
  const r = s.run('list');
  assert.notEqual(r.code, 0);
  assert.match(r.out, /1 of 2/);
  for (const leak of [ID_A, ID_B, 'Secretville', '45.123456']) assert.ok(!r.out.includes(leak), `leaked ${leak}`);
});

test('a rejected refresh stops processing: later runs are neither downloaded nor marked as failed', () => {
  const s = setup([{ labelId: ID_A, start: START_A }, { labelId: ID_B, start: START_B }]);
  s.ready();
  const r = s.run('process', { FAKE_REFRESH_FAIL: ID_A });
  assert.equal(r.code, 0, r.out);
  assert.equal(s.downloads().length, 1);
  const failures = JSON.parse(readFileSync(s.file('data/sync-failures.json'), 'utf8'));
  assert.deepEqual(Object.keys(failures), [`coros-${ID_A}`]);
});

test('a quota stop prints a GitHub warning', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  s.ready();
  const r = s.run('process', { FAKE_QUOTA: ID_A });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /::warning::/);
});

test('a failure entry for a run no longer listed is pruned', () => {
  const s = setup([{ labelId: ID_A, start: START_A }]);
  mkdirSync(s.file('data'), { recursive: true });
  writeFileSync(s.file('data/sync-failures.json'), JSON.stringify({ 'coros-999': new Date().toISOString() }));
  s.ready();
  assert.equal(s.run('process').code, 0);
  assert.deepEqual(JSON.parse(readFileSync(s.file('data/sync-failures.json'), 'utf8')), {});
});

test('with routes hidden, synced runs get no name', () => {
  const s = setup([{ labelId: ID_A, start: START_A }], { privacy: '{"routes":"hidden"}\n' });
  s.ready();
  const r = s.run('process', { PRIVATE_ZONES: JSON.stringify([FAR_ZONE]) });
  assert.equal(r.code, 0, r.out);
  assert.equal(s.record(ID_A).name, null);
});

function twoClones(opts: { depth?: boolean } = {}) {
  const base = mkdtempSync(path.join(os.tmpdir(), 'sync-git2-'));
  const bare = path.join(base, 'bare.git');
  const a = path.join(base, 'a');
  const b = path.join(base, 'b');
  git(base, ['init', '-q', '--bare', bare]);
  git(base, ['--git-dir', bare, 'symbolic-ref', 'HEAD', 'refs/heads/main']);
  git(base, ['clone', '-q', bare, b]);
  git(b, ['symbolic-ref', 'HEAD', 'refs/heads/main']);
  writeFileSync(path.join(b, 'README.md'), 'x\n');
  git(b, ['add', '.']);
  git(b, ['commit', '-q', '-m', 'initial']);
  mkdirSync(path.join(b, 'data/runs/2026'), { recursive: true });
  writeFileSync(path.join(b, 'data/runs/2026/import-7.json'), '{"id":"import-7"}\n');
  git(b, ['add', '.']);
  git(b, ['commit', '-q', '-m', 'run 7']);
  git(b, ['push', '-q', 'origin', 'main']);
  git(base, ['clone', '-q', ...(opts.depth ? ['--depth', '1'] : []), `file://${bare}`, a]);
  mkdirSync(path.join(a, 'data/runs/2026'), { recursive: true });
  writeFileSync(path.join(a, 'data/runs/2026/coros-1.json'), '{"id":"coros-1"}\n');
  return { base, bare, a, b };
}

test('commit from a shallow clone rebases over a concurrent push', () => {
  const g = twoClones({ depth: true });
  writeFileSync(path.join(g.b, 'other.txt'), 'concurrent\n');
  git(g.b, ['add', '.']);
  git(g.b, ['commit', '-q', '-m', 'concurrent']);
  git(g.b, ['push', '-q', 'origin', 'main']);
  const r = setup([]).run('commit', { ...GIT_ENV, PORTFOLIO_ROOT: g.a, PUSH_URL: `file://${g.bare}` });
  assert.equal(r.code, 0, r.out);
  assert.equal(git(g.base, ['--git-dir', g.bare, 'show', 'main:other.txt']), 'concurrent');
  assert.equal(git(g.base, ['--git-dir', g.bare, 'show', 'main:data/runs/2026/coros-1.json']), '{"id":"coros-1"}');
});

test('commit refuses to push over a rewritten upstream and never resurrects a removed file', () => {
  const g = twoClones({ depth: true });
  git(g.b, ['reset', '-q', '--hard', 'HEAD~1']); // history rewrite: run 7 removed
  writeFileSync(path.join(g.b, 'rewritten.txt'), 'y\n');
  git(g.b, ['add', '.']);
  git(g.b, ['commit', '-q', '-m', 'rewritten']);
  git(g.b, ['push', '-q', '--force', 'origin', 'main']);
  const r = setup([]).run('commit', { ...GIT_ENV, PORTFOLIO_ROOT: g.a, PUSH_URL: `file://${g.bare}` });
  assert.notEqual(r.code, 0, r.out);
  const files = git(g.base, ['--git-dir', g.bare, 'ls-tree', '-r', '--name-only', 'main']);
  assert.ok(!files.includes('import-7.json'), files);
  assert.ok(!files.includes('coros-1.json'), files);
});

test('commit with GITHUB_TOKEN keeps the token out of output, argv-derived reflogs and .git/config', () => {
  const g = twoClones();
  const cfg = path.join(g.base, 'gitconfig');
  writeFileSync(cfg, `[url "file://${g.bare}"]\n\tinsteadOf = https://github.com/x/y.git\n`);
  const env = { ...GIT_ENV, GIT_CONFIG_GLOBAL: cfg, PORTFOLIO_ROOT: g.a, GITHUB_TOKEN: 'SECRETTOKEN123', GITHUB_REPOSITORY: 'x/y' };
  const r = setup([]).run('commit', env);
  assert.equal(r.code, 0, r.out);
  assert.equal(git(g.base, ['--git-dir', g.bare, 'show', 'main:data/runs/2026/coros-1.json']), '{"id":"coros-1"}');
  const b64 = Buffer.from('x-access-token:SECRETTOKEN123').toString('base64');
  assert.ok(r.out.includes(`::add-mask::${b64}`), 'the auth header value is masked');
  assert.ok(!r.out.replace(`::add-mask::${b64}`, '').includes(b64));
  assert.ok(!r.out.includes('SECRETTOKEN123'));
  const gitDir = path.join(g.a, '.git');
  for (const f of readdirSync(gitDir, { recursive: true, encoding: 'utf8' })) {
    const p = path.join(gitDir, f);
    let text = '';
    try {
      text = readFileSync(p, 'latin1');
    } catch {
      continue;
    }
    assert.ok(!text.includes('SECRETTOKEN123') && !text.includes(b64), `token found in .git/${f}`);
  }
});

test('a failed push with GITHUB_TOKEN prints neither the token nor the auth header', () => {
  const g = twoClones();
  const cfg = path.join(g.base, 'gitconfig');
  writeFileSync(cfg, `[url "file://${g.base}/missing.git"]\n\tinsteadOf = https://github.com/x/y.git\n`);
  const r = setup([]).run('commit', { ...GIT_ENV, GIT_CONFIG_GLOBAL: cfg, PORTFOLIO_ROOT: g.a, GITHUB_TOKEN: 'SECRETTOKEN123', GITHUB_REPOSITORY: 'x/y' });
  assert.notEqual(r.code, 0);
  const b64 = Buffer.from('x-access-token:SECRETTOKEN123').toString('base64');
  assert.ok(!r.out.includes('SECRETTOKEN123'));
  assert.ok(!r.out.replace(`::add-mask::${b64}`, '').includes(b64));
});

// ---- M6: commit reports whether it pushed through GITHUB_OUTPUT ----

// GitHub creates the file per step and expects each step to append to it; a line already there must survive.
function outputFile(base: string, name: string) {
  const f = path.join(base, name);
  writeFileSync(f, 'earlier=1\n');
  return f;
}
const outputLines = (f: string) => readFileSync(f, 'utf8').split('\n').filter(Boolean);

test('commit that pushes data appends changed=true to GITHUB_OUTPUT', () => {
  const g = twoClones();
  const out = outputFile(g.base, 'out-1');
  const r = setup([]).run('commit', { ...GIT_ENV, PORTFOLIO_ROOT: g.a, PUSH_URL: `file://${g.bare}`, GITHUB_OUTPUT: out });
  assert.equal(r.code, 0, r.out);
  assert.equal(git(g.base, ['--git-dir', g.bare, 'show', 'main:data/runs/2026/coros-1.json']), '{"id":"coros-1"}');
  const lines = outputLines(out);
  assert.ok(lines.includes('changed=true'), lines.join('|'));
  assert.ok(lines.includes('earlier=1'), `overwrote the file: ${lines.join('|')}`);
  assert.ok(!lines.includes('changed=false'), lines.join('|'));
});

test('commit with nothing to commit appends changed=false to GITHUB_OUTPUT', () => {
  const g = twoClones();
  const s = setup([]);
  const env = { ...GIT_ENV, PORTFOLIO_ROOT: g.a, PUSH_URL: `file://${g.bare}` };
  const first = s.run('commit', { ...env, GITHUB_OUTPUT: outputFile(g.base, 'out-1') });
  assert.equal(first.code, 0, first.out);
  const out = outputFile(g.base, 'out-2');
  const r = s.run('commit', { ...env, GITHUB_OUTPUT: out });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /no changes/i);
  const lines = outputLines(out);
  assert.ok(lines.includes('changed=false'), lines.join('|'));
  assert.ok(lines.includes('earlier=1'), `overwrote the file: ${lines.join('|')}`);
  assert.ok(!lines.includes('changed=true'), lines.join('|'));
});

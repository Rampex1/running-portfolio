import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const fake = fileURLToPath(new URL('./fixtures/coros-fake.mjs', import.meta.url));
const TOKEN = JSON.stringify({ access_token: 'OLDACCESS111', refresh_token: 'OLDREFRESH111', expires_at_epoch: 1999999999, client_id: 'c' });

function run(cmd: string, env: Record<string, string>, extra: string[] = []) {
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', 'scripts/spike.ts', cmd, ...extra], {
    cwd: root,
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', MCP_ISSUER_URL: 'https://mcpus.coros.com', COROS_MCP_BIN: fake, ...env },
  });
  return { code: r.status, out: r.stdout + r.stderr };
}

function setup() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'spike-script-'));
  return { RUNNER_TEMP: dir, tokenPath: path.join(dir, 'token.json') };
}

test('restore prints both mask lines before anything else and writes the token under RUNNER_TEMP', () => {
  const s = setup();
  const r = run('restore', { RUNNER_TEMP: s.RUNNER_TEMP, COROS_TOKEN_JSON: TOKEN });
  assert.equal(r.code, 0);
  const lines = r.out.trim().split('\n');
  assert.deepEqual(lines.slice(0, 2), ['::add-mask::OLDACCESS111', '::add-mask::OLDREFRESH111']);
  assert.equal(JSON.parse(readFileSync(s.tokenPath, 'utf8')).refresh_token, 'OLDREFRESH111');
});

test('restore fails fast when MCP_ISSUER_URL is empty', () => {
  const s = setup();
  const r = run('restore', { RUNNER_TEMP: s.RUNNER_TEMP, COROS_TOKEN_JSON: TOKEN, MCP_ISSUER_URL: '' });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /MCP_ISSUER_URL/);
});

test('list and fit never print coordinates, place names, labelIds or FIT bytes', () => {
  const s = setup();
  assert.equal(run('restore', { RUNNER_TEMP: s.RUNNER_TEMP, COROS_TOKEN_JSON: TOKEN }).code, 0);
  const list = run('list', { RUNNER_TEMP: s.RUNNER_TEMP });
  const fit = run('fit', { RUNNER_TEMP: s.RUNNER_TEMP });
  assert.equal(list.code, 0, list.out);
  assert.equal(fit.code, 0, fit.out);
  const all = list.out + fit.out;
  for (const leak of ['45.123456', '73.654321', 'Start Coordinates', 'Secretville', '222222222222222222', 'DhAAAAQAAAAuRklU']) {
    assert.ok(!all.includes(leak), `output leaked ${leak}`);
  }
  assert.match(list.out, /activities: 1/);
  assert.match(fit.out, /"valid":true/);
});

test('a token rotated during a CLI call is masked right after that call', () => {
  const s = setup();
  assert.equal(run('restore', { RUNNER_TEMP: s.RUNNER_TEMP, COROS_TOKEN_JSON: TOKEN }).code, 0);
  const r = run('list', { RUNNER_TEMP: s.RUNNER_TEMP, FAKE_ROTATE: '1' });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /::add-mask::NEWACCESS999/);
  assert.match(r.out, /::add-mask::NEWREFRESH999/);
});

test('save-token reports a missing token file and fails', () => {
  const s = setup();
  const r = run('save-token', { RUNNER_TEMP: s.RUNNER_TEMP, GITHUB_REPOSITORY: 'x/y' });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /tokenFile=missing/);
});

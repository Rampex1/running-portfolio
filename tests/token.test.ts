import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseToken, forceExpiry, maskLines, saveIfChanged } from '../lib/token.ts';
import type { TokenSet, SaveDeps } from '../lib/token.ts';

const ACCESS = 'ACCESS_abc123';
const REFRESH = 'REFRESH_xyz789';

const fullToken: TokenSet = {
  access_token: ACCESS,
  refresh_token: REFRESH,
  expires_at_epoch: 1999999999,
  token_type: 'Bearer',
  scope: 'read write',
  client_id: 'client-1',
};

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'token-test-'));
}

type Harness = {
  deps: SaveDeps;
  events: string[];
  secretCalls: string[];
  writes: string[];
  sleeps: number[];
  tokenPath: string;
  statePath: string;
};

function harness(opts: { tokenText?: string; state?: string; failTimes?: number; attempts?: number } = {}): Harness {
  const dir = tmpDir();
  const tokenPath = path.join(dir, 'token.json');
  const statePath = path.join(dir, 'state.txt');
  if (opts.tokenText !== undefined) fs.writeFileSync(tokenPath, opts.tokenText);
  if (opts.state !== undefined) fs.writeFileSync(statePath, opts.state);
  const events: string[] = [];
  const secretCalls: string[] = [];
  const writes: string[] = [];
  const sleeps: number[] = [];
  let failuresLeft = opts.failTimes ?? 0;
  const deps: SaveDeps = {
    tokenPath,
    statePath,
    setSecret: async (value: string) => {
      events.push('setSecret');
      secretCalls.push(value);
      if (failuresLeft > 0) {
        failuresLeft--;
        throw new Error('gh secret set failed');
      }
    },
    write: (line: string) => {
      events.push(`write:${line}`);
      writes.push(line);
    },
    sleep: async (ms: number) => {
      sleeps.push(ms);
    },
  };
  if (opts.attempts !== undefined) deps.attempts = opts.attempts;
  return { deps, events, secretCalls, writes, sleeps, tokenPath, statePath };
}

function readState(p: string): string | null {
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
}

function assertNoLeaks(writes: string[], values: string[]): void {
  for (const line of writes) {
    if (line.startsWith('::add-mask::')) continue;
    for (const v of values) assert.ok(!line.includes(v), `status line leaked a token value: ${line}`);
  }
}

// parseToken

test('parseToken returns the token object for valid JSON', () => {
  assert.deepEqual(parseToken(JSON.stringify(fullToken)), fullToken);
});

test('parseToken returns null when refresh_token is missing', () => {
  assert.equal(parseToken(JSON.stringify({ access_token: ACCESS, expires_at_epoch: 1 })), null);
});

test('parseToken returns null when refresh_token is empty', () => {
  assert.equal(parseToken(JSON.stringify({ access_token: ACCESS, refresh_token: '', expires_at_epoch: 1 })), null);
});

test('parseToken returns null when access_token is missing', () => {
  assert.equal(parseToken(JSON.stringify({ refresh_token: REFRESH, expires_at_epoch: 1 })), null);
});

test('parseToken returns null when access_token is empty', () => {
  assert.equal(parseToken(JSON.stringify({ access_token: '', refresh_token: REFRESH, expires_at_epoch: 1 })), null);
});

test('parseToken returns null for invalid JSON', () => {
  assert.equal(parseToken('{not json'), null);
});

test('parseToken returns null for JSON null literal', () => {
  assert.equal(parseToken('null'), null);
});

test('parseToken returns null for null input', () => {
  assert.equal(parseToken(null), null);
});

test('parseToken returns null for empty string', () => {
  assert.equal(parseToken(''), null);
});

// forceExpiry

test('forceExpiry sets expires_at_epoch to 0 and keeps all other fields', () => {
  const out = forceExpiry(JSON.stringify(fullToken));
  const parsed = JSON.parse(out) as Record<string, unknown>;
  assert.equal(parsed.expires_at_epoch, 0);
  assert.deepEqual(parsed, { ...fullToken, expires_at_epoch: 0 });
});

test('forceExpiry output parses back via parseToken', () => {
  const t = parseToken(forceExpiry(JSON.stringify(fullToken)));
  assert.ok(t);
  assert.equal(t.expires_at_epoch, 0);
});

// maskLines

test('maskLines returns exactly the access and refresh mask lines', () => {
  assert.deepEqual(maskLines(fullToken), [`::add-mask::${ACCESS}`, `::add-mask::${REFRESH}`]);
});

// saveIfChanged

test('saveIfChanged does nothing when refresh_token matches state', async () => {
  const h = harness({ tokenText: JSON.stringify(fullToken), state: REFRESH });
  const res = await saveIfChanged(h.deps);
  assert.deepEqual(res, { refreshed: false, saved: false });
  assert.equal(h.secretCalls.length, 0);
  assert.equal(readState(h.statePath), REFRESH);
  assertNoLeaks(h.writes, [ACCESS, REFRESH]);
});

test('saveIfChanged saves the exact token file text once when refresh_token changed', async () => {
  const text = JSON.stringify(fullToken, null, 2) + '\n';
  const h = harness({ tokenText: text, state: 'OLD_REFRESH' });
  const res = await saveIfChanged(h.deps);
  assert.deepEqual(res, { refreshed: true, saved: true });
  assert.deepEqual(h.secretCalls, [text]);
  assert.equal(readState(h.statePath), REFRESH);
});

test('saveIfChanged treats a missing state file as empty and saves', async () => {
  const h = harness({ tokenText: JSON.stringify(fullToken) });
  const res = await saveIfChanged(h.deps);
  assert.deepEqual(res, { refreshed: true, saved: true });
  assert.equal(h.secretCalls.length, 1);
  assert.equal(readState(h.statePath), REFRESH);
});

test('saveIfChanged writes both mask lines before calling setSecret', async () => {
  const h = harness({ tokenText: JSON.stringify(fullToken), state: 'OLD_REFRESH' });
  await saveIfChanged(h.deps);
  const iAccess = h.events.indexOf(`write:::add-mask::${ACCESS}`);
  const iRefresh = h.events.indexOf(`write:::add-mask::${REFRESH}`);
  const iSecret = h.events.indexOf('setSecret');
  assert.ok(iAccess >= 0, 'access mask line written');
  assert.ok(iRefresh >= 0, 'refresh mask line written');
  assert.ok(iSecret >= 0, 'setSecret called');
  assert.ok(iAccess < iSecret && iRefresh < iSecret, `order was ${JSON.stringify(h.events)}`);
});

test('saveIfChanged status lines never contain token values', async () => {
  const h = harness({ tokenText: JSON.stringify(fullToken), state: 'OLD_REFRESH' });
  await saveIfChanged(h.deps);
  assertNoLeaks(h.writes, [ACCESS, REFRESH]);
});

test('saveIfChanged is a no-op when called again after a save', async () => {
  const h = harness({ tokenText: JSON.stringify(fullToken), state: 'OLD_REFRESH' });
  await saveIfChanged(h.deps);
  const second = await saveIfChanged(h.deps);
  assert.deepEqual(second, { refreshed: false, saved: false });
  assert.equal(h.secretCalls.length, 1);
});

test('saveIfChanged never calls setSecret when token file is missing', async () => {
  const h = harness({ state: 'OLD_REFRESH' });
  const res = await saveIfChanged(h.deps);
  assert.deepEqual(res, { refreshed: false, saved: false });
  assert.equal(h.secretCalls.length, 0);
  assert.equal(readState(h.statePath), 'OLD_REFRESH');
});

test('saveIfChanged never calls setSecret when token file is empty', async () => {
  const h = harness({ tokenText: '', state: 'OLD_REFRESH' });
  const res = await saveIfChanged(h.deps);
  assert.deepEqual(res, { refreshed: false, saved: false });
  assert.equal(h.secretCalls.length, 0);
  assert.equal(readState(h.statePath), 'OLD_REFRESH');
});

test('saveIfChanged never calls setSecret when token has no refresh_token', async () => {
  const h = harness({ tokenText: JSON.stringify({ access_token: ACCESS, expires_at_epoch: 1 }), state: 'OLD_REFRESH' });
  const res = await saveIfChanged(h.deps);
  assert.deepEqual(res, { refreshed: false, saved: false });
  assert.equal(h.secretCalls.length, 0);
  assert.equal(readState(h.statePath), 'OLD_REFRESH');
});

test('saveIfChanged leaves a missing state file missing when token file is missing', async () => {
  const h = harness();
  await saveIfChanged(h.deps);
  assert.equal(h.secretCalls.length, 0);
  assert.equal(readState(h.statePath), null);
});

test('saveIfChanged retries after two failures and succeeds on the third attempt', async () => {
  const h = harness({ tokenText: JSON.stringify(fullToken), state: 'OLD_REFRESH', failTimes: 2 });
  const res = await saveIfChanged(h.deps);
  assert.deepEqual(res, { refreshed: true, saved: true });
  assert.equal(h.secretCalls.length, 3);
  assert.equal(h.sleeps.length, 2);
  assert.equal(readState(h.statePath), REFRESH);
  assertNoLeaks(h.writes, [ACCESS, REFRESH]);
});

test('saveIfChanged rejects after three failures and leaves state unchanged', async () => {
  const h = harness({ tokenText: JSON.stringify(fullToken), state: 'OLD_REFRESH', failTimes: 3 });
  await assert.rejects(saveIfChanged(h.deps));
  assert.equal(h.secretCalls.length, 3);
  assert.equal(readState(h.statePath), 'OLD_REFRESH');
  assertNoLeaks(h.writes, [ACCESS, REFRESH]);
});

test('saveIfChanged honours a custom attempts count', async () => {
  const h = harness({ tokenText: JSON.stringify(fullToken), state: 'OLD_REFRESH', failTimes: 10, attempts: 5 });
  await assert.rejects(saveIfChanged(h.deps));
  assert.equal(h.secretCalls.length, 5);
  assert.equal(h.sleeps.length, 4);
});

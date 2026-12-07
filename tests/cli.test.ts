import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCli, callTool } from '../lib/cli.ts';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const fx = (name: string): string => path.join(fixtures, name);

before(() => {
  for (const f of ['echo-args.mjs', 'fail.mjs', 'sleep.mjs', 'marker.mjs', 'big.mjs']) fs.chmodSync(fx(f), 0o755);
});

test('runCli resolves to the parsed JSON stdout', async () => {
  const out = await runCli(['hello', 'world'], { bin: fx('echo-args.mjs') });
  assert.deepEqual(out, { ok: 1, args: ['hello', 'world'] });
});

test('callTool passes exactly call-tool, --tool, name, --arguments-json, JSON args', async () => {
  const out = await callTool('x', { a: 1 }, { bin: fx('echo-args.mjs') });
  assert.deepEqual(out, { ok: 1, args: ['call-tool', '--tool', 'x', '--arguments-json', '{"a":1}'] });
});

test('runCli rejects on non-zero exit with stderr redacted', async () => {
  await assert.rejects(runCli([], { bin: fx('fail.mjs'), redact: ['SECRETVALUE'] }), (err: unknown) => {
    assert.ok(err instanceof Error);
    assert.ok(err.message.includes('token refresh failed'), err.message);
    assert.ok(err.message.includes('***'), err.message);
    assert.ok(!err.message.includes('SECRETVALUE'), err.message);
    return true;
  });
});

test('runCli rejects with a timeout error well before the child finishes', async () => {
  const start = Date.now();
  await assert.rejects(runCli([], { bin: fx('sleep.mjs'), timeoutMs: 300 }), (err: unknown) => {
    assert.ok(err instanceof Error);
    assert.match(err.message, /time(d)?[\s-]?out/i);
    return true;
  });
  assert.ok(Date.now() - start < 3000, `took ${Date.now() - start}ms`);
});

test('runCli never lets child stdout reach the parent stdout', async () => {
  const seen: string[] = [];
  const original = process.stdout.write;
  process.stdout.write = function (this: NodeJS.WriteStream, chunk: unknown, ...rest: unknown[]): boolean {
    seen.push(String(chunk));
    return (original as (...a: unknown[]) => boolean).call(this, chunk, ...rest);
  } as typeof process.stdout.write;
  let out: unknown;
  try {
    out = await runCli([], { bin: fx('marker.mjs') });
  } finally {
    process.stdout.write = original;
  }
  assert.deepEqual(out, { marker: 'STDOUT_MARKER_7f3a' });
  assert.ok(!seen.some((s) => s.includes('STDOUT_MARKER_7f3a')), 'marker leaked to process.stdout');
});

test('runCli rejects when stdout exceeds maxBuffer', async () => {
  await assert.rejects(runCli([], { bin: fx('big.mjs'), maxBuffer: 1024 }), (err: unknown) => {
    assert.ok(err instanceof Error);
    assert.match(err.message, /maxBuffer|too large/i);
    return true;
  });
});

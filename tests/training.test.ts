// lib/training.ts: the pace helpers Home and the run pages share. The Training page's monthly, pace-at-heart-rate and
// pace-band functions (and their tests) left with its charts on 2026-12-08, when the page became the plan calendar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RUNNING, isRunning } from '../lib/training.ts';

test('RUNNING is 120 to 900 s/km', () => {
  assert.deepEqual(RUNNING, { fastest: 120, slowest: 900 });
});

test('isRunning counts 120 and 900 s/km and leaves out 119 and 901', () => {
  assert.deepEqual([119, 120, 900, 901].map(isRunning), [false, true, true, false]);
});

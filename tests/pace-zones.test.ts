// One pace-zone rule for /training, Home and the run-page pace chart (lib/training.ts zoneOf): race up to HM pace
// + 5 s/km, steady (tempo) up to + 35 s, easy beyond. The chart's zone strokes are checked in the built SVG by review.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zoneOf } from '../lib/training.ts';

test('zoneOf: 231 s is race, 232 s and 261 s are tempo, 262 s is easy (HM pace 226 s)', () => {
  assert.equal(zoneOf(231, 226), 'race');
  assert.equal(zoneOf(232, 226), 'tempo');
  assert.equal(zoneOf(261, 226), 'tempo');
  assert.equal(zoneOf(262, 226), 'easy');
});

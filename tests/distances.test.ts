import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISTANCES } from '../lib/distances.ts';

test('DISTANCES has the seven §5.2 keys with their metres', () => {
  assert.deepEqual(Object.fromEntries(DISTANCES.map((d) => [d.key, d.m])), {
    '1500m': 1500,
    '1k': 1000,
    '1mi': 1609.34,
    '5k': 5000,
    '10k': 10000,
    HM: 21097.5,
    M: 42195,
  });
  assert.equal(DISTANCES.length, 7);
});

test('1500m is the only distance without a GPS best effort', () => {
  const noEffort = DISTANCES.filter((d) => !d.bestEffort).map((d) => d.key);
  assert.deepEqual(noEffort, ['1500m']);
});

test('race-detection targets are 1mi, 5k, 10k, HM and M', () => {
  const targets = DISTANCES.filter((d) => d.raceTarget).map((d) => d.key).sort();
  assert.deepEqual(targets, ['10k', '1mi', '5k', 'HM', 'M']);
});

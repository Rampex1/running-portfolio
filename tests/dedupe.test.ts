import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicate } from '../lib/dedupe.ts';

const BASE = { id: 'coros-1', start: '2026-11-30T09:02:11-05:00', distance_m: 10000 };
const plus = (s: number) => new Date(Date.parse(BASE.start) + s * 1000).toISOString();

test('+59 s and +0.9 % distance is a match', () => {
  assert.equal(findDuplicate({ start: plus(59), distance_m: 10090 }, [BASE]), 'coros-1');
});

test('-59 s is a match too (absolute difference)', () => {
  assert.equal(findDuplicate({ start: plus(-59), distance_m: 10000 }, [BASE]), 'coros-1');
});

test('exactly 60 s apart is still a match', () => {
  assert.equal(findDuplicate({ start: plus(60), distance_m: 10000 }, [BASE]), 'coros-1');
});

test('+61 s is not a match', () => {
  assert.equal(findDuplicate({ start: plus(61), distance_m: 10000 }, [BASE]), null);
});

test('+1.1 % distance is not a match', () => {
  assert.equal(findDuplicate({ start: BASE.start, distance_m: 10110 }, [BASE]), null);
});

test('exactly 1 % of the larger distance is a match', () => {
  assert.equal(findDuplicate({ start: BASE.start, distance_m: 9900 }, [BASE]), 'coros-1');
});

test('the 1 % tolerance is taken from the larger of the two distances', () => {
  // 101 m is within 1 % of 10101 (101.01) but not of 10000 (100).
  assert.equal(findDuplicate({ start: BASE.start, distance_m: 10101 }, [BASE]), 'coros-1');
});

test('starts are compared as instants, not strings (different offsets)', () => {
  assert.equal(findDuplicate({ start: '2026-11-30T14:02:11Z', distance_m: 10000 }, [BASE]), 'coros-1');
});

test('with several matches the closest start wins, regardless of order', () => {
  const existing = [
    { id: 'far', start: plus(50), distance_m: 10000 },
    { id: 'near', start: plus(-10), distance_m: 10050 },
    { id: 'mid', start: plus(30), distance_m: 10000 },
  ];
  assert.equal(findDuplicate({ start: BASE.start, distance_m: 10000 }, existing), 'near');
});

test('a close start with a distance outside 1 % does not beat a valid match', () => {
  const existing = [
    { id: 'wrong-distance', start: plus(1), distance_m: 12000 },
    { id: 'ok', start: plus(40), distance_m: 10000 },
  ];
  assert.equal(findDuplicate({ start: BASE.start, distance_m: 10000 }, existing), 'ok');
});

test('an empty list gives null', () => {
  assert.equal(findDuplicate({ start: BASE.start, distance_m: 10000 }, []), null);
});

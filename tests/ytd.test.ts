// Home's overview curve (ledger redesign): cumulative km this year to date against the same days last year.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearToDate } from '../lib/home.ts';

const byDay = { '2025-01-01': { distance_m: 5000 }, '2025-01-03': { distance_m: 10000 }, '2025-06-01': { distance_m: 20000 }, '2026-01-02': { distance_m: 8000 } };

test('this year runs from 1 Jan to today; last year covers the whole year', () => {
  const y = yearToDate(byDay, '2026-01-03');
  assert.deepEqual(y.now, [0, 8, 8]);
  assert.equal(y.prev.length, 365);
  assert.equal(y.prev.at(-1), 35);
});

test('the comparison is last year on the same day of the year', () => {
  const y = yearToDate(byDay, '2026-01-03');
  assert.equal(y.ytd, 8);
  assert.equal(y.prevYtd, 15);
});

test('with no runs last year the comparison is 0', () => {
  assert.equal(yearToDate({}, '2026-03-01').prevYtd, 0);
});

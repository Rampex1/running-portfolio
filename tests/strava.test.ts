import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archiveEntries, sportCode } from '../lib/strava.ts';

const REQUIRED = ['Activity ID', 'Activity Name', 'Activity Type', 'Filename'];

const csv = (rows: string[][]) => rows.map((r) => r.join(',')).join('\n') + '\n';

test('uses the columns by header name, in any order, ignoring extra columns', () => {
  const text = csv([
    ['Filename', 'Distance', 'Activity Type', 'Activity Name', 'Activity Date', 'Activity ID'],
    ['activities/111.fit.gz', '5.1', 'Run', '"Lachine loop, easy"', '"Nov 30, 2026, 2:02:11 PM"', '111'],
  ]);
  assert.deepEqual(archiveEntries(text), [{ id: '111', name: 'Lachine loop, easy', type: 'Run', file: 'activities/111.fit.gz' }]);
});

for (const missing of REQUIRED) {
  test(`a missing '${missing}' column throws`, () => {
    const header = REQUIRED.filter((h) => h !== missing);
    const text = csv([header, header.map(() => 'x')]);
    assert.throws(() => archiveEntries(text));
  });
}

test('keeps Run, Trail Run and Virtual Run; drops Ride and Walk', () => {
  const text = csv([
    REQUIRED,
    ['1', 'a', 'Run', 'activities/1.fit'],
    ['2', 'b', 'Ride', 'activities/2.fit'],
    ['3', 'c', 'Trail Run', 'activities/3.fit'],
    ['4', 'd', 'Walk', 'activities/4.fit'],
    ['5', 'e', 'Virtual Run', 'activities/5.fit'],
  ]);
  assert.deepEqual(
    archiveEntries(text).map((e) => [e.id, e.type]),
    [
      ['1', 'Run'],
      ['3', 'Trail Run'],
      ['5', 'Virtual Run'],
    ],
  );
});

test("an entry with an empty Filename (manual entry) is kept with file ''", () => {
  const text = csv([REQUIRED, ['7', 'Manual run', 'Run', '']]);
  assert.deepEqual(archiveEntries(text), [{ id: '7', name: 'Manual run', type: 'Run', file: '' }]);
});

test('a header-only CSV gives no entries', () => {
  assert.deepEqual(archiveEntries(csv([REQUIRED])), []);
});

test('sportCode: Trail Run is 102 (trail)', () => {
  assert.equal(sportCode('Trail Run', true), 102);
});

test('sportCode: Trail Run stays 102 without GPS', () => {
  assert.equal(sportCode('Trail Run', false), 102);
});

test('sportCode: Virtual Run is 101 (treadmill), even with GPS', () => {
  assert.equal(sportCode('Virtual Run', false), 101);
  assert.equal(sportCode('Virtual Run', true), 101);
});

test('sportCode: Run without GPS is 101 (treadmill)', () => {
  assert.equal(sportCode('Run', false), 101);
});

test('sportCode: Run with GPS is 100 (run)', () => {
  assert.equal(sportCode('Run', true), 100);
});

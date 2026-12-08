import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOverrides, visibleRuns, type Overrides } from '../lib/overrides.ts';

const FULL: Overrides = {
  prs: [
    { distance: '1500m', time_s: 290, date: '2025-05-01', event: 'Club meet', url: 'https://example.com/results' },
    { distance: '5k', time_s: 1199, date: '2026-04-12' },
  ],
  races: { add: ['coros-1'], remove: ['coros-2'] },
  hidden: ['coros-3'],
  upcoming: { name: 'Toronto Waterfront', date: '2027-10-17', distance: 'M', goal_s: 10800 },
};

const parseWith = (o: unknown) => parseOverrides(JSON.stringify(o));

test('parseOverrides(null) gives an empty object', () => {
  assert.deepEqual(parseOverrides(null), {});
});

test('parseOverrides of "{}" gives an empty object', () => {
  assert.deepEqual(parseOverrides('{}'), {});
});

test('a valid full example with all four keys parses to the same object', () => {
  assert.deepEqual(parseOverrides(JSON.stringify(FULL)), FULL);
});

test('malformed JSON throws', () => {
  assert.throws(() => parseOverrides('{"prs": ['));
});

test('an unknown top-level key throws', () => {
  assert.throws(() => parseWith({ hidden: [], extra: true }));
});

test('a PR distance that is not a DistanceKey throws', () => {
  assert.throws(() => parseWith({ prs: [{ distance: '2k', time_s: 400, date: '2026-01-01' }] }));
});

test('a PR date with month 13 throws', () => {
  assert.throws(() => parseWith({ prs: [{ distance: '5k', time_s: 1200, date: '2026-13-01' }] }));
});

test('a PR date with slashes throws', () => {
  assert.throws(() => parseWith({ prs: [{ distance: '5k', time_s: 1200, date: '2026/01/01' }] }));
});

test('a PR date that does not exist on the calendar throws', () => {
  assert.throws(() => parseWith({ prs: [{ distance: '5k', time_s: 1200, date: '2026-02-30' }] }));
});

test('an invalid upcoming date throws', () => {
  assert.throws(() => parseWith({ upcoming: { name: 'X', date: '2026-13-01' } }));
});

test('time_s of 0 throws', () => {
  assert.throws(() => parseWith({ prs: [{ distance: '5k', time_s: 0, date: '2026-01-01' }] }));
});

test('negative time_s throws', () => {
  assert.throws(() => parseWith({ prs: [{ distance: '5k', time_s: -5, date: '2026-01-01' }] }));
});

test('a non-number time_s throws', () => {
  assert.throws(() => parseWith({ prs: [{ distance: '5k', time_s: '1200', date: '2026-01-01' }] }));
});

test('hidden that is not an array throws', () => {
  assert.throws(() => parseWith({ hidden: 'coros-1' }));
});

test('hidden containing a non-string throws', () => {
  assert.throws(() => parseWith({ hidden: ['coros-1', 2] }));
});

test('races.add that is not an array throws', () => {
  assert.throws(() => parseWith({ races: { add: 'coros-1' } }));
});

test('races.remove containing a non-string throws', () => {
  assert.throws(() => parseWith({ races: { remove: [null] } }));
});

test('visibleRuns drops runs whose id is hidden', () => {
  const runs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(visibleRuns(runs, { hidden: ['b'] }), [{ id: 'a' }, { id: 'c' }]);
});

test('visibleRuns keeps every run and its extra fields when nothing is hidden', () => {
  const runs = [
    { id: 'a', distance_m: 5000 },
    { id: 'b', distance_m: 8000 },
  ];
  assert.deepEqual(visibleRuns(runs, {}), runs);
});

test('visibleRuns on an empty list gives an empty list', () => {
  assert.deepEqual(visibleRuns([], { hidden: ['a'] }), []);
});

// ---- Review fixes (M5) ----

const failsWith = (o: unknown) => assert.throws(() => parseWith(o), /overrides\.json/);

test('invalid dates fail with an overrides.json message (not a RangeError)', () => {
  for (const date of ['2026-13-01', '2026-00-10', '2026-02-30']) failsWith({ prs: [{ distance: '5k', time_s: 1200, date }] });
});

test('unknown keys inside a PR, upcoming or races fail', () => {
  failsWith({ prs: [{ distance: '5k', time_s: 1200, date: '2026-01-01', note: 'x' }] });
  failsWith({ upcoming: { name: 'x', date: '2027-01-01', goal: 4680 } });
  failsWith({ races: { add: [], drop: [] } });
});

test('event and url must be strings, and url must be http(s)', () => {
  failsWith({ prs: [{ distance: '5k', time_s: 1200, date: '2026-01-01', url: 5 }] });
  failsWith({ prs: [{ distance: '5k', time_s: 1200, date: '2026-01-01', url: 'javascript:alert(1)' }] });
  failsWith({ prs: [{ distance: '5k', time_s: 1200, date: '2026-01-01', event: 7 }] });
});

test('structural errors fail: prs not a list, top-level array or null, empty upcoming name, bad upcoming distance or goal', () => {
  failsWith({ prs: {} });
  assert.throws(() => parseOverrides('[]'), /overrides\.json/);
  assert.throws(() => parseOverrides('null'), /overrides\.json/);
  failsWith({ upcoming: { name: '', date: '2027-01-01' } });
  failsWith({ upcoming: { name: 'x', date: '2027-01-01', distance: '2k' } });
  failsWith({ upcoming: { name: 'x', date: '2027-01-01', goal_s: 0 } });
});

// ---- M8 ----
test('ignore_efforts with a run id and a best-effort distance parses', () => {
  const o = { ignore_efforts: [{ run: 'coros-1', distance: '1k' }] };
  assert.deepEqual(parseWith(o), o);
});

test('ignore_efforts accepts every GPS best-effort distance', () => {
  const o = { ignore_efforts: ['1k', '1mi', '5k', '10k', 'HM', 'M'].map((distance) => ({ run: 'coros-1', distance })) };
  assert.deepEqual(parseWith(o), o);
});

test('ignore_efforts rejects a distance that is not a best effort (1500m)', () => {
  failsWith({ ignore_efforts: [{ run: 'coros-1', distance: '1500m' }] });
});

test('ignore_efforts rejects an unknown distance', () => {
  failsWith({ ignore_efforts: [{ run: 'coros-1', distance: '2k' }] });
});

test('ignore_efforts rejects an empty run id', () => {
  failsWith({ ignore_efforts: [{ run: '', distance: '1k' }] });
});

test('ignore_efforts rejects a missing or non-string run id', () => {
  failsWith({ ignore_efforts: [{ distance: '1k' }] });
  failsWith({ ignore_efforts: [{ run: 7, distance: '1k' }] });
});

test('ignore_efforts rejects an unknown key in an entry', () => {
  failsWith({ ignore_efforts: [{ run: 'coros-1', distance: '1k', note: 'gps glitch' }] });
});

test('ignore_efforts must be a list of objects', () => {
  failsWith({ ignore_efforts: { run: 'coros-1', distance: '1k' } });
  failsWith({ ignore_efforts: 'coros-1' });
  failsWith({ ignore_efforts: [null] });
  failsWith({ ignore_efforts: ['coros-1'] });
});

// Run edits (2026-12-08): a rare hand correction replaces only the fields it names.
test('an edit replaces only the named fields of its run', async () => {
  const { editedRuns } = await import('../lib/overrides.ts');
  const o = parseOverrides(JSON.stringify({ edits: [{ run: 'a', name: 'Time Trial', moving_s: 262, splits: [{ km: 1, s: 175 }, { km: 0.5, s: 87 }] }] }));
  const [a, b] = editedRuns([{ id: 'a', name: 'Indoor Run', moving_s: 264, distance_m: 1500 }, { id: 'b', name: 'x', moving_s: 1 }], o);
  assert.deepEqual(a, { id: 'a', name: 'Time Trial', moving_s: 262, distance_m: 1500, splits: [{ km: 1, s: 175 }, { km: 0.5, s: 87 }] });
  assert.deepEqual(b, { id: 'b', name: 'x', moving_s: 1 });
});

test('an edit with an unknown field or a bad number fails the build', () => {
  assert.throws(() => parseOverrides(JSON.stringify({ edits: [{ run: 'a', pace: 1 }] })), /unknown edit key "pace"/);
  assert.throws(() => parseOverrides(JSON.stringify({ edits: [{ run: 'a', moving_s: -1 }] })), /moving_s must be > 0/);
  assert.throws(() => parseOverrides(JSON.stringify({ edits: [{ run: 'a', splits: [{ km: 1 }] }] })), /a split needs/);
});

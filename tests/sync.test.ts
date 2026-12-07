// M4 hourly sync, pure part: parsing the COROS list text and planning what to download, rename or skip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockCount, parseList, planSync, type Existing, type Listed } from '../lib/sync.ts';

const HEADER = 'Sport Records — 2026-11-30 to 2026-12-07 (3 records)\n========================\n\n';
const OUTDOOR =
  '1. Outdoor Run — 2026-12-02\n   Location: Secretville Run\n   Start Coordinates: 45.123456, -73.654321\n' +
  '   Time Window: startTimestamp=1764680400 | endTimestamp=1764682200\n   Duration: 30:00 | Distance: 7.52 km\n' +
  '   Average Pace: 3:59 /km | Avg HR: 150 bpm | Calories: 500 kcal\n   LabelId: 222222222222222222 | SportType: 100';
const INDOOR =
  '2. Indoor Run — 2026-12-03\n   Location: Indoor Run\n' +
  '   Time Window: startTimestamp=1764770400 | endTimestamp=1764772200\n   Duration: 30:00 | Distance: 5.00 km\n' +
  '   Average Pace: 6:00 /km | Avg HR: 140 bpm | Calories: 300 kcal\n   LabelId: 333333333333333333 | SportType: 101';
const TRACK =
  '3. Track Run — 2026-12-04\n   Location: Track Place\n   Start Coordinates: 45.100000, -73.600000\n' +
  '   Time Window: startTimestamp=1764856800 | endTimestamp=1764858600\n   Duration: 12:00 | Distance: 10.03 km\n' +
  '   Average Pace: 4:00 /km | Avg HR: 160 bpm | Calories: 200 kcal\n   LabelId: 444444444444444444 | SportType: 103';
const TEXT = HEADER + [OUTDOOR, INDOOR, TRACK].join('\n\n');

test('parseList reads an outdoor, an indoor (no coordinates) and a track block', () => {
  assert.deepEqual(parseList(TEXT), [
    { labelId: '222222222222222222', sportType: 100, name: 'Secretville Run', start: new Date(1764680400 * 1000).toISOString(), distance_m: 7520 },
    { labelId: '333333333333333333', sportType: 101, name: 'Indoor Run', start: new Date(1764770400 * 1000).toISOString(), distance_m: 5000 },
    { labelId: '444444444444444444', sportType: 103, name: 'Track Place', start: new Date(1764856800 * 1000).toISOString(), distance_m: 10030 },
  ]);
});

test('parseList rounds the distance to whole metres (10.03 km is 10030, not 10029.999...)', () => {
  assert.equal(parseList(HEADER + TRACK)[0]!.distance_m, 10030);
});

test('parseList gives name null when the Location line is absent', () => {
  const block = OUTDOOR.replace('   Location: Secretville Run\n', '');
  assert.equal(parseList(HEADER + block)[0]!.name, null);
});

test('parseList ignores a block missing LabelId, Time Window or Distance', () => {
  const broken = [
    OUTDOOR.replace('\n   LabelId: 222222222222222222 | SportType: 100', ''),
    OUTDOOR.replace('   Time Window: startTimestamp=1764680400 | endTimestamp=1764682200\n', ''),
    OUTDOOR.replace(' | Distance: 7.52 km', ''),
  ];
  for (const b of broken) {
    const out = parseList(HEADER + [b, INDOOR].join('\n\n'));
    assert.deepEqual(out.map((l: Listed) => l.labelId), ['333333333333333333'], b);
  }
});

test('parseList unwraps JSON-encoded text once, giving the same result as plain text', () => {
  assert.deepEqual(parseList(JSON.stringify(TEXT)), parseList(TEXT));
  assert.equal(parseList(JSON.stringify(TEXT)).length, 3);
});

test('parseList of empty text or a header with no blocks is empty', () => {
  assert.deepEqual(parseList(''), []);
  assert.deepEqual(parseList('Sport Records — 2026-11-30 to 2026-12-07 (0 records)\n========================\n'), []);
});

// ---- planSync ----

const NOW = new Date('2026-12-07T12:00:00Z');
const listed = (over: Partial<Listed> = {}): Listed => ({
  labelId: '555',
  sportType: 100,
  name: 'Park',
  start: '2026-12-05T14:00:00.000Z',
  distance_m: 10000,
  ...over,
});
const plan = (o: { listed: Listed[]; existing?: Existing[]; hidden?: string[]; failures?: Record<string, string> }) =>
  planSync({ listed: o.listed, existing: o.existing ?? [], hidden: o.hidden ?? [], failures: o.failures ?? {}, now: NOW });
const hoursBefore = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString();

test('planSync downloads a new run under id coros-<labelId>', () => {
  const p = plan({ listed: [listed()] });
  assert.deepEqual(p.download, [{ ...listed(), id: 'coros-555' }]);
  assert.deepEqual(p.rename, []);
  assert.equal(p.counts.new, 1);
  assert.equal(p.counts.listed, 1);
});

test('planSync ignores a sport code that is not a run (104)', () => {
  const p = plan({ listed: [listed({ sportType: 104 })] });
  assert.deepEqual(p.download, []);
  assert.equal(p.counts.ignored, 1);
  assert.equal(p.counts.new, 0);
});

test('planSync counts all four run codes (100-103) as runs', () => {
  const p = plan({ listed: [100, 101, 102, 103].map((sportType, i) => listed({ sportType, labelId: String(i), start: hoursBefore(10 * (i + 1)) })) });
  assert.equal(p.counts.new, 4);
  assert.equal(p.counts.ignored, 0);
});

test('planSync never downloads a hidden id', () => {
  const p = plan({ listed: [listed()], hidden: ['coros-555'] });
  assert.deepEqual(p.download, []);
  assert.equal(p.counts.hidden, 1);
});

test('planSync leaves an already written run with the same name unchanged', () => {
  const existing = [{ id: 'coros-555', start: listed().start, distance_m: 10000, name: 'Park' }];
  const p = plan({ listed: [listed()], existing });
  assert.deepEqual(p.download, []);
  assert.deepEqual(p.rename, []);
  assert.equal(p.counts.unchanged, 1);
});

test('planSync renames an already written run whose name changed, without downloading', () => {
  const existing = [{ id: 'coros-555', start: listed().start, distance_m: 10000, name: 'Old' }];
  const p = plan({ listed: [listed({ name: 'New' })], existing });
  assert.deepEqual(p.download, []);
  assert.deepEqual(p.rename, [{ id: 'coros-555', name: 'New' }]);
  assert.equal(p.counts.renamed, 1);
});

test('planSync renames to null when the Location disappeared', () => {
  const existing = [{ id: 'coros-555', start: listed().start, distance_m: 10000, name: 'Old' }];
  const p = plan({ listed: [listed({ name: null })], existing });
  assert.deepEqual(p.rename, [{ id: 'coros-555', name: null }]);
});

test('planSync skips a run that duplicates an imported record (+30 s, +0.5 % distance)', () => {
  const start = new Date(Date.parse(listed().start) + 30_000).toISOString();
  const existing = [{ id: 'import-123', start, distance_m: 10050, name: 'Imported' }];
  const p = plan({ listed: [listed()], existing });
  assert.deepEqual(p.download, []);
  assert.equal(p.counts.duplicate, 1);
});

test('planSync does not call a run 2 minutes away a duplicate', () => {
  const start = new Date(Date.parse(listed().start) + 120_000).toISOString();
  const p = plan({ listed: [listed()], existing: [{ id: 'import-123', start, distance_m: 10000, name: null }] });
  assert.equal(p.counts.new, 1);
});

test('planSync waits to retry a run that failed 23 h ago', () => {
  const p = plan({ listed: [listed()], failures: { 'coros-555': hoursBefore(23) } });
  assert.deepEqual(p.download, []);
  assert.equal(p.counts.retryLater, 1);
});

test('planSync retries a run that failed 25 h ago', () => {
  const p = plan({ listed: [listed()], failures: { 'coros-555': hoursBefore(25) } });
  assert.deepEqual(p.download.map((d: Listed & { id: string }) => d.id), ['coros-555']);
  assert.equal(p.counts.new, 1);
});

test('planSync counts a mixed list, one bucket per run', () => {
  const p = plan({
    listed: [
      listed({ labelId: '1', sportType: 104, start: hoursBefore(1) }),
      listed({ labelId: '2', start: hoursBefore(2) }),
      listed({ labelId: '3', start: hoursBefore(3) }),
      listed({ labelId: '4', start: hoursBefore(4), name: 'New' }),
      listed({ labelId: '5', start: hoursBefore(5) }),
      listed({ labelId: '6', start: hoursBefore(6) }),
      listed({ labelId: '7', start: hoursBefore(7) }),
    ],
    hidden: ['coros-2'],
    existing: [
      { id: 'coros-3', start: hoursBefore(3), distance_m: 10000, name: 'Park' },
      { id: 'coros-4', start: hoursBefore(4), distance_m: 10000, name: 'Old' },
      { id: 'import-9', start: hoursBefore(5), distance_m: 10000, name: null },
    ],
    failures: { 'coros-6': hoursBefore(1) },
  });
  assert.deepEqual(p.counts, { listed: 7, ignored: 1, hidden: 1, unchanged: 1, renamed: 1, duplicate: 1, retryLater: 1, new: 1 });
  assert.deepEqual(p.download.map((d: Listed & { id: string }) => d.id), ['coros-7']);
});

test('planSync of an empty list plans nothing', () => {
  const p = plan({ listed: [] });
  assert.deepEqual(p, { download: [], rename: [], counts: { listed: 0, ignored: 0, hidden: 0, unchanged: 0, renamed: 0, duplicate: 0, retryLater: 0, new: 0 } });
});

// Review fixes (M4).

test('blockCount counts every numbered block, readable or not, so list can detect a format change', () => {
  assert.equal(blockCount(TEXT), 3);
  assert.equal(blockCount(JSON.stringify(HEADER + OUTDOOR.replace('LabelId', 'Label ID'))), 1);
  assert.equal(blockCount(HEADER), 0);
});

test('planSync downloads only one of two listed runs that are the same activity (same start and distance)', () => {
  const p = planSync({ listed: [listed({ labelId: '1' }), listed({ labelId: '2' })], existing: [], hidden: [], failures: {}, now: new Date('2026-12-07T12:00:00Z') });
  assert.deepEqual(p.download.map((d) => d.id), ['coros-1']);
  assert.equal(p.counts.duplicate, 1);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { callTool } from '../lib/cli.ts';
import { fitBlob, listEntries, sportCodes, unwrapText } from '../lib/spike.ts';

// Shapes observed in M1 discovery (research/findings/coros-access.md, 2026-12-07); values are fake.
const LIST_TEXT =
  'Sport Records — 2026-11-30 to 2026-12-07 (2 records)\n========================\n\n' +
  '1. Indoor Run — 2026-12-01\n   Location: Indoor Run\n   LabelId: 111111111111111111 | SportType: 101\n\n' +
  '2. Outdoor Run — 2026-12-02\n   Location: Somewhere Run\n   Start Coordinates: 45.000000, -73.000000\n   LabelId: 222222222222222222 | SportType: 100';

test('unwrapText decodes a JSON-encoded string and leaves plain text alone', () => {
  assert.equal(unwrapText(JSON.stringify('a\nb')), 'a\nb');
  assert.equal(unwrapText('plain'), 'plain');
  assert.equal(unwrapText('"broken'), '"broken');
});

test('listEntries extracts labelId and sportType in order', () => {
  assert.deepEqual(listEntries(LIST_TEXT), [
    { labelId: '111111111111111111', sportType: 101 },
    { labelId: '222222222222222222', sportType: 100 },
  ]);
  assert.deepEqual(listEntries(''), []);
});

test('sportCodes also reads "SportType: n" markers', () => {
  assert.deepEqual(sportCodes(LIST_TEXT), [100, 101]);
});

test('fitBlob returns the decoded resource blob, or null when absent', () => {
  const bytes = Buffer.from([14, 16, 0, 0, 5, 0, 0, 0, 46, 70, 73, 84, 0, 0]);
  const result = { content: [{ type: 'text', text: 'Returned raw FIT file(s).' }, { type: 'resource', resource: { blob: bytes.toString('base64') } }], isError: false };
  assert.deepEqual(Buffer.from(fitBlob(result)!), bytes);
  assert.equal(fitBlob({ content: [{ type: 'text', text: 'x' }] }), null);
  assert.equal(fitBlob(null), null);
});

test('callTool rejects when the tool result has isError true, without echoing its text', async () => {
  const bin = fileURLToPath(new URL('./fixtures/is-error.mjs', import.meta.url));
  await assert.rejects(callTool('downloadActivityFitFiles', {}, { bin }), (e: Error) => /isError/.test(e.message) && !/anomalies/.test(e.message));
});

// ---- M9 ----
// src/format.ts: the display helpers shared by Home and /prs. Imported per test so the spike tests above don't depend on it.
const fmt = () => import('../src/format.ts');

test('time rounds to whole seconds and shows m:ss under an hour', async () => {
  const { time } = await fmt();
  assert.equal(time(59), '0:59');
  assert.equal(time(262), '4:22');
  assert.equal(time(0), '0:00');
});

test('time shows h:mm:ss from an hour up', async () => {
  const { time } = await fmt();
  assert.equal(time(4726), '1:18:46');
  assert.equal(time(3600), '1:00:00');
  assert.equal(time(100000), '27:46:40');
});

test('time rounds 3599.6 up to 1:00:00', async () => {
  const { time } = await fmt();
  assert.equal(time(3599.6), '1:00:00');
});

test('pace is the time per km', async () => {
  const { pace } = await fmt();
  assert.equal(pace(983, 5000), '3:17');
  assert.equal(pace(4726, 21097.5), '3:44');
});

test('pace of a zero or negative distance is —', async () => {
  const { pace } = await fmt();
  assert.equal(pace(983, 0), '—');
  assert.equal(pace(983, -1), '—');
});

test('day formats the date part as en-GB "5 Dec 2026"', async () => {
  const { day } = await fmt();
  assert.equal(day('2026-12-05'), '5 Dec 2026');
  assert.equal(day('2025-04-26'), '26 Apr 2025');
});

test('day ignores the time and offset after the date', async () => {
  const { day } = await fmt();
  assert.equal(day('2026-12-05T23:30:00-05:00'), '5 Dec 2026');
  assert.equal(day('2026-12-05T00:10:00+14:00'), '5 Dec 2026');
});

test('km groups thousands en-US with 1 digit by default', async () => {
  const { km } = await fmt();
  assert.equal(km(2728600), '2,728.6');
  assert.equal(km(0), '0.0');
});

test('km takes a digit count', async () => {
  const { km } = await fmt();
  assert.equal(km(2728600, 0), '2,729');
  assert.equal(km(5012, 2), '5.01');
});

test('delta shows a negative as U+2212 and m:ss', async () => {
  const { delta } = await fmt();
  assert.equal(delta(-11), '−0:11');
  assert.equal(delta(-95), '−1:35');
  assert.ok(!delta(-11).includes('-'), 'ASCII hyphen-minus');
});

test('delta shows a positive with +', async () => {
  const { delta } = await fmt();
  assert.equal(delta(5), '+0:05');
});

test('delta of an hour or more is h:mm:ss', async () => {
  const { delta } = await fmt();
  assert.equal(delta(-3725), '−1:02:05');
});

test('delta of null is empty', async () => {
  const { delta } = await fmt();
  assert.equal(delta(null), '');
});

// ---- M9 review fixes ----
test('pct: signed percent with one decimal; zero has no sign', async () => {
  const { pct } = await fmt();
  assert.equal(pct(-0.106), '−10.6 %');
  assert.equal(pct(0.0466), '+4.7 %');
  assert.equal(pct(0), '0.0 %');
  assert.equal(pct(-0.00004), '0.0 %');
});

test('delta: zero has no sign', async () => {
  const { delta } = await fmt();
  assert.equal(delta(0), '0:00');
});

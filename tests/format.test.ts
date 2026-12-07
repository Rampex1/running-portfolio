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

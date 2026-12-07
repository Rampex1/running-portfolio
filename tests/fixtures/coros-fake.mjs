#!/usr/bin/env node
// Fake coros-mcp for script tests. Mimics the formats seen in M1 discovery; FAKE_ROTATE=1 rewrites the token file like a refresh.
import { writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const tool = args[args.indexOf('--tool') + 1];
if (process.env.FAKE_ROTATE === '1') {
  writeFileSync(process.env.MCP_CACHE_PATH, JSON.stringify({ access_token: 'NEWACCESS999', refresh_token: 'NEWREFRESH999', expires_at_epoch: 1999999999 }));
}
const LIST =
  'Sport Records — 2026-11-30 to 2026-12-07 (1 records)\n========================\n\n' +
  '1. Outdoor Run — 2026-12-02\n   Location: Secretville Run\n   Start Coordinates: 45.123456, -73.654321\n   LabelId: 222222222222222222 | SportType: 100';
const FIT = Buffer.from([14, 16, 0, 0, 4, 0, 0, 0, 46, 70, 73, 84, 0, 0, 1, 2, 3, 4]).toString('base64');
let out;
if (args[0] === 'list-tools') out = [{ name: 'querySportRecords' }, { name: 'downloadActivityFitFiles' }];
else if (args[0] === 'describe-tool') out = { name: tool, inputSchema: { type: 'object' } };
else if (tool === 'querySportRecords') out = { content: [{ type: 'text', text: JSON.stringify(LIST) }], isError: false };
else if (tool === 'downloadActivityFitFiles')
  out = { content: [{ type: 'text', text: 'Returned raw FIT file(s).' }, { type: 'resource', resource: { uri: 'coros://activity-fit-files/222222222222222222_ab.fit', blob: FIT, _meta: { labelId: '222222222222222222' } } }], isError: false };
else {
  process.stderr.write('error: unknown\n');
  process.exit(1);
}
process.stdout.write(JSON.stringify(out));

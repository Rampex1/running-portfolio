#!/usr/bin/env node
// Fake coros-mcp for script tests. Mimics the formats seen in M1 discovery; FAKE_ROTATE=1 rewrites the token file like a refresh.
// Sync switches: FAKE_LIST=<file> (list text), FAKE_FIT_DIR=<dir> (<dir>/<labelId>.fit), FAKE_CALLS=<file> (logs downloads),
// FAKE_REFRESH_FAIL=<labelId> (deletes the token file and exits 1, like a rejected refresh), FAKE_QUOTA=<labelId> (quota isError).
import { appendFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const args = process.argv.slice(2);
const tool = args[args.indexOf('--tool') + 1];
const toolArgs = args.includes('--arguments-json') ? JSON.parse(args[args.indexOf('--arguments-json') + 1]) : {};
const env = process.env;
if (env.FAKE_ROTATE === '1') {
  writeFileSync(env.MCP_CACHE_PATH, JSON.stringify({ access_token: 'NEWACCESS999', refresh_token: 'NEWREFRESH999', expires_at_epoch: 1999999999 }));
}
const LIST = env.FAKE_LIST
  ? readFileSync(env.FAKE_LIST, 'utf8')
  : 'Sport Records — 2026-11-30 to 2026-12-07 (1 records)\n========================\n\n' +
    '1. Outdoor Run — 2026-12-02\n   Location: Secretville Run\n   Start Coordinates: 45.123456, -73.654321\n' +
    '   Time Window: startTimestamp=1764680400 | endTimestamp=1764682200\n   Duration: 30:00 | Distance: 7.52 km\n' +
    '   LabelId: 222222222222222222 | SportType: 100';
let out;
if (args[0] === 'list-tools') out = [{ name: 'querySportRecords' }, { name: 'downloadActivityFitFiles' }];
else if (args[0] === 'describe-tool') out = { name: tool, inputSchema: { type: 'object' } };
else if (tool === 'querySportRecords') out = { content: [{ type: 'text', text: JSON.stringify(LIST) }], isError: false };
else if (tool === 'downloadActivityFitFiles') {
  const labelId = String(toolArgs.labelId ?? '222222222222222222');
  if (env.FAKE_CALLS) appendFileSync(env.FAKE_CALLS, `download ${labelId}\n`);
  if (env.FAKE_REFRESH_FAIL === labelId) {
    rmSync(env.MCP_CACHE_PATH, { force: true });
    process.stderr.write('error: refresh failed\n');
    process.exit(1);
  }
  if (env.FAKE_QUOTA === labelId) out = { content: [{ type: 'text', text: 'Daily download quota exceeded' }], isError: true };
  else {
    const fit = env.FAKE_FIT_DIR
      ? readFileSync(join(env.FAKE_FIT_DIR, `${labelId}.fit`)).toString('base64')
      : Buffer.from([14, 16, 0, 0, 4, 0, 0, 0, 46, 70, 73, 84, 0, 0, 1, 2, 3, 4]).toString('base64');
    out = { content: [{ type: 'text', text: 'Returned raw FIT file(s).' }, { type: 'resource', resource: { uri: `coros://activity-fit-files/${labelId}_ab.fit`, blob: fit, _meta: { labelId } } }], isError: false };
  }
} else {
  process.stderr.write('error: unknown\n');
  process.exit(1);
}
process.stdout.write(JSON.stringify(out));

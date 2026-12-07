// M1 spike: proves COROS MCP works unattended from CI. Logs only counts, shapes, booleans and public tool metadata.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { callTool, runCli, type RunOpts } from '../lib/cli.ts';
import { forceExpiry, ghSetSecret, maskLines, parseToken, saveIfChanged } from '../lib/token.ts';
import { describeShape, fitBlob, fitHeaderInfo, listEntries, sportCodes, unwrapText, yyyymmdd } from '../lib/spike.ts';

// RUNNER_TEMP is per-job and wiped after the run; the CLI reads these from the environment we pass it.
const temp = process.env.RUNNER_TEMP;
if (!temp) throw new Error('RUNNER_TEMP must be set');
process.env.MCP_CACHE_PATH = join(temp, 'token.json');
process.env.MCP_CACHE_ROOT = join(temp, 'coros');
const tokenPath = process.env.MCP_CACHE_PATH;
const statePath = `${tokenPath}.saved`;
const pickPath = `${tokenPath}.pick.json`; // labelId + sportType of one run, for the fit step (never logged)
const RUN_CODES = [100, 101, 102, 103]; // outdoor, indoor, trail, track (findings/coros-access.md)
const log = (label: string, value: unknown) => console.log(`${label}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);

function currentToken() {
  try {
    return parseToken(readFileSync(tokenPath, 'utf8'));
  } catch {
    return null;
  }
}

// Wraps every CLI call: redacts known token values from errors, and masks a token rotated during the call right away.
async function cli<T>(fn: (opts: RunOpts) => Promise<T>): Promise<T> {
  const before = currentToken();
  const redact = before ? [before.access_token, before.refresh_token] : [];
  try {
    return await fn({ redact });
  } finally {
    const after = currentToken();
    if (after && after.refresh_token !== before?.refresh_token) for (const line of maskLines(after)) console.log(line);
  }
}

function texts(result: unknown): string[] {
  const content = (result as { content?: { type?: string; text?: string }[] })?.content ?? [];
  return content.filter((c) => c.type === 'text' && typeof c.text === 'string').map((c) => unwrapText(c.text!));
}

const range = (days: number) => ({ startDate: yyyymmdd(new Date(Date.now() - (days - 1) * 864e5)), endDate: yyyymmdd(new Date()) });

const commands: Record<string, () => Promise<void>> = {
  async restore() {
    const text = process.env.COROS_TOKEN_JSON ?? '';
    const token = parseToken(text);
    if (!token) throw new Error('COROS_TOKEN_JSON is missing or invalid; run the re-login runbook');
    for (const line of maskLines(token)) console.log(line);
    if (!process.env.MCP_ISSUER_URL) throw new Error('MCP_ISSUER_URL is empty; set the repo variable to the account region (e.g. https://mcpus.coros.com)');
    const force = process.argv.includes('--force-expiry');
    writeFileSync(tokenPath, force ? forceExpiry(text) : text, { mode: 0o600 });
    writeFileSync(statePath, token.refresh_token, { mode: 0o600 });
    log('restored', { forcedExpiry: force, accessTokenDaysLeft: Math.round((token.expires_at_epoch - Date.now() / 1000) / 864) / 100 });
  },

  async tools() {
    const list = (await cli((o) => runCli(['list-tools'], o))) as { name: string }[];
    log('tools', list.map((t) => t.name));
    log('Q3 title/race/shoe mentions', JSON.stringify(list).match(/\b(title|race|shoe|gear)\b/gi)?.length ?? 0);
    for (const tool of ['querySportRecords', 'downloadActivityFitFiles']) {
      log(`schema ${tool}`, await cli((o) => runCli(['describe-tool', '--tool', tool], o)));
    }
  },

  // The list text holds start coordinates and place names for outdoor runs: only counts and codes are logged.
  async list() {
    const result = await cli((o) => callTool('querySportRecords', { ...range(14), sportTypeCodes: RUN_CODES, limit: 50 }, o));
    const text = texts(result).join('\n');
    const entries = listEntries(text);
    log('activities', entries.length);
    log('sportCodes', sportCodes(text));
    log('has Location field', /^\s*Location: /m.test(text));
    if (!entries.length) throw new Error('no runs in the last 14 days; nothing to download');
    writeFileSync(pickPath, JSON.stringify(entries.find((e) => e.sportType === 100) ?? entries[0]), { mode: 0o600 });
  },

  async fit() {
    const pick = JSON.parse(readFileSync(pickPath, 'utf8')) as { labelId: string; sportType: number };
    const result = await cli((o) => callTool('downloadActivityFitFiles', pick, o));
    log('shape', ((result as { content?: unknown[] }).content ?? []).map(describeShape));
    const bytes = fitBlob(result);
    if (!bytes) throw new Error('no FIT blob in the result');
    const header = fitHeaderInfo(bytes);
    log('fit', { sportType: pick.sportType, bytes: bytes.length, ...header });
    if (!header.valid) throw new Error('downloaded file is not a valid FIT');
  },

  async 'save-token'() {
    const repo = process.env.GITHUB_REPOSITORY;
    if (!repo) throw new Error('GITHUB_REPOSITORY must be set');
    let tokenFile = 'ok';
    try {
      readFileSync(tokenPath);
      if (!currentToken()) tokenFile = 'invalid';
    } catch {
      tokenFile = 'missing';
    }
    const r = await saveIfChanged({ tokenPath, statePath, setSecret: ghSetSecret('COROS_TOKEN_JSON', repo), write: (l) => console.log(l) });
    console.log(`tokenFile=${tokenFile} refreshed=${r.refreshed} saved=${r.saved}`);
    // The CLI deletes the token file when a refresh is rejected: the secret is untouched, but the cause must be visible.
    if (tokenFile !== 'ok') throw new Error(`token file ${tokenFile} (refresh rejected?); secret left unchanged; see the re-login runbook`);
  },
};

const cmd = commands[process.argv[2] ?? ''];
if (!cmd) {
  console.error(`usage: spike <${Object.keys(commands).join('|')}>`);
  process.exit(2);
}
try {
  await cmd();
} catch (error) {
  // Message only, no stack or cause: causes may wrap child-process errors.
  console.error(`error: ${(error as Error).message}`);
  process.exit(1);
}

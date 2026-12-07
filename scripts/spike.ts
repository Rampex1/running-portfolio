// M1 spike: proves COROS MCP works unattended from CI. Logs only counts, shapes and booleans.
import { readFileSync, writeFileSync } from 'node:fs';
import { callTool, runCli } from '../lib/cli.ts';
import { forceExpiry, ghSetSecret, maskLines, parseToken, saveIfChanged } from '../lib/token.ts';
import { describeShape, fitBlob, fitHeaderInfo, listEntries, sportCodes, unwrapText, yyyymmdd } from '../lib/spike.ts';

const tokenPath = process.env.MCP_CACHE_PATH;
if (!tokenPath) throw new Error('MCP_CACHE_PATH must be set');
const statePath = `${tokenPath}.saved`;
const pickPath = `${tokenPath}.pick.json`; // labelId + sportType of one run, for the fit step (not logged)
const RUN_CODES = [100, 101, 102, 103]; // outdoor, indoor, trail, track (findings/coros-access.md)
const log = (label: string, value: unknown) => console.log(`${label}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);

function secrets(): string[] {
  try {
    const t = parseToken(readFileSync(tokenPath!, 'utf8'));
    return t ? [t.access_token, t.refresh_token] : [];
  } catch {
    return [];
  }
}

function texts(result: unknown): string[] {
  const content = (result as { content?: { type?: string; text?: string }[] })?.content ?? [];
  return content.filter((c) => c.type === 'text' && typeof c.text === 'string').map((c) => c.text!);
}

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) strings(v, out);
  return out;
}

const range = (days: number) => ({ startDate: yyyymmdd(new Date(Date.now() - (days - 1) * 864e5)), endDate: yyyymmdd(new Date()) });

const commands: Record<string, () => Promise<void>> = {
  async restore() {
    const text = process.env.COROS_TOKEN_JSON ?? '';
    const token = parseToken(text);
    if (!token) throw new Error('COROS_TOKEN_JSON is missing or invalid; run the re-login runbook');
    for (const line of maskLines(token)) console.log(line);
    const force = process.argv.includes('--force-expiry');
    writeFileSync(tokenPath!, force ? forceExpiry(text) : text, { mode: 0o600 });
    writeFileSync(statePath, token.refresh_token, { mode: 0o600 });
    log('restored', { forcedExpiry: force, accessTokenDaysLeft: Math.round((token.expires_at_epoch - Date.now() / 1000) / 864) / 100 });
  },

  async tools() {
    const list = (await runCli(['list-tools'], { redact: secrets() })) as { name: string }[];
    const names = list.map((t) => t.name);
    log('toolCount', names.length);
    log('tools', names);
    log('Q3 title/race/shoe mentions', strings(list).filter((s) => /\b(title|race|shoe|gear)\b/i.test(s)).length);
    for (const tool of ['querySportRecords', 'downloadActivityFitFiles']) {
      log(`schema ${tool}`, await runCli(['describe-tool', '--tool', tool], { redact: secrets() }));
    }
  },

  // The list text holds start coordinates for outdoor runs: only counts and codes are logged.
  async list() {
    const result = await callTool('querySportRecords', { ...range(14), sportTypeCodes: RUN_CODES, limit: 50 }, { redact: secrets() });
    const text = unwrapText(texts(result).join('\n'));
    const entries = listEntries(text);
    log('activities', entries.length);
    log('sportCodes', sportCodes(text));
    log('has Location field', /^\s*Location: /m.test(text));
    if (!entries.length) throw new Error('no runs in the last 14 days; nothing to download');
    writeFileSync(pickPath, JSON.stringify(entries.find((e) => e.sportType === 100) ?? entries[0]), { mode: 0o600 });
  },

  async fit() {
    const pick = JSON.parse(readFileSync(pickPath, 'utf8')) as { labelId: string; sportType: number };
    const result = await callTool('downloadActivityFitFiles', pick, { redact: secrets() });
    log('shape', describeShape(result));
    const bytes = fitBlob(result);
    if (!bytes) throw new Error('no FIT blob in the result');
    const header = fitHeaderInfo(bytes);
    log('fit', { sportType: pick.sportType, bytes: bytes.length, ...header });
    if (!header.valid) throw new Error('downloaded file is not a valid FIT');
  },

  async 'save-token'() {
    const repo = process.env.GITHUB_REPOSITORY;
    if (!repo) throw new Error('GITHUB_REPOSITORY must be set');
    const r = await saveIfChanged({ tokenPath: tokenPath!, statePath, setSecret: ghSetSecret('COROS_TOKEN_JSON', repo), write: (l) => console.log(l) });
    console.log(`refreshed=${r.refreshed} saved=${r.saved}`);
  },
};

const cmd = commands[process.argv[2] ?? ''];
if (!cmd) {
  console.error(`usage: spike <${Object.keys(commands).join('|')}>`);
  process.exit(2);
}
await cmd();

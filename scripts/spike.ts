// M1 spike: proves COROS MCP works unattended from CI. Logs only counts, shapes and booleans.
import { readFileSync, writeFileSync } from 'node:fs';
import { callTool, runCli } from '../lib/cli.ts';
import { forceExpiry, ghSetSecret, maskLines, parseToken, saveIfChanged } from '../lib/token.ts';
import { describeShape, fitHeaderInfo, sportCodes, yyyymmdd } from '../lib/spike.ts';

const tokenPath = process.env.MCP_CACHE_PATH;
if (!tokenPath) throw new Error('MCP_CACHE_PATH must be set');
const statePath = `${tokenPath}.saved`;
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

const range = () => ({ startDate: yyyymmdd(new Date(Date.now() - 6 * 864e5)), endDate: yyyymmdd(new Date()) });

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
    const list = (await runCli(['list-tools'], { redact: secrets() })) as unknown;
    const names = strings(list).filter((s) => /^[a-z][A-Za-z]+$/.test(s));
    log('toolCount', names.length);
    log('tools', names);
    log('Q3 title/race/shoe mentions', strings(list).filter((s) => /\b(title|race|shoe|gear)\b/i.test(s)).length);
    for (const tool of ['querySportRecords', 'downloadActivityFitFiles']) {
      log(`schema ${tool}`, await runCli(['describe-tool', '--tool', tool], { redact: secrets() }));
    }
  },

  async list() {
    const result = await callTool('querySportRecords', { ...range(), limit: 50 }, { redact: secrets() });
    const text = texts(result).join('\n');
    log('shape', describeShape(result));
    log('activities', (text.match(/^\s*\d+\.\s/gm) ?? []).length);
    log('sportCodes', sportCodes(text));
    log('mentions labelId', /labelId/i.test(text));
  },

  async fit() {
    const result = await callTool('downloadActivityFitFiles', { ...range(), limit: 1 }, { redact: secrets() });
    log('shape', describeShape(result));
    for (const s of strings(result)) {
      let bytes: Uint8Array | null = null;
      let source = '';
      if (/^https?:\/\//i.test(s)) {
        const res = await fetch(s, { signal: AbortSignal.timeout(30_000) });
        bytes = new Uint8Array(await res.arrayBuffer());
        source = `url (HTTP ${res.status})`;
      } else if (s.length > 100 && /^[A-Za-z0-9+/=\s]+$/.test(s)) {
        bytes = Buffer.from(s, 'base64');
        source = 'base64';
      }
      if (bytes) log('fit', { source, bytes: bytes.length, ...fitHeaderInfo(bytes) });
    }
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

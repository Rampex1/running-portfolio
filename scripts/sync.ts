// Hourly COROS sync (design §5.3). Each command is one workflow step, so each secret is present only where needed.
// Logs counts only: never names, labelIds, coordinates, FIT bytes or token values.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { callTool, runCli, type RunOpts } from '../lib/cli.ts';
import { parseFit } from '../lib/fit.ts';
import { validateZones, type Zone } from '../lib/privacy.ts';
import { buildRun } from '../lib/run.ts';
import { fitBlob, unwrapText, yyyymmdd } from '../lib/spike.ts';
import { blockCount, parseList, planSync, RUN_CODES, type Listed } from '../lib/sync.ts';
import { forceExpiry, ghSetSecret, maskLines, parseToken, saveIfChanged } from '../lib/token.ts';
import { at, existingRuns, hiddenIds, main, routePrivacy } from './paths.ts';

// RUNNER_TEMP is per-job and wiped after the run; the CLI reads these from the environment we pass it.
const temp = process.env.RUNNER_TEMP;
if (!temp) throw new Error('RUNNER_TEMP must be set');
process.env.MCP_CACHE_PATH = join(temp, 'token.json');
process.env.MCP_CACHE_ROOT = join(temp, 'coros');
const tokenPath = process.env.MCP_CACHE_PATH;
const statePath = `${tokenPath}.saved`;
const listPath = join(temp, 'list.json');
const resultPath = join(temp, 'result.json');
const failuresPath = at('data/sync-failures.json');
const TZ = process.env.TZ_HOME ?? 'America/Toronto';
const log = (label: string, value: unknown) => console.log(`${label}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
const readJson = <T>(path: string, fallback: T): T => (existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback);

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

const texts = (result: unknown): string[] =>
  ((result as { content?: { type?: string; text?: string }[] })?.content ?? [])
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => unwrapText(c.text!));

function zonesFor(privacy: 'hide' | 'full'): Zone[] {
  if (privacy === 'full') return [];
  let zones: Zone[];
  try {
    zones = JSON.parse(process.env.PRIVATE_ZONES ?? '') as Zone[];
  } catch {
    throw new Error('privacy.json hides routes but PRIVATE_ZONES is missing or not valid JSON'); // never quote the secret
  }
  validateZones(zones);
  return zones;
}

async function processRuns(dryRun: boolean) {
  const privacy = routePrivacy();
  const zones = zonesFor(privacy); // fails closed before any download
  // With routes hidden, COROS's default "<area> Run" name would give the start area away.
  const listed = (JSON.parse(readFileSync(listPath, 'utf8')) as Listed[]).map((l) => (privacy === 'full' ? l : { ...l, name: null }));
  const runs = existingRuns();
  const failures = readJson<Record<string, string>>(failuresPath, {});
  const now = new Date();
  const plan = planSync({ listed, existing: runs, hidden: hiddenIds(), failures, now });
  const listedIds = new Set(listed.map((l) => `coros-${l.labelId}`));
  for (const id of Object.keys(failures)) if (!listedIds.has(id)) delete failures[id]; // out of the window, hidden or gone
  const done = { written: 0, renamed: 0, failed: 0, quota: false };
  if (!dryRun) {
    const pathOf = (id: string, start: string) => at('data/runs', start.slice(0, 4), `${id}.json`);
    const write = (path: string, value: unknown) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(value) + '\n');
    };
    for (const { id, name } of plan.rename) {
      const run = runs.find((r) => r.id === id)!;
      write(pathOf(id, run.start), { ...run, name });
      done.renamed++;
    }
    for (const l of plan.download) {
      try {
        const result = (await cli((o) =>
          runCli(['call-tool', '--tool', 'downloadActivityFitFiles', '--arguments-json', JSON.stringify({ labelId: l.labelId, sportType: l.sportType })], o),
        )) as { isError?: unknown };
        if (result?.isError === true) {
          // The quota wording is unverified; the text is matched, never printed.
          if (/quota/i.test(texts(result).join(' '))) {
            done.quota = true;
            console.log('::warning::COROS download quota reached; the remaining runs are retried next hour');
            break;
          }
          throw new Error('download returned isError');
        }
        const bytes = fitBlob(result);
        if (!bytes) throw new Error('no FIT blob');
        const record = buildRun(parseFit(bytes), { id: l.id, name: l.name, sportCode: l.sportType, tz: TZ, zones, privacy });
        write(pathOf(l.id, record.start), record);
        delete failures[l.id];
        done.written++;
      } catch {
        failures[l.id] = now.toISOString(); // the reason is not kept: errors can quote response data
        done.failed++;
        if (!currentToken()) break; // refresh rejected: every later call would fail too; report turns the job red
      }
    }
    if (done.written || done.failed || existsSync(failuresPath)) write(failuresPath, failures);
  }
  writeFileSync(resultPath, JSON.stringify({ dryRun, ...done }));
  console.log(JSON.stringify({ dryRun, ...plan.counts, ...done }));
}

function git(args: string[], env: NodeJS.ProcessEnv = {}, secrets: string[] = []): string {
  try {
    return execFileSync('git', ['-C', at(), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  } catch (error) {
    const first = String((error as { stderr?: unknown }).stderr ?? '').trim().split('\n')[0]!.slice(0, 160);
    throw new Error(`git ${args[0]} failed: ${secrets.reduce((t, x) => t.split(x).join('***'), first)}`);
  }
}

const ok = (args: string[]) => {
  try {
    git(args);
    return true;
  } catch {
    return false;
  }
};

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

  // The list text holds start coordinates and place names: only counts are logged.
  async list() {
    const range = { startDate: yyyymmdd(new Date(Date.now() - 6 * 864e5), TZ), endDate: yyyymmdd(new Date(), TZ) };
    const result = await cli((o) => callTool('querySportRecords', { ...range, sportTypeCodes: RUN_CODES, limit: 50 }, o));
    const text = texts(result).join('\n');
    const listed = parseList(text);
    const total = blockCount(text);
    // A silent format change would sync nothing while staying green, until runs fall out of the 7-day window.
    if (listed.length !== total) throw new Error(`only ${listed.length} of ${total} listed runs could be read; has the COROS list format changed?`);
    writeFileSync(listPath, JSON.stringify(listed), { mode: 0o600 });
    log('listed', listed.length);
  },

  async process() {
    const flags = process.argv.slice(3);
    if (flags.some((f) => f !== '--dry-run')) throw new Error('usage: sync.ts process [--dry-run]');
    await processRuns(flags.includes('--dry-run'));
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

  // Keeps the schedule alive: GitHub disables scheduled workflows after 60 days without repo activity.
  async heartbeat() {
    const age = Date.now() / 1000 - Number(git(['log', '-1', '--format=%ct']).trim());
    if (age <= 50 * 86400) return log('heartbeat', 'not needed');
    mkdirSync(at('data'), { recursive: true });
    writeFileSync(at('data/heartbeat'), new Date().toISOString() + '\n');
    log('heartbeat', 'written');
  },

  async commit() {
    const bot = { name: 'github-actions[bot]', email: '41898282+github-actions[bot]@users.noreply.github.com' };
    const env = { GIT_AUTHOR_NAME: bot.name, GIT_AUTHOR_EMAIL: bot.email, GIT_COMMITTER_NAME: bot.name, GIT_COMMITTER_EMAIL: bot.email };
    git(['add', 'data']);
    const files = git(['diff', '--cached', '--name-only']).split('\n').filter(Boolean).length;
    const output = (changed: boolean) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
    if (!files) {
      output(false);
      return log('commit', 'no changes');
    }
    const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo, PUSH_URL } = process.env;
    let url = PUSH_URL ?? '';
    const secrets: string[] = [];
    if (!url) {
      if (!token || !repo) throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY (or PUSH_URL) must be set');
      // The token goes in an env-only auth header (as actions/checkout does), never in a URL, argv, reflog or .git/config.
      const header = Buffer.from(`x-access-token:${token}`).toString('base64');
      console.log(`::add-mask::${header}`);
      secrets.push(token, header);
      Object.assign(env, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader', GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${header}` });
      url = `https://github.com/${repo}.git`;
    }
    const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
    const base = git(['rev-parse', 'HEAD']).trim();
    git(['commit', '-q', '-m', `sync: ${files} data file(s)`], env);
    git(['fetch', '-q', url, branch], env, secrets);
    // Only a fast-forward upstream is rebased over. A rewritten one (e.g. a run removed from history) would bring the
    // removed commits back, so the job fails and the next hour starts from the new history.
    if (!ok(['merge-base', '--is-ancestor', base, 'FETCH_HEAD'])) throw new Error(`${branch} was rewritten upstream; not pushing over it`);
    git(['rebase', '-q', '--onto', 'FETCH_HEAD', base], env); // replays only the sync commit over a concurrent push
    git(['push', '-q', url, `HEAD:${branch}`], env, secrets);
    output(true);
    log('commit', `${files} file(s) pushed`);
  },

  // Runs last (always): fails the job after good runs were committed, so failures stay visible (R20).
  async report() {
    const result = readJson<{ failed?: number } | null>(resultPath, null);
    const problems = [
      !result && 'process did not finish',
      result && (result.failed ?? 0) > 0 && `${result.failed} run(s) failed and will be retried in 24 h`,
      !currentToken() && 'token file missing or invalid (refresh rejected?)',
    ].filter(Boolean);
    if (problems.length) throw new Error(problems.join('; '));
    log('report', 'ok');
  },
};

const cmd = commands[process.argv[2] ?? ''];
if (!cmd) {
  console.error(`usage: sync <${Object.keys(commands).join('|')}>`);
  process.exit(2);
}
await main(cmd);

import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

export type TokenSet = {
  access_token: string;
  refresh_token: string;
  expires_at_epoch: number;
  token_type?: string;
  scope?: string;
  client_id?: string;
};

export function parseToken(text: string | null): TokenSet | null {
  if (!text) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const t = value as Partial<TokenSet>;
  if (typeof t.access_token !== 'string' || !t.access_token) return null;
  if (typeof t.refresh_token !== 'string' || !t.refresh_token) return null;
  if (typeof t.expires_at_epoch !== 'number') return null;
  return t as TokenSet;
}

export function forceExpiry(text: string): string {
  return JSON.stringify({ ...JSON.parse(text), expires_at_epoch: 0 }, null, 2) + '\n';
}

export function maskLines(token: TokenSet): string[] {
  return [`::add-mask::${token.access_token}`, `::add-mask::${token.refresh_token}`];
}

export type SaveDeps = {
  tokenPath: string;
  statePath: string;
  setSecret: (value: string) => Promise<void>;
  write: (line: string) => void;
  sleep?: (ms: number) => Promise<void>;
  attempts?: number;
};

function readOrNull(path: string): string | null {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

// Saves the CLI's token file to the secret only when its refresh_token changed since the last save.
// Never saves a missing or invalid token: the CLI deletes the file when a refresh fails (cli.js:375).
export async function saveIfChanged(deps: SaveDeps): Promise<{ refreshed: boolean; saved: boolean }> {
  const text = readOrNull(deps.tokenPath);
  const token = parseToken(text);
  if (!text || !token) return { refreshed: false, saved: false };
  if (token.refresh_token === (readOrNull(deps.statePath) ?? '')) return { refreshed: false, saved: false };

  for (const line of maskLines(token)) deps.write(line);
  const attempts = deps.attempts ?? 3;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let i = 1; ; i++) {
    try {
      await deps.setSecret(text);
      break;
    } catch (error) {
      if (i >= attempts) throw new Error(`saving token failed after ${attempts} attempts`, { cause: error });
      deps.write(`save attempt ${i} failed; retrying`);
      await sleep(1000 * 2 ** (i - 1));
    }
  }
  writeFileSync(deps.statePath, token.refresh_token);
  return { refreshed: true, saved: true };
}

// Default setSecret: `gh secret set NAME` reads the value from stdin; GH_TOKEN must be the PAT.
export function ghSetSecret(name: string, repo: string): (value: string) => Promise<void> {
  return (value) =>
    new Promise((resolve, reject) => {
      const child = spawn('gh', ['secret', 'set', name, '--repo', repo], { stdio: ['pipe', 'ignore', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', (d) => (stderr += d));
      child.on('error', reject);
      child.stdin.on('error', () => {}); // EPIPE if gh exits early; 'close' decides the outcome
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`gh secret set exited ${code}: ${stderr.trim()}`))));
      child.stdin.end(value);
    });
}

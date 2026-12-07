// Shared by the local scripts: paths resolve from the repo root (or PORTFOLIO_ROOT in tests), never the shell's cwd,
// and .private/ files are read and written without ever echoing their contents.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = process.env.PORTFOLIO_ROOT ?? fileURLToPath(new URL('..', import.meta.url));
export const at = (...p: string[]) => join(ROOT, ...p);

export function readPrivate<T>(name: string, fallback?: T): T {
  const f = at('.private', name);
  if (!existsSync(f)) {
    if (fallback !== undefined) return fallback;
    throw new Error(`.private/${name} is missing; run scripts/zone.ts first`);
  }
  try {
    return JSON.parse(readFileSync(f, 'utf8')) as T;
  } catch {
    throw new Error(`.private/${name} is not valid JSON`); // the parser's message would quote the file
  }
}

export function writePrivate(name: string, text: string): void {
  mkdirSync(at('.private'), { recursive: true });
  chmodSync(at('.private'), 0o700);
  writeFileSync(at('.private', name), text, { mode: 0o600 });
  chmodSync(at('.private', name), 0o600);
}

// Runs a script body; prints only the error message (no stack, no cause) and exits 1.
export async function main(fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (error) {
    console.error(`error: ${(error as Error).message}`);
    process.exit(1);
  }
}

// Route privacy setting (D15), committed at the repo root. Missing file means hide; anything unknown fails closed.
export function routePrivacy(): 'hide' | 'full' {
  const f = at('privacy.json');
  if (!existsSync(f)) return 'hide';
  const routes = (JSON.parse(readFileSync(f, 'utf8')) as { routes?: unknown }).routes;
  if (routes === 'full') return 'full';
  if (routes === 'hidden') return 'hide';
  throw new Error('privacy.json "routes" must be "full" or "hidden"');
}

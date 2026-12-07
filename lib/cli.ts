import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export type RunOpts = { bin?: string; env?: NodeJS.ProcessEnv; timeoutMs?: number; maxBuffer?: number; redact?: string[] };

const DEFAULT_BIN = fileURLToPath(new URL('../node_modules/.bin/coros-mcp', import.meta.url));
const bin = (opts: RunOpts) => opts.bin ?? process.env.COROS_MCP_BIN ?? DEFAULT_BIN; // env override lets tests run scripts against a fake CLI

function redact(text: string, secrets: string[] = []): string {
  return secrets.filter(Boolean).reduce((out, s) => out.split(s).join('***'), text);
}

// Runs the pinned coros-mcp CLI with stdout captured (it prints whole tool results, which may hold GPS data).
export function runCli(args: string[], opts: RunOpts = {}): Promise<unknown> {
  const timeoutMs = opts.timeoutMs ?? 90_000;
  const maxBuffer = opts.maxBuffer ?? 32 * 1024 * 1024; // ponytail: whole output in memory; stream if FIT payloads outgrow this
  return new Promise((resolve, reject) => {
    execFile(bin(opts), args, { env: opts.env ?? process.env, timeout: timeoutMs, maxBuffer, encoding: 'utf8' }, (error, stdout, stderr) => {
      if (error) {
        const e = error as NodeJS.ErrnoException & { killed?: boolean; signal?: string | null };
        if (e.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return reject(new Error(`coros-mcp output exceeded maxBuffer (${maxBuffer} bytes)`));
        if (e.killed) return reject(new Error(`coros-mcp timed out after ${timeoutMs} ms`));
        // call-tool errors can echo response data, so only their first line (capped) is kept.
        const detail = args[0] === 'call-tool' ? String(stderr).trim().split('\n')[0].slice(0, 160) : String(stderr).trim();
        return reject(new Error(`coros-mcp ${args[0] ?? ''} failed (exit ${e.code}): ${redact(detail, opts.redact)}`));
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error(`coros-mcp ${args[0] ?? ''} printed non-JSON output (${stdout.length} chars)`));
      }
    });
  });
}

// The CLI exits 0 even when the tool reports isError, so check it here. The error text is not echoed: tool text can hold personal data.
export async function callTool(name: string, toolArgs: Record<string, unknown>, opts?: RunOpts): Promise<unknown> {
  const result = await runCli(['call-tool', '--tool', name, '--arguments-json', JSON.stringify(toolArgs)], opts);
  if ((result as { isError?: unknown } | null)?.isError === true) throw new Error(`COROS tool ${name} returned isError`);
  return result;
}

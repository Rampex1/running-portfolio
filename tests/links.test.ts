// M10 links: build the real site once into a temp dir and check that every root-relative href and src in every built
// HTML page (comments stripped) is under the base path and names a built file (a trailing / means index.html).
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const BASE = '/running-portfolio/';
let out = '';

before(() => {
  out = mkdtempSync(path.join(os.tmpdir(), 'links-'));
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: repo, encoding: 'utf8', timeout: 300_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
});

const files = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(out, f)).isFile());
// Start tags named `name` (or every tag, for '\w+') as attribute maps; a bare attribute has the value ''.
function tags(text: string, name: string): Record<string, string>[] {
  return [...text.matchAll(new RegExp(`<(${name})(\\s[^>]*)?>`, 'gi'))].map((m) =>
    Object.fromEntries([...(m[2] ?? '').matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((a) => [a[1]!.toLowerCase(), a[2] ?? a[3] ?? a[4] ?? ''])),
  );
}
// Why an internal URL fails: not under the base path, or not a built file. null when it resolves.
function problem(url: string): string | null {
  if (!url.startsWith(BASE)) return 'not under the base path';
  let rel = decodeURIComponent(url.slice(BASE.length).replace(/[?#].*$/, ''));
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  const f = path.join(out, rel);
  return existsSync(f) && statSync(f).isFile() ? null : `no built file ${rel}`;
}

// The Races page is gone at the user's request (2026-12-08).
test('the build has run pages to check, and no races page', () => {
  const html = files().filter((f) => f.endsWith('.html'));
  assert.ok(!html.includes(path.join('races', 'index.html')), 'races/index.html is still built');
  assert.ok(html.some((f) => f.startsWith(`runs${path.sep}`)), 'no runs/*/index.html');
});

test('every root-relative href and src in every built page is under the base path and resolves', () => {
  const failures: string[] = [];
  let checked = 0;
  for (const f of files().filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(path.join(out, f), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const urls = tags(html, '\\w+').flatMap((t) => [t.href, t.src]).filter((u): u is string => u !== undefined && u.startsWith('/'));
    for (const u of new Set(urls)) {
      checked++;
      const why = problem(u);
      if (why) failures.push(`${f}: ${u} (${why})`);
    }
  }
  assert.ok(checked > 0, 'no root-relative URLs found');
  assert.equal(failures.length, 0, `${failures.length} broken links, first 10:\n${failures.slice(0, 10).join('\n')}`);
});

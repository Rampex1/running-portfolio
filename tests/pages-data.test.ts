// Pages get data only through lib/site.ts (hidden runs removed there): no page reads data/ files itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const src = fileURLToPath(new URL('../src', import.meta.url));

test('src/** never reads files or data/ directly; it imports lib/site.ts instead', () => {
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(astro|ts|js|mjs)$/.test(f));
  assert.ok(files.length > 0);
  for (const f of files) {
    const text = readFileSync(path.join(src, f), 'utf8');
    assert.ok(!/readFileSync|readdirSync|node:fs|['"`][^'"`]*data\//.test(text), `${f} reads data directly`);
  }
});

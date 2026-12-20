// M7 site shell: build the real site once into a temp dir and check the HTML head, header/nav/footer, base-path links,
// no third-party URLs, the JS budget and font licences.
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
let html = '';

before(() => {
  out = mkdtempSync(path.join(os.tmpdir(), 'shell-'));
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: repo, encoding: 'utf8', timeout: 120_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
  html = readFileSync(path.join(out, 'index.html'), 'utf8');
});

const files = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(out, f)).isFile());

// Start tags named `name` (or every tag, for '\w+') as attribute maps; a bare attribute has the value ''.
function tags(text: string, name: string): Record<string, string>[] {
  return [...text.matchAll(new RegExp(`<(${name})(\\s[^>]*)?>`, 'gi'))].map((m) =>
    Object.fromEntries([...(m[2] ?? '').matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((a) => [a[1]!.toLowerCase(), a[2] ?? a[3] ?? a[4] ?? ''])),
  );
}
const element = (name: string) => html.match(new RegExp(`<${name}[\\s>][\\s\\S]*?</${name}>`, 'i'))?.[0];
const text = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

// An internal URL like /running-portfolio/runs/ must name a built file (a trailing / means index.html).
function assertResolves(url: string) {
  assert.ok(url.startsWith(BASE), `${url} does not start with ${BASE}`);
  let rel = decodeURIComponent(url.slice(BASE.length).replace(/[?#].*$/, ''));
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  const f = path.join(out, rel);
  assert.ok(existsSync(f) && statSync(f).isFile(), `${url} does not resolve to a built file (${rel})`);
}

test('<html> has lang="en" and a data-tz attribute', () => {
  const [h] = tags(html, 'html');
  assert.ok(h, 'no <html> tag');
  assert.equal(h.lang, 'en');
  assert.ok(h['data-tz'], 'no data-tz on <html>');
});

test('the page has a non-empty <title> and meta description', () => {
  assert.ok(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim(), 'empty or missing <title>');
  const d = tags(html, 'meta').find((m) => m.name === 'description');
  assert.ok(d?.content?.trim(), 'missing meta description');
});

test('there are two theme-color metas, for light and for dark', () => {
  const metas = tags(html, 'meta').filter((m) => m.name === 'theme-color');
  assert.equal(metas.length, 2);
  const media = metas.map((m) => (m.media ?? '').replace(/\s+/g, ''));
  assert.ok(media.includes('(prefers-color-scheme:light)'), `media: ${media}`);
  assert.ok(media.includes('(prefers-color-scheme:dark)'), `media: ${media}`);
  for (const m of metas) assert.ok(m.content, 'theme-color without content');
});

test('a <header> contains "David Zhou"', () => {
  const h = element('header');
  assert.ok(h, 'no <header>');
  assert.ok(text(h).includes('David Zhou'));
});

test('a <nav> exists and every link in it is under the base path and resolves', () => {
  const nav = element('nav');
  assert.ok(nav, 'no <nav>');
  const hrefs = tags(nav, 'a').map((a) => a.href).filter((h) => h !== undefined);
  assert.ok(hrefs.length > 0, 'the nav has no links');
  hrefs.forEach(assertResolves);
});

test('every root-relative href and src in the page is under the base path and resolves', () => {
  const urls = tags(html.replace(/<!--[\s\S]*?-->/g, ''), '\\w+').flatMap((t) => [t.href, t.src]).filter((u): u is string => u !== undefined && u.startsWith('/'));
  urls.forEach(assertResolves);
});

// The footer left every page at the user's request (2026-12-08); the build commit stays in the head for deploy checks.
test('there is no footer, and the head names the build commit', () => {
  assert.equal(element('footer'), undefined);
  assert.ok(tags(html, 'meta').some((t) => t.name === 'build' && /^[0-9a-f]{7,}$|^unknown$/.test(t.content ?? '')), 'no <meta name="build">');
});

// The streak (data-streak, data-ends) left Home at the user's request (2026-12-08).

test('an element carries data-ts', () => {
  assert.ok(tags(html, '\\w+').some((t) => 'data-ts' in t));
});

// One exception (user, 2026-12-08): /plan/ starts the plan workflow through api.github.com when he presses a button.
test('no built HTML, CSS or JS file references a third-party URL (but /plan/ may reach api.github.com)', () => {
  const bad: string[] = [];
  for (const f of files().filter((f) => /\.(html|css|js)$/.test(f))) {
    let body = readFileSync(path.join(out, f), 'utf8');
    if (f.endsWith('.html')) body = body.replace(/<!--[\s\S]*?-->/g, '');
    const allowed = path.normalize(f) === path.join('plan', 'index.html') ? ['rampex1.github.io', 'api.github.com'] : ['rampex1.github.io'];
    for (const [url, host] of body.matchAll(/https?:\/\/([^/\s"'`<>()\\]+)[^\s"'`<>()\\]*/g)) {
      if (!url.startsWith('http://www.w3.org/') && !allowed.includes(host!.toLowerCase())) bad.push(`${f}: ${url}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('the JavaScript loaded by Home totals at most 10 KiB', () => {
  const bytes = files().filter((f) => f.endsWith('.js') && html.includes(path.basename(f))).reduce((n, f) => n + statSync(path.join(out, f)).size, 0);
  assert.ok(bytes <= 10240, `${bytes} bytes of JS`);
});

test('every self-hosted font has a licence file beside it', () => {
  const all = files();
  for (const font of all.filter((f) => /\.woff2?$/.test(f))) {
    const dir = path.dirname(font);
    const licence = all.some((f) => path.dirname(f) === dir && /licen[cs]e|OFL/i.test(path.basename(f)));
    assert.ok(licence, `${font} has no licence file in ${dir}`);
  }
});

// ---- Review fixes (M7) ----
const inlineScripts = () => [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);

test('the client clock script ships on the page and rewrites the streak', () => {
  assert.ok(inlineScripts().some((s) => s.includes('data-streak')) || files().some((f) => f.endsWith('.js') && readFileSync(path.join(out, f), 'utf8').includes('data-streak')));
});

test('inline and external JavaScript together total at most 10 KiB', () => {
  const external = files().filter((f) => f.endsWith('.js') && html.includes(path.basename(f))).reduce((n, f) => n + statSync(path.join(out, f)).size, 0);
  const inline = inlineScripts().reduce((n, s) => n + Buffer.byteLength(s), 0);
  assert.ok(external + inline <= 10240, `${external + inline} bytes of JS`);
});

// M9: the records card moved to /prs. Race results only since 2026-12-08 (user): one races block; its records are
// cards since the same day (user), not a pr-table.
test('/prs has a races mode block with the record cards', () => {
  const prs = readFileSync(path.join(out, 'prs/index.html'), 'utf8');
  for (const mode of ['races']) {
    const start = prs.search(new RegExp(`<div\\b[^>]*\\bdata-mode="${mode}"`));
    assert.ok(start >= 0, `no <div data-mode="${mode}">`);
    const re = /<(\/?)div\b[^>]*>/gi;
    re.lastIndex = start;
    let depth = 0;
    let end = -1;
    for (let m = re.exec(prs); m && end < 0; m = re.exec(prs)) if ((depth += m[1] ? -1 : 1) === 0) end = re.lastIndex;
    assert.ok(end > 0, `unclosed <div data-mode="${mode}">`);
    assert.match(prs.slice(start, end), /\bclass="[^"]*\brecord-cards\b/, `no record cards in data-mode="${mode}"`);
  }
});

// ---- Redesign: one nav, a bottom tab bar on phones (≤ 5 tabs), every tab labelled in text ----
test('every built page has exactly one <nav> with 1–5 links, each with a text label', () => {
  for (const f of files().filter((f) => f.endsWith('.html'))) {
    const page = readFileSync(path.join(out, f), 'utf8');
    const navs = [...page.matchAll(/<nav\b[\s\S]*?<\/nav>/gi)].map((m) => m[0]);
    assert.equal(navs.length, 1, `${f}: ${navs.length} <nav> elements`);
    const links = [...navs[0]!.matchAll(/<a\b[\s\S]*?<\/a>/gi)].map((m) => m[0]);
    assert.ok(links.length >= 1 && links.length <= 5, `${f}: ${links.length} nav links`);
    for (const a of links) assert.ok(text(a).trim().length > 0, `${f}: a nav link without text: ${a}`);
  }
});

test('on Home the nav marks the Home tab with aria-current="page"', () => {
  const a = tags(element('nav')!, 'a').find((t) => t.href === BASE);
  assert.equal(a?.['aria-current'], 'page');
});

// Ledger redesign (2026-12-08, approved by the user): the face is Inter, was Archivo.
test('the Inter font is self-hosted under the base path', () => {
  const css = files().filter((f) => f.endsWith('.css')).map((f) => readFileSync(path.join(out, f), 'utf8')).join('\n') + html;
  assert.match(css, /@font-face\s*{[^}]*font-family:\s*["']?Inter/i);
  assert.ok(files().some((f) => /inter.*\.woff2$/i.test(f)), 'no Inter woff2 in the build');
});

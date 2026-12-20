// M8 Home page: build the real site once into a temp dir and check the Home markup contract against loadSite's numbers
// (bio, tiles, heatmap, weekly chart, PR strip, last-run card, JS budget). The build runs with TZ_HOME unset, so both
// sides use America/Toronto.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calendar } from '../lib/home.ts';
import { loadSite } from '../lib/site.ts';
import { day, time } from '../src/format.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const site = loadSite(repo, { tz: 'America/Toronto' });
let out = '';
let html = '', stats = '';

before(() => {
  out = mkdtempSync(path.join(os.tmpdir(), 'home-'));
  const env = { ...process.env };
  delete env.TZ_HOME;
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: repo, env, encoding: 'utf8', timeout: 120_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
  stats = readFileSync(path.join(out,'stats/index.html'),'utf8');
  html = readFileSync(path.join(out, 'index.html'), 'utf8');
});

const files = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(out, f)).isFile());
const text = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A number as a whole token: "724" does not match inside "1,724" or "7245".
const hasNumber = (s: string, n: string) => new RegExp(`(?<![\\d.,])${esc(n)}(?![\\d]|[.,]\\d)`).test(s);
// Start tags named `name` (or every tag, for '\w+') as attribute maps; a bare attribute has the value ''.
function tags(s: string, name: string): Record<string, string>[] {
  return [...s.matchAll(new RegExp(`<(${name})(\\s[^>]*)?>`, 'gi'))].map((m) =>
    Object.fromEntries([...(m[2] ?? '').matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((a) => [a[1]!.toLowerCase(), a[2] ?? a[3] ?? a[4] ?? ''])),
  );
}
// The whole element (start tag to its matching end tag) of the first <tag> whose start tag matches `attrs`.
function block(tag: string, attrs: RegExp, source = html): string | undefined {
  const start = [...source.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'gi'))].find((m) => attrs.test(m[0]));
  if (!start) return undefined;
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  re.lastIndex = start.index;
  let depth = 0;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return source.slice(start.index, m.index + m[0].length);
  }
  return undefined;
}
const classes = (...names: string[]) => new RegExp(`\\bclass="${names.map((n) => `(?=[^"]*\\b${n}\\b)`).join('')}[^"]*"`);
const titles = (s: string) => [...s.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => m[1]!);
// Each tile's text: from a class="tile…" start tag up to the next tile (the last one up to its </section>).
const tiles = (source = html) => {
  const starts = [...source.matchAll(/<\w+\b[^>]*\bclass="(?=[^"]*\btile\b)[^"]*"[^>]*>/g)].map((m) => m.index);
  return starts.map((s, i) => text(source.slice(s, starts[i + 1] ?? source.indexOf('</section>', s))));
};

// The bio line was dropped at the user's request (2026-12-08).

test('a tile shows the YTD kilometres rounded, with en-US grouping', () => {
  const n = Math.round(site.totals.ytd.distance_m / 1000).toLocaleString('en-US');
  assert.ok(tiles().some((t) => hasNumber(t, n) && /km/i.test(t)), `no tile with ${n} km`);
});

// Redesign (Race Bib): the hero bib is one season, so it counts this year's runs (it was the all-time count).
test("a tile shows this year's run count", () => {
  const n = site.totals.ytd.runs;
  assert.ok(tiles(stats).some((t) => (hasNumber(t, String(n)) || hasNumber(t, n.toLocaleString('en-US'))) && /run/i.test(t)), `no tile with ${n} runs`);
});

// The streak was dropped at the user's request (2026-12-08); the overview shows runs, hours and the next race.
test("a tile shows this year's hours running", () => {
  const n = Math.round(site.totals.ytd.moving_s / 3600).toLocaleString('en-US');
  assert.ok(tiles(stats).some((t) => hasNumber(t, n) && /hours/i.test(t)), `no tile with ${n} hours`);
});

test('the heatmap has one <title> per day in the calendar window, each with a year', () => {
  const fig = block('figure', classes('chart', 'heatmap'), stats);
  assert.ok(fig, 'no <figure class="chart heatmap">');
  const days = calendar(site.totals.byDay, site.today).weeks.flat().filter((d) => d !== null).length;
  const t = titles(fig);
  assert.equal(t.length, days);
  for (const s of t) assert.match(s, /\b\d{4}\b/, s);
});

test('the weekly chart has 52 <title> elements', () => {
  const fig = block('figure', classes('chart', 'weekly'), stats);
  assert.ok(fig, 'no <figure class="chart weekly">');
  assert.equal(titles(fig).length, 52);
  for (const t of titles(fig)) assert.match(t, /^Week of .+ · [\d,.]+ km$/);
  assert.doesNotMatch(fig, /avg4|avg-halo|4-wk|4-week/);
});

// Approved by the user 2026-12-08: only 1500 m, 5K, 10K and the half (was 1K, Mile, 5K, 10K, Half, Marathon).
const LABELS = ['1500 m', '5K', '10K', 'Half'];
const strip = () => {
  const ul = block('ul', classes('pr-strip'));
  assert.ok(ul, 'no <ul class="pr-strip">');
  return [...ul.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => text(m[1]!));
};

test('the PR strip lists 1500 m, 5K, 10K, Half in that order', () => {
  const items = strip();
  assert.equal(items.length, 4);
  items.forEach((t, i) => assert.match(t, new RegExp(`(^|\\W)${LABELS[i]}(\\W|$)`), `item ${i}: ${t}`));
});

// His PBs are race results (user, 2026-12-08: the 10K is 37:14 at Jean Drapeau, not the 37:09 GPS stretch).
test('the PR strip shows the races-only record time and its date for each distance', () => {
  for (const [i, k] of (['1500m', '5k', '10k', 'HM'] as const).entries()) {
    const pr = site.prs.races[k]!;
    assert.ok(strip()[i]!.includes(time(pr.time_s)), `${k}: ${strip()[i]}`);
    assert.ok(strip()[i]!.includes(day(pr.date)), `${k}: no ${day(pr.date)} in ${strip()[i]}`);
  }
});

test('data/overrides.json ignores the glitchy efforts', () => {
  const o = JSON.parse(readFileSync(path.join(repo, 'data/overrides.json'), 'utf8')) as { ignore_efforts?: unknown };
  assert.ok(Array.isArray(o.ignore_efforts) && o.ignore_efforts.length > 0, 'no ignore_efforts in data/overrides.json');
});

test('the page shows none of the ignored efforts (2:44, 2:47, 7:30:30)', () => {
  for (const t of ['2:44', '2:47', '7:30:30']) assert.ok(!new RegExp(`(?<![\\d:])${t}(?![\\d:])`).test(html), `page shows ${t}`);
});

const lastRun = () => {
  const card = block('section', /\b(id|aria-labelledby)="last-run"/);
  assert.ok(card, 'no last-run section');
  return card;
};

test('the last-run card has a data-ts time, a /km pace and a bpm heart rate', () => {
  assert.ok(site.lastRun, 'no runs in data/');
  const card = lastRun();
  assert.ok(tags(card, '\\w+').some((t) => 'data-ts' in t), 'no data-ts');
  assert.ok(card.includes('/km'), 'no /km');
  assert.ok(card.includes('bpm'), 'no bpm');
});

test('Home keeps route details and charts in Stats', () => {
  assert.doesNotMatch(lastRun(), /class="route"/);
  assert.doesNotMatch(html, /id="calendar"/);
});

test('inline and external JavaScript together total at most 20 KiB', () => {
  const external = files().filter((f) => f.endsWith('.js') && html.includes(path.basename(f))).reduce((n, f) => n + statSync(path.join(out, f)).size, 0);
  const inline = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].reduce((n, m) => n + Buffer.byteLength(m[1]!), 0);
  assert.ok(external + inline <= 20480, `${external + inline} bytes of JS`);
});

// ---- M10 ----

test('Home no longer has the races stopgap (no id="races")', () => {
  assert.ok(!tags(html, '\\w+').some((t) => t.id === 'races'));
});

test("the last-run card links to the last run's page", () => {
  assert.ok(site.lastRun, 'no runs in data/');
  const url = `/running-portfolio/runs/${site.lastRun.id}/`;
  assert.ok(tags(lastRun(), 'a').some((t) => t.href === url), `no <a href="${url}"> in the last-run section`);
});

// ---- M10 review fix: Home's last-run time is a date, never the start time of day ----
test('the last-run relative time carries the date only, not the start time', () => {
  const last = site.lastRun!;
  assert.ok(!html.includes(last.start), 'the start timestamp is published');
  assert.ok(html.includes(`data-ts="${last.start.slice(0, 10)}T12:00:00Z"`));
});

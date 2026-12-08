// M10 /races page: build the real site once into a temp dir and check the upcoming-race card, the race timeline (link,
// result, Official and PR badges per race, in site.races order) and the nav, against loadSite's numbers. The build runs
// with TZ_HOME unset, so both sides use America/Toronto.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseOverrides, type Overrides } from '../lib/overrides.ts';
import type { RunRecord } from '../lib/run.ts';
import { loadSite } from '../lib/site.ts';
import { day, time } from '../src/format.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const site = loadSite(repo, { tz: 'America/Toronto' });
const BASE = '/running-portfolio/';
const RACES_URL = `${BASE}races/`;
let out = '';
let races = '';
let css = '';

const files = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(out, f)).isFile());

before(() => {
  out = mkdtempSync(path.join(os.tmpdir(), 'races-'));
  const env = { ...process.env };
  delete env.TZ_HOME;
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: repo, env, encoding: 'utf8', timeout: 300_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
  const f = path.join(out, 'races/index.html');
  races = existsSync(f) ? readFileSync(f, 'utf8') : '';
  css = files()
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(path.join(out, f), 'utf8'))
    .join('\n');
});

const decode = (s: string) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (s: string) => decode(s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A time as a whole token: "4:22" does not match inside "14:22" or "4:22:10".
const hasTime = (s: string, t: string) => new RegExp(`(?<![\\d:])${esc(t)}(?![\\d:])`).test(s);
// Start tags named `name` (or every tag, for '\w+') as attribute maps; a bare attribute has the value ''.
function tags(s: string, name: string): Record<string, string>[] {
  return [...s.matchAll(new RegExp(`<(${name})(\\s[^>]*)?>`, 'gi'))].map((m) =>
    Object.fromEntries([...(m[2] ?? '').matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((a) => [a[1]!.toLowerCase(), a[2] ?? a[3] ?? a[4] ?? ''])),
  );
}
// Every whole element (start tag to its matching end tag) in `s` of a <tag> whose start tag matches `attrs`.
function blocks(s: string, tag: string, attrs: RegExp): string[] {
  const found: string[] = [];
  for (const start of s.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'gi'))) {
    if (!attrs.test(start[0])) continue;
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
    re.lastIndex = start.index;
    let depth = 0;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      depth += m[1] ? -1 : 1;
      if (depth === 0) {
        found.push(s.slice(start.index, m.index + m[0].length));
        break;
      }
    }
  }
  return found;
}
const block = (s: string, tag: string, attrs: RegExp) => blocks(s, tag, attrs)[0];
const classes = (...names: string[]) => new RegExp(`\\bclass="${names.map((n) => `(?=[^"]*\\b${n}\\b)`).join('')}[^"]*"`);
const element = (s: string, name: string) => s.match(new RegExp(`<${name}[\\s>][\\s\\S]*?</${name}>`, 'i'))?.[0];

// The contract's oracle: a race's local date, its official result (an override PR that day) and whether it set a
// races-mode PR (its own step, or that day's official step).
const localDate = (r: RunRecord) => r.start.slice(0, 10);
const official = (r: RunRecord) => site.overrides.prs?.find((p) => p.date === localDate(r));
const isPR = (r: RunRecord) =>
  Object.values(site.progression.races).some((steps) => steps!.some((s) => s.run_id === r.id || (s.source === 'official' && s.date === localDate(r))));
const runUrl = (id: string) => `${BASE}runs/${id}/`;

const page = () => {
  assert.ok(races, 'no races/index.html in the build');
  return races;
};
const timeline = () => {
  const ol = block(page(), 'ol', classes('races'));
  assert.ok(ol, 'no <ol class="races">');
  return ol;
};
const item = (id: string) => {
  const li = block(timeline(), 'li', new RegExp(`\\bdata-run="${esc(id)}"`));
  assert.ok(li, `no <li data-run="${id}">`);
  return li;
};
const badges = (s: string, label: string, ...cls: string[]) => blocks(s, 'span', classes('badge', ...cls)).filter((b) => text(b) === label).length;

// ---- data ----

// Any upcoming race may be entered (approved 2026-12-07): the file only has to be well-formed, so changing the race
// never breaks CI.
test('data/overrides.json, including any upcoming race, passes the overrides validator', () => {
  const o = parseOverrides(readFileSync(path.join(repo, 'data/overrides.json'), 'utf8'));
  if (o.upcoming) assert.match(o.upcoming.date, /^\d{4}-\d{2}-\d{2}$/);
});

test('data/overrides.json has the official Jean Drapeau 10k result (2234 s on 2026-04-18)', () => {
  const o = JSON.parse(readFileSync(path.join(repo, 'data/overrides.json'), 'utf8')) as Overrides;
  const p = o.prs?.find((x) => x.distance === '10k' && x.date === '2026-04-18');
  assert.deepEqual(p, { distance: '10k', time_s: 2234, date: '2026-04-18', event: 'Jean Drapeau 10k' });
});

// ---- upcoming card ----
// The card exists only while a race is set for today or later (approved 2026-12-07): with none set, the content tests
// skip and the card must be absent, so CI stays green after race day until the next race is entered.
const none = site.upcoming ? false : 'no upcoming race on or after today in data/overrides.json';

test('without an upcoming race there is no upcoming card', { skip: !none && 'an upcoming race is set' }, () => {
  assert.equal(block(page(), 'section', classes('card', 'upcoming')), undefined);
});

const upcoming = () => {
  assert.ok(site.upcoming, 'no upcoming race on or after today in data/overrides.json');
  const card = block(page(), 'section', classes('card', 'upcoming'));
  assert.ok(card, 'no <section class="card upcoming">');
  return { u: site.upcoming, card };
};

test('the upcoming card shows the race name', { skip: none }, () => {
  const { u, card } = upcoming();
  assert.ok(text(card).includes(u.name), `no "${u.name}" in ${text(card)}`);
});

test('the upcoming card shows the race date', { skip: none }, () => {
  const { u, card } = upcoming();
  assert.ok(text(card).includes(day(u.date)), `no "${day(u.date)}" in ${text(card)}`);
});

test('the upcoming card shows the goal time', { skip: none }, () => {
  const { u, card } = upcoming();
  assert.ok(u.goal_s, 'the upcoming race has no goal_s');
  assert.ok(hasTime(text(card), time(u.goal_s)), `no ${time(u.goal_s)} in ${text(card)}`);
});

test('the upcoming card has an element with data-countdown set to the race date', { skip: none }, () => {
  const { u, card } = upcoming();
  assert.ok(tags(card, '\\w+').some((t) => t['data-countdown'] === u.date), `no data-countdown="${u.date}"`);
});

test('the built CSS styles a passed race with :has([data-past])', () => {
  const inline = [...page().matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]!).join('\n');
  assert.ok((css + inline).replace(/\s+/g, '').includes(':has([data-past])'));
});

// ---- timeline ----

test('the timeline has one <li data-run> per race, in site.races order (newest first)', () => {
  assert.ok(site.races.length > 0, 'no races in data/');
  const ids = tags(timeline(), 'li').filter((t) => 'data-run' in t).map((t) => t['data-run']);
  assert.deepEqual(ids, site.races.map((r) => r.id));
});

test("each race links to its run page with the run's name", () => {
  for (const r of site.races) {
    const a = block(item(r.id), 'a', new RegExp(`\\bhref="${esc(runUrl(r.id))}"`));
    assert.ok(a, `${r.id}: no <a href="${runUrl(r.id)}">`);
    const name = r.name ?? 'Race';
    assert.ok(text(a).includes(name), `${r.id}: link text "${text(a)}" lacks "${name}"`);
  }
});

test("each race's run page exists in the build", () => {
  for (const r of site.races) {
    const f = path.join(out, 'runs', r.id, 'index.html');
    assert.ok(existsSync(f), `${runUrl(r.id)} was not built`);
  }
});

test('each race shows its official time when it has one, else its elapsed time', () => {
  for (const r of site.races) {
    const span = block(item(r.id), 'span', classes('result'));
    assert.ok(span, `${r.id}: no <span class="result">`);
    const p = official(r);
    assert.equal(text(span), time(p ? p.time_s : r.elapsed_s), r.id);
  }
});

test('a race has an "Official" badge exactly when its official result is used', () => {
  for (const r of site.races) assert.equal(badges(item(r.id), 'Official'), official(r) ? 1 : 0, r.id);
});

test('a race has a "PR" badge exactly when it is a step in the races-mode progression', () => {
  for (const r of site.races) assert.equal(badges(item(r.id), 'PR', 'pr'), isPR(r) ? 1 : 0, r.id);
});

test('the 2026-04-18 race shows the official 37:14 with Official and PR badges', () => {
  const r = site.races.find((x) => localDate(x) === '2026-04-18');
  assert.ok(r, 'no race on 2026-04-18');
  const li = item(r.id);
  assert.equal(text(block(li, 'span', classes('result')) ?? ''), '37:14');
  assert.equal(badges(li, 'Official'), 1);
  assert.equal(badges(li, 'PR', 'pr'), 1);
});

test('at least one race has no official result and shows its elapsed time without the badge', () => {
  const r = site.races.find((x) => !official(x));
  assert.ok(r, 'every race has an official result; the elapsed-time branch is untested');
  assert.equal(text(block(item(r.id), 'span', classes('result')) ?? ''), time(r.elapsed_s));
});

// ---- nav ----

test('on /races the nav links to /running-portfolio/races/ with aria-current="page"', () => {
  const nav = element(page(), 'nav');
  assert.ok(nav, 'no <nav>');
  const a = tags(nav, 'a').find((t) => t.href === RACES_URL);
  assert.ok(a, `no nav link to ${RACES_URL}`);
  assert.equal(a['aria-current'], 'page');
});

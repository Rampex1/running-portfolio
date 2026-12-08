// M11 /training page: build the real site once into a temp dir and check the monthly distance chart, the by-year
// table, the pace-at-heart-rate trend, the pace-band distribution, the nav, Home without its years stopgap and the JS
// budget, against loadSite and lib/training.ts. The build runs with TZ_HOME unset, so both sides use America/Toronto.
// lib/training.ts is loaded dynamically so that, before it exists, the tests that need it fail on the missing export and
// the rest still run.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSite } from '../lib/site.ts';
import { km, time } from '../src/format.ts';

type Training = typeof import('../lib/training.ts');
const training: Partial<Training> = await import('../lib/training.ts').catch((e: { code?: string }) => {
  if (e.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw e;
});
function need<K extends keyof Training>(k: K): Training[K] {
  assert.ok(training[k] !== undefined, `lib/training.ts does not export ${k}`);
  return training[k]!;
}

const repo = fileURLToPath(new URL('..', import.meta.url));
const site = loadSite(repo, { tz: 'America/Toronto' });
const BASE = '/running-portfolio/';
const TRAINING_URL = `${BASE}training/`;
let out = '';
let trainingPage = '';
let home = '';

const files = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(out, f)).isFile());

before(() => {
  out = mkdtempSync(path.join(os.tmpdir(), 'training-'));
  const env = { ...process.env };
  delete env.TZ_HOME;
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: repo, env, encoding: 'utf8', timeout: 300_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
  const f = path.join(out, 'training/index.html');
  trainingPage = existsSync(f) ? readFileSync(f, 'utf8') : '';
  home = readFileSync(path.join(out, 'index.html'), 'utf8');
});

const decode = (s: string) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (s: string) => decode(s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A time as a whole token: "4:22" does not match inside "14:22" or "4:22:10".
const hasTime = (s: string, t: string) => new RegExp(`(?<![\\d:])${esc(t)}(?![\\d:])`).test(s);
// A number as a whole token, optionally followed by a unit: "724" does not match inside "1,724" or "7245".
const hasNumber = (s: string, n: string, unit = '') => new RegExp(`(?<![\\d.,])${esc(n)}${esc(unit)}(?![\\d]|[.,]\\d)`).test(s);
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
const titles = (s: string) => [...s.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => decode(m[1]!));

// The page constants, computed the way the page does.
const DAY = 86_400_000;
const hmPace = () => {
  const hm = site.prs.races.HM;
  assert.ok(hm, 'no races-mode HM PR in data/');
  return hm.time_s / 21.0975;
};
const since = new Date(Date.parse(`${site.today}T00:00:00Z`) - 364 * DAY).toISOString().slice(0, 10);
const months = () => need('monthly')(site.totals.byMonth, site.today);
const trend = () => need('paceAtHr')(site.runs);
const bands = () => need('paceBands')(site.runs, hmPace(), since);

const page = () => {
  assert.ok(trainingPage, 'no training/index.html in the build');
  return trainingPage;
};
const figure = (cls: string) => {
  const fig = block(page(), 'figure', classes('chart', cls));
  assert.ok(fig, `no <figure class="chart ${cls}">`);
  return fig;
};

// ---- monthly distance ----

test('the monthly chart has one <title> per month from the first run to this month', () => {
  assert.equal(titles(figure('monthly')).length, months().length);
});

test("each monthly <title> shows that month's km, in month order", () => {
  const t = titles(figure('monthly'));
  months().forEach((m, i) => {
    const want = km(m.km * 1000);
    assert.ok(t[i] !== undefined && hasNumber(t[i], want, ' km'), `${m.month}: no "${want} km" in "${t[i]}"`);
  });
});

test('the last monthly <title> says "so far"', () => {
  const last = titles(figure('monthly')).at(-1);
  assert.ok(last?.includes('so far'), `last title: "${last}"`);
});

// ---- by year ----

const yearRows = () => {
  const table = block(page(), 'table', classes('years'));
  assert.ok(table, 'no <table class="years">');
  const tbody = block(table, 'tbody', /./);
  assert.ok(tbody, 'no <tbody> in the years table');
  return blocks(tbody, 'tr', /./);
};

test('the years table has one row per year, newest first', () => {
  const rows = yearRows();
  const first = rows.map((r) => text(r.match(/<(td|th)\b[^>]*>([\s\S]*?)<\/\1>/i)?.[2] ?? ''));
  assert.deepEqual(first, [...site.years].reverse());
});

test("each year row shows that year's km and run count", () => {
  const rows = yearRows();
  [...site.years].reverse().forEach((y, i) => {
    const s = site.totals.byYear[y]!;
    const row = text(rows[i] ?? '');
    assert.ok(hasNumber(row, km(s.distance_m)), `${y}: no ${km(s.distance_m)} km in "${row}"`);
    assert.ok(hasNumber(row, s.runs.toLocaleString('en-US')), `${y}: no ${s.runs} runs in "${row}"`);
  });
});

// ---- pace at heart rate ----

test('the pace-at-HR chart has one <title> per month in the trend', () => {
  assert.ok(trend().length > 0, 'no month qualifies for paceAtHr in data/');
  assert.equal(titles(figure('pace-hr')).length, trend().length);
});

test('each pace-at-HR <title> shows that month\'s pace per km, in month order', () => {
  const t = titles(figure('pace-hr'));
  trend().forEach((m, i) => {
    const want = time(m.pace_s);
    assert.ok(t[i] !== undefined && hasTime(t[i], want) && t[i].includes('/km'), `${m.month}: no "${want}" and "/km" in "${t[i]}"`);
  });
});

test("the pace-at-HR card's heading shows the first and the latest month's pace", () => {
  const fig = figure('pace-hr');
  const section = blocks(page(), 'section', /./)
    .filter((s) => s.includes(fig))
    .sort((a, b) => a.length - b.length)[0];
  assert.ok(section, 'the pace-at-HR chart is not inside a <section>');
  const h2 = element(section, 'h2');
  assert.ok(h2, 'no <h2> in the pace-at-HR card');
  const t = trend();
  for (const p of [t[0]!.pace_s, t.at(-1)!.pace_s]) assert.ok(hasTime(text(h2), time(p)), `no ${time(p)} in "${text(h2)}"`);
});

// ---- pace bands ----

const BANDS = ['race', 'tempo', 'easy'] as const;
const bandsCard = () => {
  const card = block(page(), 'section', classes('card', 'bands'));
  assert.ok(card, 'no <section class="card bands">');
  return card;
};
const band = (name: string) => {
  const div = block(bandsCard(), 'div', new RegExp(`\\bdata-band="${name}"`));
  assert.ok(div, `no <div data-band="${name}">`);
  return div;
};

test('the bands card has exactly three <div class="band">: race, tempo and easy', () => {
  const found = tags(bandsCard(), 'div')
    .filter((t) => (t.class ?? '').split(/\s+/).includes('band'))
    .map((t) => t['data-band']);
  assert.deepEqual([...found].sort(), [...BANDS].sort());
});

test('each band shows its hours since a year ago', () => {
  const b = bands();
  for (const k of BANDS) {
    const want = (b[k] / 3600).toFixed(0);
    assert.ok(hasNumber(text(band(k)), want, ' h'), `${k}: no "${want} h" in "${text(band(k))}"`);
  }
});

test('each band shows its share of the running time as a whole percent', () => {
  const b = bands();
  const total = b.race + b.tempo + b.easy;
  assert.ok(total > 0, 'no running time in the last year in data/');
  for (const k of BANDS) {
    const want = String(Math.round((100 * b[k]) / total));
    assert.ok(hasNumber(text(band(k)), want, ' %'), `${k}: no "${want} %" in "${text(band(k))}"`);
  }
});

test('the three band percentages on the page sum to 100 ± 1', () => {
  const pcts = BANDS.map((k) => {
    const m = text(band(k)).match(/(?<![\d.,])(\d+) %/);
    assert.ok(m, `${k}: no percentage`);
    return Number(m[1]);
  });
  const total = pcts.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 100) <= 1, `${pcts.join(' + ')} = ${total}`);
});

test('the bands card shows the race and tempo limits (HM pace + 5 s and + 35 s)', () => {
  const s = text(bandsCard());
  for (const p of [hmPace() + 5, hmPace() + 35]) assert.ok(hasTime(s, time(p)), `no ${time(p)} in "${s}"`);
});

// ---- nav, Home, JS ----

test('on /training the nav links to /running-portfolio/training/ with aria-current="page"', () => {
  const nav = element(page(), 'nav');
  assert.ok(nav, 'no <nav>');
  const a = tags(nav, 'a').find((t) => t.href === TRAINING_URL);
  assert.ok(a, `no nav link to ${TRAINING_URL}`);
  assert.equal(a['aria-current'], 'page');
});

test('Home no longer has the years stopgap (no id="years")', () => {
  assert.ok(!tags(home, '\\w+').some((t) => t.id === 'years'));
});

test('on /training inline and external JavaScript together total at most 20 KiB', () => {
  const external = files().filter((f) => f.endsWith('.js')).reduce((n, f) => n + statSync(path.join(out, f)).size, 0);
  const inline = [...page().matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].reduce((n, m) => n + Buffer.byteLength(m[1]!), 0);
  assert.ok(external + inline <= 20480, `${external + inline} bytes of JS`);
});

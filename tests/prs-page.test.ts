// M9 /prs page: build the real site once into a temp dir and check the /prs markup contract (one card per record,
// the predicted-times table) against loadSite's numbers, plus the nav link and the Home page losing its "All records"
// stopgap. Rewritten at the user's request (2026-12-08): record cards replace the PR table; each card's progression
// chart replaced its photo the same day. The build runs with TZ_HOME unset, so both sides use America/Toronto.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { predictedTimes } from '../lib/derive.ts';
import { DISTANCES as ALL, SHOWN, shown, type DistanceKey } from '../lib/distances.ts';
import { loadSite } from '../lib/site.ts';
import { day, pace, time } from '../src/format.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const site = loadSite(repo, { tz: 'America/Toronto' });
const PRS_URL = '/running-portfolio/prs/';
// Race results only (user, 2026-12-08): the all-efforts mode is gone.
const MODES = ['races'] as const;
// Approved by the user 2026-12-08: the page lists only the SHOWN distances (1500 m, 5K, 10K, half), was every distance.
const DISTANCES = ALL.filter((d) => SHOWN.includes(d.key));
const LABEL: Record<DistanceKey, string> = { '1500m': '1500 m', '1k': '1K', '1mi': 'Mile', '5k': '5K', '10k': '10K', HM: 'Half', M: 'Marathon' };
const SOURCE = { race: 'Race', official: 'Race', effort: 'GPS effort' } as const; // "Official" reads "Race" (user, 2026-12-08)
let out = '';
let prs = '';
let home = '';
let css = '';

const files = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(out, f)).isFile());

before(() => {
  out = mkdtempSync(path.join(os.tmpdir(), 'prs-'));
  const env = { ...process.env };
  delete env.TZ_HOME;
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: repo, env, encoding: 'utf8', timeout: 120_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
  prs = readFileSync(path.join(out, 'prs/index.html'), 'utf8');
  home = readFileSync(path.join(out, 'index.html'), 'utf8');
  css = files()
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(path.join(out, f), 'utf8'))
    .join('\n');
});

const text = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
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
const dist = (k: string) => new RegExp(`\\bdata-distance="${esc(k)}"`);
const element = (s: string, name: string) => s.match(new RegExp(`<${name}[\\s>][\\s\\S]*?</${name}>`, 'i'))?.[0];

const modeBlock = (mode: string) => {
  const b = blocks(prs, 'div', new RegExp(`\\bdata-mode="${mode}"`));
  assert.equal(b.length, 1, `<div data-mode="${mode}"> blocks: ${b.length}`);
  return b[0]!;
};
const prTable = (mode: string) => {
  const t = block(modeBlock(mode), 'div', classes('record-cards'));
  assert.ok(t, `no <div class="record-cards"> in ${mode}`);
  return t;
};
const prRow = (mode: string, k: string) => {
  const r = block(prTable(mode), 'article', dist(k));
  assert.ok(r, `no record card ${k} in ${mode}`);
  return r;
};
const eqTable = (mode: string) => {
  const t = block(modeBlock(mode), 'table', classes('equivalence'));
  assert.ok(t, `no <table class="equivalence"> in ${mode}`);
  return t;
};

// ---- race results only (user, 2026-12-08): no mode toggle ----

test('the page has no mode toggle and exactly one data-mode="races" block', () => {
  assert.ok(!/<input\b[^>]*type="radio"/i.test(prs), 'a radio toggle is still on the page');
  assert.ok(!/\bdata-mode="all"/.test(prs), 'an all-efforts block is still on the page');
  modeBlock('races');
});

// ---- record cards (2026-12-08: one card per record replaces the PR table) ----

for (const mode of MODES) {
  test(`${mode}: there is one record card per distance, in DISTANCES order`, () => {
    const keys = tags(prTable(mode), 'article').filter((t) => 'data-distance' in t).map((t) => t['data-distance']);
    assert.deepEqual(keys, DISTANCES.map((d) => d.key));
  });

  test(`${mode}: each record card's <h2> is the distance label`, () => {
    for (const d of DISTANCES) {
      const h = prRow(mode, d.key).match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i);
      assert.ok(h, `no <h2> in ${d.key}`);
      assert.equal(text(h[1]!), LABEL[d.key]);
    }
  });

  // 2026-12-08 (user): a progression chart replaces the photo, one evenly spaced point per record, oldest first.
  test(`${mode}: each record card has its progression chart, every record labelled in order, and no photo`, () => {
    for (const d of DISTANCES) {
      const steps = site.progression[mode][d.key];
      if (!steps?.length) continue;
      const card = prRow(mode, d.key);
      assert.equal(tags(card, 'img').length, 0, `${d.key}: still has a photo`);
      const fig = blocks(card, 'figure', /class="chart prog"/)[0];
      assert.ok(fig, `${d.key}: no progression chart`);
      assert.equal(tags(fig, 'figure')[0]!.role, 'img');
      const pts = [...fig.matchAll(/class="pt-time">([^<]*)</g)].map((m) => m[1]);
      assert.deepEqual(pts, steps.map((s) => time(s.time_s)), d.key);
      assert.equal((fig.match(/class="now"/g) ?? []).length, 1, `${d.key}: the current record is not marked once`);
    }
  });

  // 2026-12-08 (user): no "0:19 faster" on the cards, and no photo credits on the page.
  test(`${mode}: no record card says how much faster it was, and the page shows no photo credits`, () => {
    for (const d of DISTANCES) assert.ok(!/faster/.test(text(prRow(mode, d.key))), `${d.key}: says "faster"`);
    assert.ok(!/Photo credits?/i.test(text(prs)), 'the page still shows photo credits');
  });

  test(`${mode}: a row with a PR shows its time, pace /km and date`, () => {
    for (const d of DISTANCES) {
      const pr = site.prs[mode][d.key];
      if (!pr) continue;
      const t = text(prRow(mode, d.key));
      assert.ok(hasTime(t, time(pr.time_s)), `${d.key}: no ${time(pr.time_s)} in ${t}`);
      assert.match(t, new RegExp(`(?<![\\d:])${esc(pace(pr.time_s, d.m))}\\s*/km`), `${d.key}: no ${pace(pr.time_s, d.m)} /km`);
      assert.ok(t.includes(day(pr.date)), `${d.key}: no ${day(pr.date)}`);
    }
  });

  test(`${mode}: a row with a PR has a data-ts starting with the PR date`, () => {
    for (const d of DISTANCES) {
      const pr = site.prs[mode][d.key];
      if (!pr) continue;
      const ts = tags(prRow(mode, d.key), '\\w+').filter((t) => 'data-ts' in t);
      assert.ok(ts.length > 0, `${d.key}: no data-ts`);
      assert.ok(ts.every((t) => t['data-ts']!.startsWith(pr.date)), `${d.key}: ${ts.map((t) => t['data-ts'])} vs ${pr.date}`);
    }
  });

  test(`${mode}: a row with a PR has a badge naming its source (Time Trial for a time trial)`, () => {
    for (const d of DISTANCES) {
      const pr = site.prs[mode][d.key];
      if (!pr) continue;
      const b = block(prRow(mode, d.key), 'span', classes('badge'));
      assert.ok(b, `${d.key}: no <span class="badge">`);
      // 2026-12-08 (user): a time trial's badge says "Time Trial", not "Official".
      const event = site.overrides.prs?.find((p) => p.distance === d.key && p.date === pr.date && p.time_s === pr.time_s)?.event ?? '';
      assert.equal(text(b), /time trial/i.test(event) ? 'Time Trial' : SOURCE[pr.source], d.key);
    }
  });

  test(`${mode}: a row without a PR shows — and no data-ts`, () => {
    for (const d of DISTANCES) {
      if (site.prs[mode][d.key]) continue;
      const r = prRow(mode, d.key);
      assert.ok(text(r).includes('—'), `${d.key}: no —`);
      assert.ok(!tags(r, '\\w+').some((t) => 'data-ts' in t), `${d.key}: has data-ts`);
    }
  });
}

test('distances outside SHOWN (1K, Mile, Marathon) have no card or equivalence line', () => {
  for (const d of ALL.filter((x) => !SHOWN.includes(x.key))) assert.ok(!dist(d.key).test(prs), `${d.key} is on the page`);
});

// ---- no progression charts or step lists (user, 2026-12-08) ----

test('the page has no progression chart and no step list', () => {
  assert.ok(!/class="[^"]*\bprogression\b/.test(prs), 'a progression chart is still on the page');
  assert.ok(!/<details\b[^>]*class="[^"]*\bsteps\b/.test(prs), 'a step list is still on the page');
});

// ---- predicted times (equivalence) ----

for (const mode of MODES) {
  // 2026-12-08 (user): predictions come from his own fitted curve, not Riegel.
  const eq = () => predictedTimes(site.runs, site.overrides, site.progression[mode], SHOWN);

  test(`${mode}: the equivalence table has one row per distance with a PR, in DISTANCES order`, () => {
    const keys = tags(eqTable(mode), 'tr').filter((t) => 'data-distance' in t).map((t) => t['data-distance']);
    const by = eq().byDistance;
    assert.deepEqual(keys, DISTANCES.map((d) => d.key).filter((k) => by[k]));
  });

  test(`${mode}: each equivalence row's predicted cell is the predicted time, or —`, () => {
    for (const [k, v] of Object.entries(eq().byDistance)) {
      const r = block(eqTable(mode), 'tr', dist(k));
      assert.ok(r, `no equivalence row ${k}`);
      const cell = block(r, 'td', classes('predicted'));
      assert.ok(cell, `${k}: no <td class="predicted">`);
      assert.equal(text(cell), v!.predicted_s === null ? '—' : time(v!.predicted_s), k);
    }
  });

  // 2026-12-08 (user): the predicted times carry no Strongest / Weakest labels.
  test(`${mode}: no predicted-times row says "Strongest" or "Weakest"`, () => {
    const t = text(eqTable(mode));
    assert.ok(!/Strongest|Weakest/.test(t), t);
  });
}

// ---- whole page ----

test('the page shows none of the ignored efforts (2:44, 2:47, 7:30:30)', () => {
  for (const t of ['2:44', '2:47', '7:30:30']) assert.ok(!hasTime(prs, t), `page shows ${t}`);
});

test('inline and external JavaScript together total at most 20 KiB', () => {
  const external = files().filter((f) => f.endsWith('.js')).reduce((n, f) => n + statSync(path.join(out, f)).size, 0);
  const inline = [...prs.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].reduce((n, m) => n + Buffer.byteLength(m[1]!), 0);
  assert.ok(external + inline <= 20480, `${external + inline} bytes of JS`);
});

// ---- nav and Home ----

test('on /prs the nav links to /running-portfolio/prs/ with aria-current="page"', () => {
  const nav = element(prs, 'nav');
  assert.ok(nav, 'no <nav>');
  const a = tags(nav, 'a').find((t) => t.href === PRS_URL);
  assert.ok(a, `no nav link to ${PRS_URL}`);
  assert.equal(a['aria-current'], 'page');
});

test('on Home the nav links to /running-portfolio/prs/ without aria-current', () => {
  const nav = element(home, 'nav');
  assert.ok(nav, 'no <nav>');
  const a = tags(nav, 'a').find((t) => t.href === PRS_URL);
  assert.ok(a, `no nav link to ${PRS_URL}`);
  assert.ok(!('aria-current' in a), 'Home marks /prs as current');
});

test('Home no longer has the "All records" stopgap (no id="prs")', () => {
  assert.ok(!tags(home, '\\w+').some((t) => t.id === 'prs'));
});

test('Home links to /running-portfolio/prs/ from its main content', () => {
  const main = element(home, 'main');
  assert.ok(main, 'no <main>');
  assert.ok(tags(main, 'a').some((t) => t.href === PRS_URL), `no link to ${PRS_URL} in <main>`);
});

// ---- M9 review fixes ----
const cell = (row: string, cls: string) => text(row.match(new RegExp(`<td\\b[^>]*\\bclass="${cls}"[^>]*>([\\s\\S]*?)</td>`))?.[1] ?? '');

for (const mode of MODES) {
  test(`${mode}: each equivalence gap cell is actual minus predicted, as time and percent`, () => {
    const eq = predictedTimes(site.runs, site.overrides, site.progression[mode], SHOWN);
    for (const d of DISTANCES) {
      const e = eq.byDistance[d.key];
      if (!e) continue;
      const row = block(eqTable(mode), 'tr', dist(d.key))!;
      // 2026-12-08 (user): no sign; the gap is the time still to gain, never negative.
      const want = e.gap_s === null ? '—' : `${time(Math.max(0, -e.gap_s))} ${(Math.max(0, -e.gap_pct!) * 100).toFixed(1)} %`;
      assert.equal(cell(row, 'gap'), want, `${mode} ${d.key}`);
    }
  });

  test(`${mode}: an official PR shows its override event only when it has one`, () => {
    for (const d of DISTANCES) {
      const pr = site.prs[mode][d.key];
      if (pr?.source !== 'official') continue;
      const event = site.overrides.prs?.find((p) => p.distance === d.key && p.date === pr.date && p.time_s === pr.time_s)?.event;
      const row = prRow(mode, d.key);
      if (event) assert.ok(text(row).includes(event), `${d.key} row lacks "${event}"`);
      else assert.ok(!/class="event\b/.test(row), `${d.key} row shows an event it doesn't have`);
    }
  });
}

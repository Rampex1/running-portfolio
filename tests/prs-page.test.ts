// M9 /prs page: build the real site once into a temp dir and check the /prs markup contract (mode toggle, PR tables,
// progression charts, step lists, equivalence) for both modes against loadSite's numbers, plus the nav link and the
// Home page losing its "All records" stopgap. The build runs with TZ_HOME unset, so both sides use America/Toronto.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { equivalence } from '../lib/derive.ts';
import { DISTANCES, type DistanceKey } from '../lib/distances.ts';
import { loadSite } from '../lib/site.ts';
import { day, delta, pace, pct, time } from '../src/format.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const site = loadSite(repo, { tz: 'America/Toronto' });
const PRS_URL = '/running-portfolio/prs/';
const MODES = ['all', 'races'] as const;
const LABEL: Record<DistanceKey, string> = { '1500m': '1500 m', '1k': '1K', '1mi': 'Mile', '5k': '5K', '10k': '10K', HM: 'Half', M: 'Marathon' };
const SOURCE = { race: 'Race', official: 'Official', effort: 'GPS effort' } as const;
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
const titles = (s: string) => [...s.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => m[1]!);
const element = (s: string, name: string) => s.match(new RegExp(`<${name}[\\s>][\\s\\S]*?</${name}>`, 'i'))?.[0];
const stepKeys = (mode: (typeof MODES)[number]) => DISTANCES.map((d) => d.key).filter((k) => (site.progression[mode][k]?.length ?? 0) > 0);

const modeBlock = (mode: string) => {
  const b = blocks(prs, 'div', new RegExp(`\\bdata-mode="${mode}"`));
  assert.equal(b.length, 1, `<div data-mode="${mode}"> blocks: ${b.length}`);
  return b[0]!;
};
const prTable = (mode: string) => {
  const t = block(modeBlock(mode), 'table', classes('pr-table'));
  assert.ok(t, `no <table class="pr-table"> in ${mode}`);
  return t;
};
const prRow = (mode: string, k: string) => {
  const r = block(prTable(mode), 'tr', dist(k));
  assert.ok(r, `no pr-table row ${k} in ${mode}`);
  return r;
};
const eqTable = (mode: string) => {
  const t = block(modeBlock(mode), 'table', classes('equivalence'));
  assert.ok(t, `no <table class="equivalence"> in ${mode}`);
  return t;
};

// ---- toggle ----

test('the "All efforts" radio (#mode-all, name mode) is checked by default', () => {
  const i = tags(prs, 'input').find((t) => t.id === 'mode-all');
  assert.ok(i, 'no #mode-all');
  assert.equal(i.type, 'radio');
  assert.equal(i.name, 'mode');
  assert.ok('checked' in i, '#mode-all is not checked');
});

test('the "Races only" radio (#mode-races, name mode) is not checked', () => {
  const i = tags(prs, 'input').find((t) => t.id === 'mode-races');
  assert.ok(i, 'no #mode-races');
  assert.equal(i.type, 'radio');
  assert.equal(i.name, 'mode');
  assert.ok(!('checked' in i), '#mode-races is checked');
});

test('each radio has a <label for> reading "All efforts" and "Races only"', () => {
  for (const [id, label] of [['mode-all', 'All efforts'], ['mode-races', 'Races only']] as const) {
    const l = block(prs, 'label', new RegExp(`\\bfor="${id}"`));
    assert.ok(l, `no <label for="${id}">`);
    assert.equal(text(l), label);
  }
});

test('the HTML has exactly one data-mode="all" and one data-mode="races" <div>', () => {
  for (const m of MODES) modeBlock(m);
});

test('the built CSS switches modes with :has(#mode-races:checked)', () => {
  const inline = [...prs.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]!).join('\n');
  assert.ok((css + inline).replace(/\s+/g, '').includes(':has(#mode-races:checked)'));
});

// ---- PR table ----

for (const mode of MODES) {
  test(`${mode}: the pr-table has one row per distance, in DISTANCES order`, () => {
    const keys = tags(prTable(mode), 'tr').filter((t) => 'data-distance' in t).map((t) => t['data-distance']);
    assert.deepEqual(keys, DISTANCES.map((d) => d.key));
  });

  test(`${mode}: each pr-table row's <th> is the distance label`, () => {
    for (const d of DISTANCES) {
      const th = prRow(mode, d.key).match(/<th\b[^>]*>([\s\S]*?)<\/th>/i);
      assert.ok(th, `no <th> in ${d.key}`);
      assert.equal(text(th[1]!), LABEL[d.key]);
    }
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

  test(`${mode}: a row with a PR has a badge naming its source`, () => {
    for (const d of DISTANCES) {
      const pr = site.prs[mode][d.key];
      if (!pr) continue;
      const b = block(prRow(mode, d.key), 'span', classes('badge'));
      assert.ok(b, `${d.key}: no <span class="badge">`);
      assert.equal(text(b), SOURCE[pr.source], d.key);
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

test('races: the 1k row shows — (no race or official 1k on today’s data)', () => {
  assert.equal(site.prs.races['1k'], undefined, 'data now has a races-mode 1k PR; pick another row');
  assert.ok(site.prs.all['1k'], 'data has no all-efforts 1k PR; pick another row');
  const r = text(prRow('races', '1k'));
  assert.ok(r.includes('—'), r);
  assert.ok(!hasTime(r, time(site.prs.all['1k'].time_s)), `races 1k shows the all-efforts time: ${r}`);
});

// ---- progression charts ----

for (const mode of MODES) {
  test(`${mode}: one progression chart per distance with steps, none for the others`, () => {
    const figs = tags(modeBlock(mode), 'figure').filter((t) => /\bprogression\b/.test(t.class ?? '') && /\bchart\b/.test(t.class ?? ''));
    assert.deepEqual(figs.map((f) => f['data-distance']).sort(), stepKeys(mode).sort());
  });

  test(`${mode}: each progression chart has one <title> per step, showing its time`, () => {
    for (const k of stepKeys(mode)) {
      const fig = block(modeBlock(mode), 'figure', dist(k));
      assert.ok(fig, `no progression chart for ${k}`);
      const steps = site.progression[mode][k]!;
      const t = titles(fig);
      assert.equal(t.length, steps.length, k);
      steps.forEach((s, i) => assert.ok(hasTime(t[i]!, time(s.time_s)), `${k} step ${i}: no ${time(s.time_s)} in ${t[i]}`));
    }
  });

  test(`${mode}: each progression <title> after the first shows the step's delta`, () => {
    for (const k of stepKeys(mode)) {
      const fig = block(modeBlock(mode), 'figure', dist(k));
      assert.ok(fig, `no progression chart for ${k}`);
      const t = titles(fig);
      site.progression[mode][k]!.forEach((s, i) => {
        if (i > 0) assert.ok(t[i]?.includes(delta(s.delta_s)), `${k} step ${i}: no ${delta(s.delta_s)} in ${t[i]}`);
      });
    }
  });
}

// ---- step lists ----

for (const mode of MODES) {
  test(`${mode}: one <details class="steps"> per distance with steps`, () => {
    const d = tags(modeBlock(mode), 'details').filter((t) => /\bsteps\b/.test(t.class ?? ''));
    assert.deepEqual(d.map((x) => x['data-distance']).sort(), stepKeys(mode).sort());
  });

  test(`${mode}: each step list row's delta cell shows the step's delta, in step order`, () => {
    for (const k of stepKeys(mode)) {
      const det = block(modeBlock(mode), 'details', dist(k));
      assert.ok(det, `no step list for ${k}`);
      const tbody = block(det, 'tbody', /./);
      assert.ok(tbody, `${k}: no <tbody>`);
      const rows = blocks(tbody, 'tr', /./);
      const steps = site.progression[mode][k]!;
      assert.equal(rows.length, steps.length, k);
      rows.forEach((r, i) => {
        const cell = block(r, 'td', classes('delta'));
        assert.ok(cell, `${k} row ${i}: no <td class="delta">`);
        if (i === 0) assert.ok(['', 'first'].includes(text(cell)), `${k} first: ${text(cell)}`);
        else assert.equal(text(cell), delta(steps[i]!.delta_s), `${k} row ${i}`);
      });
    }
  });
}

// ---- equivalence ----

for (const mode of MODES) {
  const eq = () => equivalence(site.prs[mode]);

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

  test(`${mode}: only the strongest row says "Strongest" and only the weakest says "Weakest"`, () => {
    const { byDistance, strongest, weakest } = eq();
    for (const k of Object.keys(byDistance)) {
      const r = text(block(eqTable(mode), 'tr', dist(k)) ?? '');
      assert.equal(r.includes('Strongest'), k === strongest, `${k}: ${r}`);
      assert.equal(r.includes('Weakest'), k === weakest, `${k}: ${r}`);
    }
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
    const eq = equivalence(site.prs[mode]);
    for (const d of DISTANCES) {
      const e = eq.byDistance[d.key];
      if (!e) continue;
      const row = block(eqTable(mode), 'tr', dist(d.key))!;
      const want = e.gap_s === null ? '—' : `${delta(-e.gap_s)} ${pct(-e.gap_pct!)}`;
      assert.equal(cell(row, 'gap'), want, `${mode} ${d.key}`);
    }
    if (eq.strongest) assert.ok(cell(block(eqTable(mode), 'tr', dist(eq.strongest))!, 'gap').startsWith('−'), 'the strongest distance beats its prediction');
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

test('an older official result names its event in the 1500 m step list', () => {
  const list = block(modeBlock('all'), 'details', dist('1500m'));
  assert.ok(list && text(list).includes('Interfaculty meet'));
});

// ---- M10 ----

for (const mode of MODES) {
  test(`${mode}: each step list row from a run links to that run's page`, () => {
    for (const k of stepKeys(mode)) {
      const det = block(modeBlock(mode), 'details', dist(k));
      assert.ok(det, `no step list for ${k}`);
      const rows = blocks(block(det, 'tbody', /./) ?? '', 'tr', /./);
      const steps = site.progression[mode][k]!;
      assert.equal(rows.length, steps.length, k);
      steps.forEach((s, i) => {
        if (s.run_id === null) return;
        const url = `/running-portfolio/runs/${s.run_id}/`;
        assert.ok(tags(rows[i]!, 'a').some((t) => t.href === url), `${mode} ${k} row ${i}: no <a href="${url}">`);
      });
    }
  });
}

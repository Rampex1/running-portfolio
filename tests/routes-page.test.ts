// M12 /routes: build the real site once into a temp dir and check /routes/ (the newest year plus the place pictures)
// and /routes/<YYYY>/ (every other year): the route grid per month, the month headings, the bib, the year links,
// the nav, the page size and the JS budget, against loadSite plus lib/routes.ts. The build runs with TZ_HOME unset, so
// both sides use America/Toronto. Coordinates and polylines are never printed.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RunRecord } from '../lib/run.ts';
import { byMonth, hasRoute, places } from '../lib/routes.ts';
import { loadSite } from '../lib/site.ts';
import { day, km } from '../src/format.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const site = loadSite(repo, { tz: 'America/Toronto' });
const BASE = '/running-portfolio/';
const ROUTES_URL = `${BASE}routes/`;
let out = '';

const files = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(out, f)).isFile());

before(() => {
  out = mkdtempSync(path.join(os.tmpdir(), 'routes-'));
  const env = { ...process.env };
  delete env.TZ_HOME;
  const r = spawnSync(path.join(repo, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: repo, env, encoding: 'utf8', timeout: 300_000 });
  assert.equal(r.status, 0, `astro build failed:\n${r.stdout}\n${r.stderr}`);
});

const decode = (s: string) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (s: string) => decode(s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A number as a whole token: "12" does not match inside "112", "12.5" or "1,234".
const hasNum = (s: string, n: string) => new RegExp(`(?<![\\d.,])${esc(n)}(?![\\d]|[.,]\\d)`).test(s);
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
const jsBytes = (html: string) => {
  const external = files().filter((f) => f.endsWith('.js') && html.includes(path.basename(f))).reduce((n, f) => n + statSync(path.join(out, f)).size, 0);
  const inline = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].reduce((n, m) => n + Buffer.byteLength(m[1]!), 0);
  return external + inline;
};

// The contract's oracle.
const NEWEST = site.runs[0]?.start.slice(0, 4) ?? '';
const PAST = site.years.filter((y) => y !== NEWEST);
const urlOf = (year: string) => (year === NEWEST ? ROUTES_URL : `${ROUTES_URL}${year}/`);
const runUrl = (id: string) => `${BASE}runs/${id}/`;
const routed = (year: string): RunRecord[] => site.runs.filter((r) => r.start.slice(0, 4) === year && hasRoute(r));
const monthsOf = (year: string) => byMonth(routed(year));
// A built URL under BASE as a file in the build.
const fileOf = (url: string) => path.join(out, url.slice(BASE.length), 'index.html');

const read = (year: string) => {
  const f = fileOf(urlOf(year));
  assert.ok(existsSync(f), `${urlOf(year)} was not built`);
  return readFileSync(f, 'utf8');
};
const grids = (html: string) => {
  const ols = blocks(html, 'ol', classes('route-grid'));
  assert.ok(ols.length > 0, 'no <ol class="route-grid">');
  return ols;
};
const item = (html: string, id: string) => {
  const li = grids(html)
    .map((ol) => block(ol, 'li', new RegExp(`\\bdata-run="${esc(id)}"`)))
    .find(Boolean);
  assert.ok(li, `no <li data-run="${id}">`);
  return li;
};

test('data/ has at least one run with a route', () => {
  assert.ok(NEWEST, 'no runs in data/');
  assert.ok(site.runs.some(hasRoute), 'no run with a route in data/');
});

// ---- which pages exist ----

test('/routes/ is built', () => {
  assert.ok(existsSync(fileOf(ROUTES_URL)), 'routes/index.html was not built');
});

test('there is a /routes/<YYYY>/ page for every year but the newest', () => {
  for (const y of PAST) assert.ok(existsSync(fileOf(`${ROUTES_URL}${y}/`)), `routes/${y}/index.html was not built`);
});

test('there is no /routes/<newest year>/ page', () => {
  assert.ok(!existsSync(path.join(out, 'routes', NEWEST)), `routes/${NEWEST}/ was built`);
});

// ---- per year: /routes/ for the newest year, /routes/<YYYY>/ for the rest ----

for (const year of [NEWEST, ...PAST]) {
  const label = year === NEWEST ? `/routes/ (${year})` : `/routes/${year}/`;

  test(`${label}: one <li data-run> per run with a route that year, in site.runs order`, () => {
    const html = read(year);
    const got = grids(html).flatMap((ol) => tags(ol, 'li').filter((t) => 'data-run' in t).map((t) => t['data-run']));
    assert.deepEqual(got, routed(year).map((r) => r.id));
  });

  test(`${label}: each grid item links to its run page`, () => {
    const html = read(year);
    for (const r of routed(year)) assert.ok(tags(item(html, r.id), 'a').some((a) => a.href === runUrl(r.id)), `${r.id}: no <a href="${runUrl(r.id)}">`);
  });

  test(`${label}: each grid item holds one <svg class="route"> with a <path>`, () => {
    const html = read(year);
    for (const r of routed(year)) {
      const svgs = blocks(item(html, r.id), 'svg', classes('route'));
      assert.equal(svgs.length, 1, `${r.id}: ${svgs.length} <svg class="route">`);
      assert.ok(tags(svgs[0]!, 'path').length > 0, `${r.id}: the svg has no <path>`);
    }
  });

  test(`${label}: each grid item shows the run's date and distance to 1 decimal`, () => {
    const html = read(year);
    for (const r of routed(year)) {
      const t = text(item(html, r.id));
      assert.ok(t.includes(day(r.start)), `${r.id}: no ${day(r.start)} in "${t}"`);
      assert.ok(hasNum(t, km(r.distance_m, 1)), `${r.id}: no ${km(r.distance_m, 1)} in "${t}"`);
    }
  });

  test(`${label}: an <h2> per month, in order, each with that month's run count`, () => {
    const h2s = blocks(read(year), 'h2', /./).map(text);
    let i = 0;
    for (const g of monthsOf(year)) {
      const n = g.runs.length;
      const re = new RegExp(`(?<![\\d.,])${n} runs?\\b`);
      while (i < h2s.length && !re.test(h2s[i]!)) i++;
      assert.ok(i < h2s.length, `${g.month}: no <h2> with "${n} run${n === 1 ? '' : 's'}" in order; h2s: ${JSON.stringify(h2s)}`);
      i++;
    }
  });

  test(`${label}: the bib shows the run count, total km and longest run that year`, () => {
    const bib = block(read(year), 'section', classes('bib'));
    assert.ok(bib, 'no <section class="bib">');
    const t = text(bib);
    const runs = routed(year);
    assert.ok(hasNum(t, String(runs.length)), `no run count ${runs.length} in "${t}"`);
    const total = km(runs.reduce((n, r) => n + r.distance_m, 0), 0);
    assert.ok(hasNum(t, total), `no total ${total} in "${t}"`);
    if (runs.length) {
      const longest = km(Math.max(...runs.map((r) => r.distance_m)), 1);
      assert.ok(hasNum(t, longest), `no longest ${longest} in "${t}"`);
    }
  });

  test(`${label}: the years list links every year (newest to /routes/) and marks this one aria-current="page"`, () => {
    const ul = block(read(year), 'ul', classes('years'));
    assert.ok(ul, 'no <ul class="years">');
    const links = tags(ul, 'a');
    assert.deepEqual(links.map((a) => a.href).sort(), site.years.map(urlOf).sort());
    assert.deepEqual(
      links.filter((a) => a['aria-current'] === 'page').map((a) => a.href),
      [urlOf(year)],
    );
  });

  test(`${label}: every year link resolves to a built index.html`, () => {
    const ul = block(read(year), 'ul', classes('years')) ?? '';
    for (const a of tags(ul, 'a')) assert.ok(a.href?.startsWith(BASE) && existsSync(fileOf(a.href)), `${a.href} was not built`);
  });

  test(`${label}: the one <nav> marks /stats/ current and Home not`, () => {
    const navs = blocks(read(year), 'nav', /./);
    assert.equal(navs.length, 1, `${navs.length} <nav> elements`);
    const links = tags(navs[0]!, 'a');
    const routes = links.find((a) => a.href === BASE + 'stats/');
    assert.ok(routes, `no nav link to ${ROUTES_URL}`);
    assert.equal(routes['aria-current'], 'page');
    const home = links.find((a) => a.href === BASE);
    assert.ok(home, 'no nav link to Home');
    assert.ok(!('aria-current' in home), 'the nav marks Home as current');
  });

  test(`${label}: the HTML is under 1,000,000 bytes`, () => {
    const n = Buffer.byteLength(read(year));
    assert.ok(n < 1_000_000, `${n} bytes`);
  });

  test(`${label}: inline and external JavaScript together total at most 20 KiB`, () => {
    const n = jsBytes(read(year));
    assert.ok(n <= 20480, `${n} bytes of JS`);
  });
}

// ---- places: /routes/ only ----

const placed = places(site.runs);
const figures = () => blocks(read(NEWEST), 'figure', classes('place'));

test('/routes/ has one <figure class="place" role="img"> with an aria-label per place, in order', () => {
  const figs = figures();
  assert.equal(figs.length, placed.places.length);
  for (const f of figs) {
    const t = tags(f, 'figure')[0]!;
    assert.equal(t.role, 'img');
    assert.ok(t['aria-label']?.trim(), 'a place figure has no aria-label');
  }
});

test("/routes/: each place figure's <svg> has one <path> per run and shows the place label", () => {
  const figs = figures();
  placed.places.forEach((p, i) => {
    const f = figs[i];
    assert.ok(f, `no figure for place ${i}`);
    const svg = block(f, 'svg', /./);
    assert.ok(svg, `place ${i}: no <svg>`);
    assert.equal(tags(svg, 'path').length, p.runs.length, `place ${i}`);
    assert.ok(text(f).includes(p.label), `place ${i}: no "${p.label}" in "${text(f)}"`);
  });
});

test('/routes/ says how many runs are elsewhere when there are any', { skip: placed.elsewhere === 0 && 'no runs elsewhere in data/' }, () => {
  const e = placed.elsewhere;
  assert.ok(text(read(NEWEST)).includes(`${e} run${e === 1 ? '' : 's'} elsewhere`), `no "${e} run(s) elsewhere"`);
});

test('/routes/<YYYY>/ pages have no place figures', () => {
  for (const y of PAST) assert.equal(blocks(read(y), 'figure', classes('place')).length, 0, `/routes/${y}/`);
});

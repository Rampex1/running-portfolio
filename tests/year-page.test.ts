// M13 /year/<YYYY>/: build the real site once into a temp dir and check every year-in-review page (title, bib,
// highlights, records, races, year switcher, size), the links to it from /training/, and the JS budget, against loadSite
// plus lib/derive.ts yearInReview. The build runs with TZ_HOME unset, so both sides use America/Toronto. Coordinates and
// polylines are never printed.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { yearInReview } from '../lib/derive.ts';
import { DISTANCES, SHOWN } from '../lib/distances.ts';
import { loadSite } from '../lib/site.ts';
import { km, time } from '../src/format.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const site = loadSite(repo, { tz: 'America/Toronto' });
const BASE = '/running-portfolio/';
let out = '';

const files = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(out, f)).isFile());

before(() => {
  out = mkdtempSync(path.join(os.tmpdir(), 'year-'));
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

// The contract's oracle.
const THIS_YEAR = site.today.slice(0, 4);
const yearUrl = (year: string) => `${BASE}year/${year}/`;
const runUrl = (id: string) => `${BASE}runs/${id}/`;
// A built URL under BASE as a file in the build.
const fileOf = (url: string) => path.join(out, url.slice(BASE.length), 'index.html');
const resolves = (href: string | undefined) => !!href?.startsWith(BASE) && existsSync(fileOf(href));
// 'YYYY-MM' as "July 2025".
const monthName = (ym: string) => `${new Date(`${ym}-15T12:00:00Z`).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })} ${ym.slice(0, 4)}`;

const read = (year: string) => {
  const f = fileOf(yearUrl(year));
  assert.ok(existsSync(f), `${yearUrl(year)} was not built`);
  return readFileSync(f, 'utf8');
};
const section = (html: string, ...names: string[]) => {
  const s = block(html, 'section', classes(...names));
  assert.ok(s, `no <section class="${names.join(' ')}">`);
  return s;
};

test('data/ has at least one year with a run', () => {
  assert.ok(site.years.length > 0, 'no runs in data/');
});

// ---- which pages exist ----

test('there is a /year/<YYYY>/ page for every year in site.years', () => {
  for (const y of site.years) assert.ok(existsSync(fileOf(yearUrl(y))), `year/${y}/index.html was not built`);
});

test('there is no /year/ page for the year before the first nor the year after today', () => {
  const before = String(Number(site.years[0]) - 1);
  const after = String(Number(THIS_YEAR) + 1);
  assert.ok(!existsSync(path.join(out, 'year', before, 'index.html')), `year/${before}/index.html was built`);
  assert.ok(!existsSync(path.join(out, 'year', after, 'index.html')), `year/${after}/index.html was built`);
});

// ---- per year ----

for (const year of site.years) {
  const label = `/year/${year}/`;
  const y = yearInReview(site.runs, site.overrides, year, 'races'); // race results only (user, 2026-12-08)

  test(`${label}: the <h1 class="page-title"> says ${year === THIS_YEAR ? '"so far"' : '"in review" and not "so far"'}`, () => {
    const h1 = block(read(year), 'h1', classes('page-title'));
    assert.ok(h1, 'no <h1 class="page-title">');
    const t = text(h1);
    if (year === THIS_YEAR) assert.ok(t.includes('so far'), `no "so far" in "${t}"`);
    else {
      assert.ok(t.includes('in review'), `no "in review" in "${t}"`);
      assert.ok(!t.includes('so far'), `"so far" in "${t}"`);
    }
  });

  test(`${label}: the bib shows total km, run count and hours`, () => {
    const t = text(section(read(year), 'bib'));
    const total = km(y.totals.distance_m, 0);
    const hours = String(Math.round(y.totals.moving_s / 3600));
    assert.ok(hasNum(t, total), `no total ${total} in "${t}"`);
    assert.ok(hasNum(t, String(y.totals.runs)), `no run count ${y.totals.runs} in "${t}"`);
    assert.ok(hasNum(t, hours), `no hours ${hours} in "${t}"`);
  });

  test(`${label}: highlights show the biggest month's name and km`, { skip: !y.biggestMonth && 'no biggest month' }, () => {
    const t = text(section(read(year), 'card', 'highlights'));
    const m = y.biggestMonth!;
    assert.ok(t.includes(monthName(m.month)), `no "${monthName(m.month)}" in "${t}"`);
    assert.ok(hasNum(t, km(m.distance_m, 0)), `no ${km(m.distance_m, 0)} in "${t}"`);
  });

  test(`${label}: highlights show the longest run's km to 1 decimal and link to its built run page`, { skip: !y.longestRun && 'no longest run' }, () => {
    const s = section(read(year), 'card', 'highlights');
    const r = y.longestRun!;
    assert.ok(hasNum(text(s), km(r.distance_m, 1)), `no ${km(r.distance_m, 1)} in "${text(s)}"`);
    const a = tags(s, 'a').find((x) => x.href === runUrl(r.id));
    assert.ok(a, `no <a href="${runUrl(r.id)}">`);
    assert.ok(resolves(a.href), `${a.href} was not built`);
  });

  test(`${label}: records has one <tr data-distance data-steps> per distance with a new PR, in DISTANCES order, showing the best time`, () => {
    const s = section(read(year), 'card', 'records');
    const rows = blocks(s, 'tr', /\bdata-distance=/);
    // Approved by the user 2026-12-08: only the SHOWN distances (1500 m, 5K, 10K, half) are listed.
    const expected = DISTANCES.map((d) => d.key).filter((k) => SHOWN.includes(k) && y.prsSet.some((p) => p.distance === k));
    assert.deepEqual(rows.map((r) => tags(r, 'tr')[0]!['data-distance']), expected);
    for (const [i, k] of expected.entries()) {
      const steps = y.prsSet.filter((p) => p.distance === k);
      const attrs = tags(rows[i]!, 'tr')[0]!;
      assert.equal(attrs['data-steps'], String(steps.length), `${k}: data-steps`);
      const best = time(Math.min(...steps.map((p) => p.time_s)));
      assert.ok(text(rows[i]!).includes(best), `${k}: no ${best} in "${text(rows[i]!)}"`);
    }
  });

  // Untested when every year in data/ set a PR.
  test(`${label}: records says "No new records in ${year}" and has no rows`, { skip: y.prsSet.some((p) => SHOWN.includes(p.distance)) && 'this year set PRs' }, () => {
    const s = section(read(year), 'card', 'records');
    assert.ok(text(s).includes(`No new records in ${year}`), `no "No new records in ${year}"`);
    assert.equal(blocks(s, 'tr', /\bdata-distance=/).length, 0);
  });

  test(`${label}: one <ol class="races"> with <li data-run> per race that year, in site.races order, each linking its run`, { skip: y.races.length === 0 && 'no races this year' }, () => {
    const ols = blocks(read(year), 'ol', classes('races'));
    assert.equal(ols.length, 1, `${ols.length} <ol class="races">`);
    const got = tags(ols[0]!, 'li').filter((t) => 'data-run' in t).map((t) => t['data-run']);
    const order = site.races.map((r) => r.id).filter((id) => y.races.includes(id));
    assert.deepEqual([...y.races].sort(), [...order].sort(), 'yearInReview races are not all in site.races');
    assert.deepEqual(got, order);
    for (const id of order) {
      const li = block(ols[0]!, 'li', new RegExp(`\\bdata-run="${esc(id)}"`))!;
      assert.ok(tags(li, 'a').some((a) => a.href === runUrl(id)), `${id}: no <a href="${runUrl(id)}">`);
    }
  });

  // Untested when every year in data/ had a race.
  test(`${label}: says "No races in ${year}" and has at most one race list`, { skip: y.races.length > 0 && 'this year had races' }, () => {
    const html = read(year);
    assert.ok(text(html).includes(`No races in ${year}`), `no "No races in ${year}"`);
    assert.ok(blocks(html, 'ol', classes('races')).length <= 1);
  });

  test(`${label}: the <ul class="years" aria-label="Year"> links every year and marks only this one aria-current="page"`, () => {
    const ul = block(read(year), 'ul', classes('years'));
    assert.ok(ul, 'no <ul class="years">');
    assert.equal(tags(ul, 'ul')[0]!['aria-label'], 'Year');
    const links = tags(ul, 'a');
    assert.deepEqual(links.map((a) => a.href).sort(), site.years.map(yearUrl).sort());
    assert.deepEqual(
      links.filter((a) => a['aria-current'] === 'page').map((a) => a.href),
      [yearUrl(year)],
    );
  });

  test(`${label}: the HTML is under 200,000 bytes`, () => {
    const n = Buffer.byteLength(read(year));
    assert.ok(n < 200_000, `${n} bytes`);
  });
}

// ---- links in, and the JS budget ----

// The links moved from Training's years table to a line on Home when Training became the calendar (2026-12-08).
test("Home's year-in-review line links every /year/<YYYY>/ page, and each resolves to a built file", () => {
  const f = path.join(out, 'index.html');
  const line = readFileSync(f, 'utf8').match(/<p class="year-links[^"]*"[\s\S]*?<\/p>/)?.[0];
  assert.ok(line, 'no <p class="year-links">');
  const hrefs = tags(line, 'a').map((a) => a.href);
  for (const y of site.years) {
    assert.ok(hrefs.includes(yearUrl(y)), `no <a href="${yearUrl(y)}">`);
    assert.ok(resolves(yearUrl(y)), `${yearUrl(y)} was not built`);
  }
});

test('all built .js files total at most 20 KiB', () => {
  const n = files().filter((f) => f.endsWith('.js')).reduce((s, f) => s + statSync(path.join(out, f)).size, 0);
  assert.ok(n <= 20480, `${n} bytes of JS`);
});

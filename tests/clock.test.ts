// M7 browser clock (src/scripts/clock.ts): re-derives "today", relative dates, the live streak and countdowns from the
// visitor's clock, in the site's home zone, so a static page never shows stale day counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { apply, daysUntil, liveStreak, relative, todayIn } from '../src/scripts/clock.ts';
import { todayIn as buildTodayIn } from '../lib/derive.ts';

const TZ = 'America/Toronto';
const NOW = new Date('2026-12-07T05:10:00Z'); // 00:10 on 2026-12-07 in Toronto

// ---------- todayIn ----------

test('todayIn: Toronto just after UTC midnight is still the previous day', () => {
  assert.equal(todayIn(TZ, new Date('2026-12-08T03:00:00Z')), '2026-12-07');
});

test('todayIn: Tokyo is already the next day', () => {
  assert.equal(todayIn('Asia/Tokyo', new Date('2026-12-07T15:30:00Z')), '2026-12-08');
});

test('todayIn: defaults to the current instant', () => {
  assert.equal(todayIn(TZ), buildTodayIn(TZ));
});

test('todayIn agrees with lib/derive.ts todayIn across both 2026 DST changes in Toronto', () => {
  const windows: [string, string][] = [
    ['2026-03-07T00:00:00Z', '2026-03-10T23:59:59Z'],
    ['2026-10-31T00:00:00Z', '2026-11-03T23:59:59Z'],
  ];
  let n = 0;
  for (const [a, b] of windows) {
    const start = Date.parse(a);
    const step = (Date.parse(b) - start) / 24;
    for (let i = 0; i < 25; i++, n++) {
      const d = new Date(start + i * step);
      assert.equal(todayIn(TZ, d), buildTodayIn(TZ, d), d.toISOString());
    }
  }
  assert.equal(n, 50);
});

// ---------- relative ----------

test('relative: earlier the same local day is "today"', () => {
  assert.equal(relative('2026-12-07T00:05:00-05:00', NOW, TZ), 'today');
});

test('relative: 20 minutes ago but before local midnight is "yesterday" (calendar days, not 24 h blocks)', () => {
  assert.equal(relative('2026-12-06T23:50:00-05:00', NOW, TZ), 'yesterday');
});

test('relative: 3 calendar days earlier is "3 days ago"', () => {
  assert.equal(relative('2026-12-04T12:00:00-05:00', NOW, TZ), '3 days ago');
});

test('relative: 6 days is still days', () => {
  assert.equal(relative('2026-12-01T12:00:00-05:00', NOW, TZ), '6 days ago');
});

test('relative: 8 days floors to "1 week ago" (singular)', () => {
  assert.equal(relative('2026-11-29T12:00:00-05:00', NOW, TZ), '1 week ago');
});

test('relative: 14 days is "2 weeks ago"', () => {
  assert.equal(relative('2026-11-23T12:00:00-05:00', NOW, TZ), '2 weeks ago');
});

test('relative: 60 days is "2 months ago"', () => {
  assert.equal(relative('2026-10-08T12:00:00-04:00', NOW, TZ), '2 months ago');
});

test('relative: 400 days is "1 year ago" (singular)', () => {
  assert.equal(relative('2025-11-02T12:00:00-05:00', NOW, TZ), '1 year ago');
});

test('relative: a UTC timestamp is placed on its Toronto calendar day', () => {
  // 2026-12-07T04:00Z is 23:00 on 2026-12-06 in Toronto.
  assert.equal(relative('2026-12-07T04:00:00Z', NOW, TZ), 'yesterday');
});

// ---------- liveStreak ----------

test('liveStreak: a streak that ended today is live', () => {
  assert.equal(liveStreak(5, '2026-12-07', '2026-12-07'), 5);
});

test('liveStreak: a streak that ended yesterday is still live', () => {
  assert.equal(liveStreak(5, '2026-12-06', '2026-12-07'), 5);
});

test('liveStreak: yesterday across a month and year boundary is still live', () => {
  assert.equal(liveStreak(5, '2026-02-28', '2026-03-01'), 5);
  assert.equal(liveStreak(5, '2026-12-31', '2027-01-01'), 5);
});

test('liveStreak: a streak that ended two days ago is broken', () => {
  assert.equal(liveStreak(5, '2026-12-05', '2026-12-07'), 0);
});

test('liveStreak: no end date means no streak', () => {
  assert.equal(liveStreak(5, null, '2026-12-07'), 0);
  assert.equal(liveStreak(0, null, '2026-12-07'), 0);
});

// ---------- daysUntil ----------

test('daysUntil: the same day is 0', () => {
  assert.equal(daysUntil('2026-12-07', '2026-12-07'), 0);
});

test('daysUntil: Christmas from 2026-12-07 is 18 days', () => {
  assert.equal(daysUntil('2026-12-25', '2026-12-07'), 18);
});

test('daysUntil: a past date is negative', () => {
  assert.equal(daysUntil('2026-12-05', '2026-12-07'), -2);
});

test('daysUntil: whole days across the spring DST change', () => {
  assert.equal(daysUntil('2026-03-15', '2026-03-01'), 14);
});

test('daysUntil: across a year boundary', () => {
  assert.equal(daysUntil('2027-01-01', '2026-12-31'), 1);
});

// ---------- process time zone independence ----------

// One script, run in-process and under two very different process zones: the results must not change.
const SCRIPT = (clock: string) => `
import { todayIn, relative, liveStreak, daysUntil } from ${JSON.stringify(clock)};
const tz = 'America/Toronto';
const now = new Date('2026-12-07T05:10:00Z');
export const results = {
  today: [todayIn(tz, new Date('2026-12-08T03:00:00Z')), todayIn('Asia/Tokyo', new Date('2026-12-07T15:30:00Z')),
    todayIn(tz, new Date('2026-03-08T06:30:00Z')), todayIn(tz, new Date('2026-11-01T04:30:00Z'))],
  relative: ['2026-12-07T00:05:00-05:00', '2026-12-06T23:50:00-05:00', '2026-12-04T12:00:00-05:00', '2026-11-29T12:00:00-05:00',
    '2026-11-23T12:00:00-05:00', '2026-10-08T12:00:00-04:00', '2025-11-02T12:00:00-05:00'].map((iso) => relative(iso, now, tz)),
  streak: [liveStreak(5, '2026-12-07', '2026-12-07'), liveStreak(5, '2026-12-06', '2026-12-07'), liveStreak(5, '2026-12-05', '2026-12-07'),
    liveStreak(5, null, '2026-12-07'), liveStreak(0, null, '2026-12-07')],
  until: [daysUntil('2026-12-07', '2026-12-07'), daysUntil('2026-12-25', '2026-12-07'), daysUntil('2026-12-05', '2026-12-07'),
    daysUntil('2026-03-15', '2026-03-01'), daysUntil('2026-11-08', '2026-10-25')],
};
if (process.env.CLOCK_PRINT) console.log(JSON.stringify(results));
`;

const clockUrl = pathToFileURL(path.resolve(import.meta.dirname, '../src/scripts/clock.ts')).href;
const script = path.join(mkdtempSync(path.join(os.tmpdir(), 'clock-')), 'cases.mjs');
writeFileSync(script, SCRIPT(clockUrl));

function runIn(tz: string): unknown {
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', script], { encoding: 'utf8', env: { ...process.env, TZ: tz, CLOCK_PRINT: '1' } });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('the in-process results are the expected ones', async () => {
  const { results } = await import(pathToFileURL(script).href);
  assert.deepEqual(results, {
    today: ['2026-12-07', '2026-12-08', '2026-03-08', '2026-11-01'],
    relative: ['today', 'yesterday', '3 days ago', '1 week ago', '2 weeks ago', '2 months ago', '1 year ago'],
    streak: [5, 5, 0, 0, 0],
    until: [0, 18, -2, 14, 14],
  });
});

for (const tz of ['Pacific/Auckland', 'America/Los_Angeles']) {
  test(`results do not depend on the process time zone (TZ=${tz})`, async () => {
    const { results } = await import(pathToFileURL(script).href);
    assert.deepEqual(runIn(tz), results);
  });
}

// ---------- apply ----------

type El = { dataset: Record<string, string | undefined>; textContent: string | null };
const el = (dataset: Record<string, string>, text = 'stale'): El => ({ dataset: { ...dataset }, textContent: text });

// A fake DOM root: '[data-foo-bar]' matches elements whose dataset has fooBar.
function root(els: El[]) {
  return {
    querySelectorAll(sel: string): El[] {
      const keys = [...sel.matchAll(/\[data-([a-z0-9-]+)\]/g)].map((m) => m[1]!.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase()));
      assert.ok(keys.length > 0, `unexpected selector ${sel}`);
      return els.filter((e) => keys.some((k) => e.dataset[k] !== undefined));
    },
  };
}

const APPLY_NOW = new Date('2026-12-07T17:00:00Z'); // noon 2026-12-07 in Toronto

test('apply rewrites [data-ts] with the relative date', () => {
  const a = el({ ts: '2026-12-04T08:00:00-05:00' });
  const b = el({ ts: '2026-12-07T07:00:00-05:00' });
  apply(root([a, b]), { tz: TZ, now: APPLY_NOW });
  assert.equal(a.textContent, '3 days ago');
  assert.equal(b.textContent, 'today');
});

test('apply turns a stale streak (ended 3 days ago) into 0', () => {
  const s = el({ streak: '12', ends: '2026-12-04' }, '12');
  apply(root([s]), { tz: TZ, now: APPLY_NOW });
  assert.equal(s.textContent, '0');
});

test('apply keeps a live streak', () => {
  const today = el({ streak: '12', ends: '2026-12-07' }, '12');
  const yesterday = el({ streak: '4', ends: '2026-12-06' }, '4');
  apply(root([today, yesterday]), { tz: TZ, now: APPLY_NOW });
  assert.equal(today.textContent, '12');
  assert.equal(yesterday.textContent, '4');
});

test('apply treats an empty data-ends as no streak', () => {
  const s = el({ streak: '0', ends: '' }, '0');
  apply(root([s]), { tz: TZ, now: APPLY_NOW });
  assert.equal(s.textContent, '0');
});

test('apply writes the days left on a future countdown', () => {
  const c = el({ countdown: '2026-12-25' });
  apply(root([c]), { tz: TZ, now: APPLY_NOW });
  assert.equal(c.textContent, '18');
  assert.equal(c.dataset.past, undefined);
});

test('apply writes 0 on race day without marking it past', () => {
  const c = el({ countdown: '2026-12-07' });
  apply(root([c]), { tz: TZ, now: APPLY_NOW });
  assert.equal(c.textContent, '0');
  assert.equal(c.dataset.past, undefined);
});

test('apply empties a past countdown and marks it data-past', () => {
  const c = el({ countdown: '2026-12-06' });
  apply(root([c]), { tz: TZ, now: APPLY_NOW });
  assert.equal(c.textContent, '');
  assert.equal(c.dataset.past, 'true');
});

test('apply uses the home zone, not UTC, for today', () => {
  // 03:00Z on the 8th is still the 7th in Toronto: the countdown to the 8th is 1 day, not 0.
  const c = el({ countdown: '2026-12-08' });
  apply(root([c]), { tz: TZ, now: new Date('2026-12-08T03:00:00Z') });
  assert.equal(c.textContent, '1');
});

test('apply leaves elements without these data attributes alone', () => {
  const other = el({ foo: 'bar' }, 'keep');
  apply(root([other]), { tz: TZ, now: APPLY_NOW });
  assert.equal(other.textContent, 'keep');
  assert.deepEqual(other.dataset, { foo: 'bar' });
});

// ---- Review fixes (M7) ----
test('relative: a timestamp later than now (clock skew) is "today", never negative', () => {
  assert.equal(relative('2026-12-08T12:00:00-05:00', NOW, TZ), 'today');
});

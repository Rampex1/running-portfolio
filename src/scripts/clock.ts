// Client time script (design §5.5): keeps relative times, the streak and countdowns true between builds.
// No imports, so the browser bundle stays tiny. All dates are calendar days in the home time zone.

export function todayIn(tz: string, now: Date = new Date()): string {
  // formatToParts, not a locale's string layout, which browsers have changed before.
  const parts = new Intl.DateTimeFormat('en', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const dayNum = (date: string) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86_400_000;
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;

export function relative(iso: string, now: Date, tz: string): string {
  const days = dayNum(todayIn(tz, now)) - dayNum(todayIn(tz, new Date(iso)));
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return plural(days, 'day');
  if (days < 30) return plural(Math.floor(days / 7), 'week');
  if (days < 365) return plural(Math.floor(days / 30), 'month');
  return plural(Math.floor(days / 365), 'year');
}

export function liveStreak(current: number, ends: string | null, today: string): number {
  return ends && dayNum(today) - dayNum(ends) <= 1 ? current : 0;
}

export function daysUntil(date: string, today: string): number {
  return dayNum(date) - dayNum(today);
}

type El = { dataset: Record<string, string | undefined>; textContent: string | null };

export function apply(root: { querySelectorAll(sel: string): Iterable<El> }, opts: { tz: string; now?: Date }): void {
  const now = opts.now ?? new Date();
  const today = todayIn(opts.tz, now);
  for (const el of root.querySelectorAll('[data-ts]')) el.textContent = relative(el.dataset.ts!, now, opts.tz);
  for (const el of root.querySelectorAll('[data-streak]')) {
    el.textContent = String(liveStreak(Number(el.dataset.streak), el.dataset.ends || null, today));
  }
  for (const el of root.querySelectorAll('[data-countdown]')) {
    const n = daysUntil(el.dataset.countdown!, today);
    if (n >= 0) el.textContent = String(n);
    else {
      el.textContent = '';
      el.dataset.past = 'true';
    }
  }
}

// Workout kind from a run's description (his rule, 2026-12-08): reps of 1000 m+ or 4 min+ faster than 4:00 /km are
// threshold; shorter reps (faster still) are intervals. A run with no such reps is easy. These labels are also the
// training data for a later classifier of runs that have no description (new COROS runs).
// ponytail: a hand-written pattern reader, so unusual phrasings fall through to easy; the classifier is the upgrade path.
export type Workout = 'interval' | 'threshold';
export type Kind = Workout | 'easy';

const LONG_M = 1000;
const LONG_S = 240;
const FAST = 240; // 4:00 /km
const clock = (t: string) => t.split(':').reduce((n, x) => n * 60 + Number(x), 0);

type Rep = { n: number; m?: number; s?: number; pace?: number };

// One rep group per line or "+"-joined part: "6x 1k @3:20", "3x 10min @3:35 r: 2min", "5x 400m in 72, 71", "2k @3:30".
function reps(part: string): Rep | null {
  const count = part.match(/(\d+)\s*x\s*\(?/);
  let n = count ? Number(count[1]) : 1;
  let rest = count ? part.slice(count.index! + count[0].length) : part;
  for (let more = rest.match(/^\s*(\d+)\s*x\s*\(?/); count && more; more = rest.match(/^\s*(\d+)\s*x\s*\(?/)) {
    n *= Number(more[1]); // nested sets: "4x 5x 200m"
    rest = rest.slice(more[0].length);
  }
  // Time before distance, so "17min @3:50" is never read as "17m in …".
  const dur = rest.match(/^\s*(\d+(?:\.\d+)?)\s*(min|mins|'|s|sec)\b/) ?? (count ? null : rest.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(min|s)\s*(?=@)/));
  const dist = dur ? null : rest.match(/^\s*(\d+(?:\.\d+)?)\s*(km|k|m)\b/) ?? (count ? null : rest.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(km|k|m)(?=\s*@|\s+in\b)/));
  if (!dist && !dur) return null;
  const m = dist ? Number(dist[1]) * (dist[2] === 'm' ? 1 : 1000) : undefined;
  const s = dur ? Number(dur[1]) * (dur[2] === 's' || dur[2] === 'sec' ? 1 : 60) : undefined;
  if (m !== undefined && (m < 100 || m > 10_000)) return null; // "200m track", "21k" in prose
  const at = rest.match(/@\s*(\d{1,2}:\d{2})/);
  const took = rest.match(/\bin\s*(\d{1,2}:\d{2}|\d{2,3})\b/);
  const pace = at ? clock(at[1]!) : took && m ? (clock(took[1]!) / m) * 1000 : undefined;
  return { n, m, s, pace };
}

export function classify(description: string | null | undefined): Kind {
  if (!description) return 'easy';
  const text = description.toLowerCase().replace(/\[strava:\/\/[^\]]*\]\S*/g, ' ');
  const work = { interval: 0, threshold: 0 };
  for (const part of text.split(/\n|\/|\+|;/)) {
    const r = reps(part);
    if (!r) continue;
    const long = (r.m ?? 0) >= LONG_M || (r.s ?? 0) >= LONG_S;
    if (r.pace !== undefined && r.pace >= FAST) continue; // slower than 4:00 /km: not a workout rep
    if (long && r.pace === undefined && r.s === undefined) continue; // "2k" with no pace or time: too vague
    const each = r.s ?? ((r.m ?? 0) * (r.pace ?? 210)) / 1000; // seconds of work per rep
    work[long ? 'threshold' : 'interval'] += r.n * each;
  }
  if (!work.interval && !work.threshold) return 'easy';
  return work.threshold >= work.interval ? 'threshold' : 'interval';
}

// Running time per kind since a date. Races are left out: they are their own kind of effort.
export function kindTime(runs: { id: string; start: string; moving_s: number }[], kinds: Record<string, Workout>, since: string, isRace: (id: string) => boolean) {
  const out = { easy: 0, interval: 0, threshold: 0 };
  for (const r of runs) if (r.start.slice(0, 10) >= since && !isRace(r.id)) out[kinds[r.id] ?? 'easy'] += r.moving_s;
  return out;
}

// The three kinds as the cards show them, in display order.
export const KINDS = [
  { key: 'easy', label: 'Easy', what: 'every other run: easy, long and recovery' },
  { key: 'threshold', label: 'Threshold', what: 'reps of 1 km or 4 min and up, under 4:00 /km' },
  { key: 'interval', label: 'Interval', what: 'shorter, faster reps' },
] as const;

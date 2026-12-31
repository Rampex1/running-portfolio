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
  const dur = rest.match(/^\s*(\d+(?:\.\d+)?)\s*(mins?\b|s(?:ec)?\b|'(?!\d))/) ?? (count ? null : rest.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(min|s)\s*(?=@)/));
  const dist = dur ? null : rest.match(/^\s*(\d+(?:\.\d+)?)\s*(km|k|m)\b/) ?? (count ? null : rest.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(km|k|m)(?=\s*@|\s+in\b)/));
  if (!dist && !dur) return null;
  const m = dist ? Number(dist[1]) * (dist[2] === 'm' ? 1 : 1000) : undefined;
  const s = dur ? Number(dur[1]) * (dur[2] === 's' || dur[2] === 'sec' ? 1 : 60) : undefined;
  if (m !== undefined && (m < 100 || m > 10_000)) return null; // "200m track", "21k" in prose
  const at = rest.match(/@\s*(\d{1,2}:\d{2})/);
  const took = rest.match(/\b(?:in|avg)\s*(\d{1,2}:\d{2}|\d{2,3})\b/);
  const pace = at ? clock(at[1]!) : took && m ? (clock(took[1]!) / m) * 1000 : undefined;
  return { n, m, s, pace };
}

export function classify(description: string | null | undefined): Kind {
  if (!description) return 'easy';
  const text = description.toLowerCase().replace(/×/g, 'x').replace(/[′’]/g, "'").replace(/\[strava:\/\/[^\]]*\]\S*/g, ' ');
  const work = { interval: 0, threshold: 0 };
  for (const part of text.split(/\n|\/|\+|;/)) {
    const r = reps(part);
    if (!r) continue;
    const long = (r.m ?? 0) >= LONG_M || (r.s ?? 0) >= LONG_S;
    if (r.pace !== undefined && r.pace >= FAST) continue; // slower than 4:00 /km: not a workout rep
    if (r.pace === undefined) continue; // "30 min jog", "2k warmup": no pace or time, so not a rep
    const each = r.s ?? ((r.m ?? 0) * r.pace) / 1000; // seconds of work per rep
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
  { key: 'easy', label: 'Easy' },
  { key: 'threshold', label: 'Threshold' },
  { key: 'interval', label: 'Interval' },
] as const;

// ---- Classifier for runs with no notes (new COROS runs), trained on the note labels (scripts/label-workouts.ts) ----
// Softmax regression over 30 s pace and heart-rate buckets. Retrain with scripts/label-workouts.ts after changing features.
type Series = { pace_series: [number, number][]; hr_series: [number, number][]; moving_s: number; distance_m: number; sport: string };
export type Model = { mu: number[]; sd: number[]; W: number[][] }; // W: one row per KINDS entry, bias last
const ORDER = ['easy', 'threshold', 'interval'] as const;

// Reps: runs of consecutive buckets under `lim` s/km, bridging one stray bucket under lim + 30 (GPS noise).
export function segments(ps: [number, number][], lim: number): number[] {
  const out: number[] = [];
  let cur = 0, gap = 0, prev = -Infinity;
  for (const [t, p] of ps) {
    if (t - prev > 30 && cur) { out.push(cur); cur = 0; gap = 0; }
    prev = t;
    if (p < lim) { cur += 30 + gap; gap = 0; }
    else if (cur && !gap && p < lim + 30) gap = 30;
    else { if (cur) out.push(cur); cur = 0; gap = 0; }
  }
  if (cur) out.push(cur);
  return out;
}

export function features(r: Series): number[] {
  const ps = [...r.pace_series].sort((a, b) => a[0] - b[0]).filter(([, p]) => p >= 120 && p <= 900);
  const n = ps.length || 1;
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const bin = (a: number[], lo: number, hi: number) => a.filter((s) => s >= lo && s < hi);
  const segs = segments(ps, FAST), loose = segments(ps, FAST + 10);
  const paces = ps.map(([, p]) => p);
  const mean = sum(paces) / n;
  const reps = segs.filter((s) => s >= 60).sort((a, b) => a - b);
  const hrs = r.hr_series.map(([, h]) => h).filter((h) => h > 60).sort((a, b) => a - b);
  const hmax = hrs.at(-1) ?? 1;
  return [
    sum(segs) / (n * 30), sum(segs) / 60, Math.max(0, ...segs) / 60, Math.max(0, ...loose) / 60,
    Math.log1p(bin(segs, 30, 120).length), Math.log1p(bin(segs, 120, LONG_S).length), Math.log1p(bin(segs, LONG_S, 600).length), Math.log1p(bin(segs, 600, Infinity).length),
    sum(bin(segs, 30, LONG_S)) / 60, sum(bin(segs, LONG_S, Infinity)) / 60, sum(bin(loose, LONG_S, Infinity)) / 60,
    (reps[reps.length >> 1] ?? 0) / 60, Math.log1p(reps.length),
    paces.filter((p) => p < 210).length / 2, Math.sqrt(sum(paces.map((p) => (p - mean) ** 2)) / n), r.moving_s / 3600, r.distance_m / 1000,
    hrs.length ? hrs.filter((h) => h >= hmax * 0.92).length / hrs.length : NaN, r.sport === 'treadmill' ? 1 : 0,
    hrs[Math.floor(hrs.length * 0.9)] ?? NaN, hrs[hrs.length >> 1] ?? NaN,
    // A fast kilometre often ends before the four-minute threshold.
    Math.log1p(bin(segs, 180, LONG_S).length),
  ];
}

// A missing sensor contributes the training mean (zero after standardisation), never a zero heart rate.
const standardize = (x: number[], mu: number[], sd: number[]) =>
  x.map((v, j) => Number.isNaN(v) ? 0 : (v - mu[j]!) / sd[j]!);

// Strides: up to 4 min faster than 4:15 /km, all in the last 10 min. Still an easy run, though the model often says interval.
// On the 713 labelled runs this corrects 2 guesses and spoils 1; dropping the "at the end" part spoils over 30.
export function strides(r: Pick<Series, 'pace_series'>): boolean {
  const ps = r.pace_series.filter(([, p]) => p >= 120 && p <= 900);
  const end = Math.max(...ps.map(([t]) => t));
  const fast = ps.filter(([, p]) => p < 255);
  return fast.length > 0 && fast.length <= 8 && fast.every(([t]) => t >= end - 600);
}

export const predict = (m: Model, r: Series): Kind => (strides(r) ? 'easy' : kindOf(m, features(r)));
export function kindOf(m: Model, x: number[]): Kind {
  const z = standardize(x, m.mu, m.sd);
  const logits = m.W.map((w) => w[z.length]! + z.reduce((a, v, j) => a + v * w[j]!, 0));
  return ORDER[logits.indexOf(Math.max(...logits))]!;
}

// Class-weighted softmax regression by full-batch gradient descent: deterministic, no dependencies.
export function train(X: number[][], y: Kind[], { l2 = 1e-3, iters = 3000, rate = 0.3 } = {}): Model {
  const f = X[0]!.length;
  const columns = Array.from({ length: f }, (_, j) => X.map(x => x[j]!).filter(Number.isFinite));
  const mu = columns.map(values => values.reduce((a, v) => a + v, 0) / (values.length || 1));
  const sd = mu.map((m, j) => Math.sqrt(columns[j]!.reduce((a, v) => a + (v - m) ** 2, 0) / (columns[j]!.length || 1)) || 1);
  const Z = X.map((x) => standardize(x, mu, sd));
  const Y = y.map((k) => ORDER.indexOf(k));
  const weight = ORDER.map((_, c) => X.length / (ORDER.length * Math.max(1, Y.filter((v) => v === c).length)));
  const W = ORDER.map(() => Array<number>(f + 1).fill(0));
  for (let it = 0; it < iters; it++) {
    const G = W.map(() => Array<number>(f + 1).fill(0));
    Z.forEach((z, i) => {
      const lo = W.map((w) => w[f]! + z.reduce((a, v, j) => a + v * w[j]!, 0));
      const top = Math.max(...lo), e = lo.map((v) => Math.exp(v - top)), t = e.reduce((a, v) => a + v);
      e.forEach((v, c) => {
        const g = (v / t - (Y[i] === c ? 1 : 0)) * weight[Y[i]!]!;
        z.forEach((zv, j) => (G[c]![j]! += g * zv));
        G[c]![f]! += g;
      });
    });
    W.forEach((w, c) => w.forEach((_, j) => (w[j]! -= rate * (G[c]![j]! / Z.length + (j < f ? l2 * w[j]! : 0)))));
  }
  return { mu, sd, W };
}

// How hard each day was, for Home's calendar: the hardest run that day (a race beats an interval session beats a threshold
// session beats an easy run). Days with no run are absent.
export const EFFORTS = ['easy', 'threshold', 'interval', 'race'] as const;
export type Effort = (typeof EFFORTS)[number];
export function dayEffort(runs: { id: string; start: string }[], kind: (id: string) => Effort): Record<string, Effort> {
  const out: Record<string, Effort> = {};
  for (const r of runs) {
    const d = r.start.slice(0, 10), k = kind(r.id), was = out[d];
    if (!was || EFFORTS.indexOf(k) > EFFORTS.indexOf(was)) out[d] = k;
  }
  return out;
}

// Home's data shapes (R3), pure: the 12-month calendar, the weekly series and the route outline.
import { isoWeek } from './derive.ts';
import { decode } from './polyline.ts';

export type Day = { date: string; km: number } | null;
type Totals = Record<string, { distance_m: number }>;

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const mondayOf = (date: string) => utc(date) - ((new Date(utc(date)).getUTCDay() + 6) % 7) * DAY;
const km = (t: Totals, key: string) => (t[key]?.distance_m ?? 0) / 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function calendar(byDay: Totals, today: string): { weeks: Day[][]; months: { col: number; label: string }[] } {
  const start = mondayOf(today) - 52 * 7 * DAY;
  const end = utc(today);
  const weeks: Day[][] = [];
  const months: { col: number; label: string }[] = [];
  for (let c = 0; c < 53; c++) {
    const col: Day[] = [];
    for (let r = 0; r < 7; r++) {
      const t = start + (c * 7 + r) * DAY;
      const date = iso(t);
      col.push(t > end ? null : { date, km: km(byDay, date) });
      if (t <= end && date.endsWith('-01')) months.push({ col: c, label: MONTHS[+date.slice(5, 7) - 1]! });
    }
    weeks.push(col);
  }
  return { weeks, months };
}

export function weekly(byWeek: Totals, today: string, n = 52): { week: string; monday: string; km: number; avg4: number }[] {
  const last = mondayOf(today);
  const kmAt = (i: number) => km(byWeek, isoWeek(iso(last - i * 7 * DAY)));
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const monday = iso(last - i * 7 * DAY);
    out.push({ week: isoWeek(monday), monday, km: kmAt(i), avg4: (kmAt(i) + kmAt(i + 1) + kmAt(i + 2) + kmAt(i + 3)) / 4 });
  }
  return out;
}

// Ramer–Douglas–Peucker on projected points: drops every point within `tol` px of the segment its neighbours keep.
// Distance is to the segment, not the infinite line, so the far end of an out-and-back is never dropped.
export function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (tol <= 0 || pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a]!;
    const dx = pts[b]![0] - ax;
    const dy = pts[b]![1] - ay;
    const len2 = dx * dx + dy * dy;
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]!;
      const t = len2 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
      const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
      if (d > far) [far, at] = [d, i];
    }
    if (far > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// Projected points as one SVG path: an M per segment, 0.1 px, consecutive duplicates skipped (a long run has thousands
// of points per 0.1 px; keep the page small).
export function pathOf(segs: [number, number][][]): string {
  const f = (v: number) => Math.round(v * 10) / 10;
  return segs
    .map((seg) => {
      let prev = '';
      return seg
        .map(([x, y], i) => {
          const pt = `${f(x)} ${f(y)}`;
          if (i && pt === prev) return '';
          prev = pt;
          return `${i ? 'L' : 'M'}${pt}`;
        })
        .join('');
    })
    .join('');
}

export function routeShape(route: string[] | null, w: number, h: number, pad = 8, tol = 0): string | null {
  const segs = (route ?? []).map((s) => decode(s)).filter((s) => s.length >= 2);
  if (!segs.length) return null;
  const pts = segs.flat();
  const k = Math.cos((pts.reduce((n, p) => n + p[0], 0) / pts.length) * (Math.PI / 180));
  const xs = pts.map((p) => p[1] * k);
  const ys = pts.map((p) => -p[0]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min((w - 2 * pad) / (x1 - x0 || 1), (h - 2 * pad) / (y1 - y0 || 1));
  const ox = (w - (x1 - x0) * s) / 2;
  const oy = (h - (y1 - y0) * s) / 2;
  return pathOf(segs.map((seg) => simplify(seg.map(([lat, lon]) => [ox + (lon * k - x0) * s, oy + (-lat - y0) * s]), tol)));
}

// Cumulative km by day of year: this year up to today, and the whole year before (Home's overview curve). Day n of one
// year lines up with day n of the other, so a leap day shifts the comparison by one day at most.
export function yearToDate(byDay: Totals, today: string) {
  const year = +today.slice(0, 4);
  const running = (y: number, until: number) => {
    const out: number[] = [];
    for (let t = utc(`${y}-01-01`), sum = 0; t <= until; t += DAY) out.push((sum += km(byDay, iso(t))));
    return out;
  };
  const now = running(year, utc(today));
  const prev = running(year - 1, utc(`${year - 1}-12-31`));
  return { year: String(year), now, prev, ytd: now.at(-1) ?? 0, prevYtd: prev[now.length - 1] ?? prev.at(-1) ?? 0 };
}

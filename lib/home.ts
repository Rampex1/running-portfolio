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

export function routeShape(route: string[] | null, w: number, h: number, pad = 8): string | null {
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
  const f = (v: number) => Math.round(v * 10) / 10;
  return segs
    .map((seg) => {
      let prev = '';
      return seg
        .map(([lat, lon], i) => {
          const pt = `${f(ox + (lon * k - x0) * s)} ${f(oy + (-lat - y0) * s)}`;
          if (i && pt === prev) return ''; // a long run has thousands of points per 0.1 px; keep the page small
          prev = pt;
          return `${i ? 'L' : 'M'}${pt}`;
        })
        .join('');
    })
    .join('');
}

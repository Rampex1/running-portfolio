// Number, date and label formatting shared by every page.
import type { DistanceKey } from '../lib/distances.ts';
export const time = (s: number): string => {
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const mm = String(Math.floor((t % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(t % 60).padStart(2, '0')}`;
};
export const pace = (s: number, m: number): string => (m > 0 ? time((s / m) * 1000) : '—');
export const day = (iso: string): string =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const km = (m: number, digits = 1): string =>
  (m / 1000).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
// A PR improvement, signed: −0:11 (U+2212 minus), +0:05, 0:00 unsigned; nothing for the first step.
export const delta = (s: number | null): string => (s === null ? '' : `${sign(s)}${time(Math.abs(s))}`);
// A fraction as a signed percent with one decimal: −0.106 → "−10.6 %"; zero has no sign.
export const pct = (x: number): string => `${sign(Math.round(x * 1000))}${Math.abs(x * 100).toFixed(1)} %`;
// A whole number with its sign: +3, −2, 0 (metres climbed in a split).
export const signed = (n: number): string => `${sign(n)}${Math.abs(n)}`;
function sign(x: number): string {
  return x < 0 ? '−' : x > 0 ? '+' : '';
}

export const SOURCE = { race: 'Race', official: 'Race', effort: 'GPS effort' } as const; // an official result reads "Race" (his choice, 2026-12-08)
export const LABEL: Record<DistanceKey, string> = { '1500m': '1500 m', '1k': '1K', '1mi': 'Mile', '5k': '5K', '10k': '10K', HM: 'Half', M: 'Marathon' };

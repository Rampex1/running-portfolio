// Number and date formatting shared by every page (no imports).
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
// A PR improvement, signed: −0:11 (U+2212 minus), +0:05; nothing for the first step.
export const delta = (s: number | null): string => (s === null ? '' : `${s < 0 ? '−' : '+'}${time(Math.abs(s))}`);

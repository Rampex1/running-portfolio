// Loaded once per build and shared by the layout and every page; lib/site.ts removes hidden runs.
import { execFileSync } from 'node:child_process';
import { loadSite } from '../lib/site.ts';

export const TZ = process.env.TZ_HOME ?? 'America/Toronto';
export const site = loadSite(process.cwd(), { tz: TZ });
export const BUILD_SHA = (() => {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
})();
export const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

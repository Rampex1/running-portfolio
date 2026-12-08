// data/overrides.json (design §5.2): optional hand corrections. Validated strictly, so a typo fails the build loudly.
import { DISTANCES, type DistanceKey } from './distances.ts';

export type OverridePR = { distance: DistanceKey; time_s: number; date: string; event?: string; url?: string };
export type Overrides = {
  prs?: OverridePR[];
  races?: { add?: string[]; remove?: string[] };
  hidden?: string[];
  upcoming?: { name: string; date: string; distance?: DistanceKey; goal_s?: number };
  ignore_efforts?: { run: string; distance: DistanceKey }[]; // GPS best efforts that are glitches, not performances
  edits?: RunEdit[]; // rare hand corrections to a run the watch got wrong; the sync never touches this file
};
export type RunEdit = { run: string; name?: string; distance_m?: number; moving_s?: number; elapsed_s?: number; splits?: { km: number; s: number; hr?: number }[] };

const KEYS = new Set(DISTANCES.map((d) => d.key));
const EFFORT_KEYS = new Set(DISTANCES.filter((d) => d.bestEffort).map((d) => d.key));
const fail = (what: string): never => {
  throw new Error(`overrides.json: ${what}`);
};
const isDate = (v: unknown) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(v); // rejects 2026-02-30 too
};
const only = (o: Record<string, unknown>, keys: string[], what: string) => {
  for (const k of Object.keys(o)) if (!keys.includes(k)) fail(`unknown ${what} key "${k}"`);
};
const strings = (v: unknown, what: string) => {
  if (v !== undefined && !(Array.isArray(v) && v.every((x) => typeof x === 'string'))) fail(`${what} must be a list of run ids`);
};
const positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function parseOverrides(text: string | null): Overrides {
  if (text === null) return {};
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return fail('not valid JSON');
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) fail('must be an object');
  for (const k of Object.keys(o)) if (!['prs', 'races', 'hidden', 'upcoming', 'ignore_efforts', 'edits'].includes(k)) fail(`unknown key "${k}"`);
  if (o.prs !== undefined) {
    if (!Array.isArray(o.prs)) fail('prs must be a list');
    for (const p of o.prs as Record<string, unknown>[]) {
      if (!p || typeof p !== 'object') fail('each PR must be an object');
      only(p, ['distance', 'time_s', 'date', 'event', 'url'], 'PR');
      if (!KEYS.has(p.distance as DistanceKey)) fail(`unknown PR distance "${String(p.distance)}"`);
      if (p.event !== undefined && typeof p.event !== 'string') fail('PR event must be text');
      if (p.url !== undefined && !(typeof p.url === 'string' && /^https?:\/\//.test(p.url))) fail('PR url must start with http:// or https://');
      if (!positive(p.time_s)) fail(`PR time_s must be > 0`);
      if (!isDate(p.date)) fail(`PR date must be YYYY-MM-DD`);
    }
  }
  const races = o.races as Record<string, unknown> | undefined;
  if (races !== undefined) {
    if (!races || typeof races !== 'object' || Array.isArray(races)) fail('races must be an object');
    for (const k of Object.keys(races)) if (k !== 'add' && k !== 'remove') fail(`unknown races key "${k}"`);
    strings(races.add, 'races.add');
    strings(races.remove, 'races.remove');
  }
  strings(o.hidden, 'hidden');
  const u = o.upcoming as Record<string, unknown> | undefined;
  if (u !== undefined) {
    if (!u || typeof u !== 'object' || typeof u.name !== 'string' || !u.name.trim() || !isDate(u.date)) fail('upcoming needs a name and a YYYY-MM-DD date');
    only(u, ['name', 'date', 'distance', 'goal_s'], 'upcoming');
    if (u.distance !== undefined && !KEYS.has(u.distance as DistanceKey)) fail(`unknown upcoming distance "${String(u.distance)}"`);
    if (u.goal_s !== undefined && !positive(u.goal_s)) fail('upcoming goal_s must be > 0');
  }
  if (o.ignore_efforts !== undefined) {
    if (!Array.isArray(o.ignore_efforts)) fail('ignore_efforts must be a list');
    for (const e of o.ignore_efforts as Record<string, unknown>[]) {
      if (!e || typeof e !== 'object' || Array.isArray(e)) fail('each ignore_efforts entry must be an object');
      only(e, ['run', 'distance'], 'ignore_efforts');
      if (typeof e.run !== 'string' || !e.run.trim()) fail('ignore_efforts run must be a run id');
      if (!EFFORT_KEYS.has(e.distance as DistanceKey)) fail(`ignore_efforts distance "${String(e.distance)}" is not a GPS best-effort distance`);
    }
  }
  if (o.edits !== undefined) {
    if (!Array.isArray(o.edits)) fail('edits must be a list');
    for (const e of o.edits as Record<string, unknown>[]) {
      if (!e || typeof e !== 'object' || Array.isArray(e)) fail('each edit must be an object');
      only(e, ['run', 'name', 'distance_m', 'moving_s', 'elapsed_s', 'splits'], 'edit');
      if (typeof e.run !== 'string' || !e.run.trim()) fail('edit run must be a run id');
      if (e.name !== undefined && !(typeof e.name === 'string' && e.name.trim())) fail('edit name must be text');
      for (const k of ['distance_m', 'moving_s', 'elapsed_s']) if (e[k] !== undefined && !positive(e[k])) fail(`edit ${k} must be > 0`);
      if (e.splits !== undefined) {
        if (!Array.isArray(e.splits) || !e.splits.length) fail('edit splits must be a non-empty list');
        for (const s of e.splits as Record<string, unknown>[]) {
          if (!s || typeof s !== 'object') fail('each split must be an object');
          only(s, ['km', 's', 'hr'], 'split');
          if (!positive(s.km) || !positive(s.s) || (s.hr !== undefined && !positive(s.hr))) fail('a split needs km > 0, s > 0 and an optional hr > 0');
        }
      }
    }
  }
  return o as Overrides;
}

// A hand correction replaces only the fields it names (data/overrides.json "edits").
export function editedRuns<T extends { id: string }>(runs: T[], o: Overrides): T[] {
  const edits = new Map((o.edits ?? []).map(({ run, ...fields }) => [run, fields]));
  return runs.map((r) => (edits.has(r.id) ? { ...r, ...edits.get(r.id) } : r));
}

// The build ignores hidden runs even when their file exists (design §5.2).
export function visibleRuns<T extends { id: string }>(runs: T[], o: Overrides): T[] {
  const hidden = new Set(o.hidden ?? []);
  return runs.filter((r) => !hidden.has(r.id));
}

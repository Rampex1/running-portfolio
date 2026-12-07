// Writes .private/endpoints.html: every published route-segment endpoint near home, with the zones and home marked.
// For the author's privacy review only (design §9 M3); the output is git-ignored. Prints no coordinates.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode } from '../lib/polyline.ts';
import type { Zone } from '../lib/privacy.ts';
import type { RunRecord } from '../lib/run.ts';
import type { Place } from '../lib/zones.ts';

const VIEW_M = 3000; // half-width of the plotted area around home
const homes = JSON.parse(readFileSync('.private/home.json', 'utf8')) as Place[];
const zones = JSON.parse(readFileSync('.private/zones.json', 'utf8')) as Zone[];
const home = homes[0]!;
const xy = (p: Place) => [
  (p.lon - home.lon) * 111_320 * Math.cos((home.lat * Math.PI) / 180),
  (p.lat - home.lat) * 111_320,
] as const;
const px = (m: number) => ((m + VIEW_M) / (2 * VIEW_M)) * 800;

const runs = existsSync('data/runs')
  ? readdirSync('data/runs', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.json'))
  : [];
const dots: string[] = [];
let outside = 0;
for (const f of runs) {
  const r = JSON.parse(readFileSync(join('data/runs', f), 'utf8')) as RunRecord;
  for (const seg of r.route ?? []) {
    const pts = decode(seg);
    for (const p of [pts[0], pts[pts.length - 1]]) {
      if (!p) continue;
      const [x, y] = xy({ lat: p[0], lon: p[1] });
      if (Math.abs(x) > VIEW_M || Math.abs(y) > VIEW_M) outside++;
      else dots.push(`<circle cx="${px(x).toFixed(1)}" cy="${px(-y).toFixed(1)}" r="2.5" fill="#d33" fill-opacity=".5"/>`);
    }
  }
}
const rings = zones.map((z) => {
  const [x, y] = xy(z);
  return `<circle cx="${px(x)}" cy="${px(-y)}" r="${(z.radius_m / (2 * VIEW_M)) * 800}" fill="none" stroke="#36c" stroke-dasharray="6 4"/>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800" style="background:#fafafa">
${rings.join('\n')}
${dots.join('\n')}
<path d="M392 400h16M400 392v16" stroke="#000" stroke-width="2"/>
</svg>`;
writeFileSync(
  '.private/endpoints.html',
  `<!doctype html><meta charset="utf-8"><title>Endpoint review</title>
<p>${runs.length} runs. Red: route-segment endpoints within ${VIEW_M / 1000} km of home (${dots.length}); ${outside} further away not shown.
Black cross: home. Dashed: private zones. Look for endpoints clustering in a ring or pattern that points at the cross.</p>${svg}`,
  { mode: 0o600 },
);
console.log(`wrote .private/endpoints.html (${runs.length} runs, ${dots.length} endpoints near home, ${outside} further)`);

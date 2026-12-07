// Adds your home and a randomly offset zone around it to .private/ (git-ignored). Prints no coordinates.
// Run it in your own terminal (not via a chat or a logged shell): it asks for "lat lon" on stdin so they never land
// in shell history.   Usage: node --experimental-strip-types scripts/zone.ts [radius_m=600]
import { createInterface } from 'node:readline/promises';
import type { Zone } from '../lib/privacy.ts';
import { homeInZone, offsetZone, type Place } from '../lib/zones.ts';
import { main, readPrivate, writePrivate } from './paths.ts';

await main(async () => {
  const args = process.argv.slice(2);
  if (args.length > 1) throw new Error('pass coordinates on stdin, not as arguments (usage: zone.ts [radius_m])');
  const radius = args.length ? Number(args[0]) : 600;
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const line = await rl.question('home "lat lon": ');
  rl.close();
  const parts = line.trim().split(/[\s,]+/);
  const [lat, lon] = parts.map(Number);
  const valid = parts.length === 2 && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat!) <= 90 && Math.abs(lon!) <= 180;
  if (!valid || (lat === 0 && lon === 0)) throw new Error('expected "lat lon" in decimal degrees');
  const place = { lat: lat!, lon: lon! };
  const homes = [...readPrivate<Place[]>('home.json', []), place];
  const zones = [...readPrivate<Zone[]>('zones.json', []), offsetZone(place, radius)];
  if (!homeInZone(homes, zones)) throw new Error('zone check failed');
  writePrivate('home.json', JSON.stringify(homes, null, 2) + '\n');
  writePrivate('zones.json', JSON.stringify(zones, null, 2) + '\n');
  console.log(`zone added (${zones.length} total)`);
});

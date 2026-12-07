// Adds a private place and a randomly offset zone around it to .private/ (git-ignored). Prints no coordinates.
// Usage: node --experimental-strip-types scripts/zone.ts <lat> <lon> [radius_m=600]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homeInZone, offsetZone, type Place } from '../lib/zones.ts';
import type { Zone } from '../lib/privacy.ts';

const [lat, lon, radius = 600] = process.argv.slice(2).map(Number);
if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat!) > 90 || Math.abs(lon!) > 180) {
  console.error('usage: zone.ts <lat> <lon> [radius_m=600]');
  process.exit(2);
}
const read = <T>(f: string): T[] => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T[]) : []);
mkdirSync('.private', { recursive: true, mode: 0o700 });
const homes = [...read<Place>('.private/home.json'), { lat: lat!, lon: lon! }];
const zones = [...read<Zone>('.private/zones.json'), offsetZone({ lat: lat!, lon: lon! }, radius)];
if (!homeInZone(homes, zones)) throw new Error('zone check failed');
writeFileSync('.private/home.json', JSON.stringify(homes, null, 2) + '\n', { mode: 0o600 });
writeFileSync('.private/zones.json', JSON.stringify(zones, null, 2) + '\n', { mode: 0o600 });
console.log(`zone added (${zones.length} total)`);

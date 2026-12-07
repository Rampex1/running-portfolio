// Private zones (D10): the centre is offset at random so home is well inside the circle but not at its centre.
import { haversineM } from './geo.ts';
import type { Zone } from './privacy.ts';

export type Place = { lat: number; lon: number };

const M_PER_DEG = 111_320;

export function offsetZone(place: Place, radius_m: number, rand: () => number = Math.random): Zone {
  if (!(radius_m >= 400)) throw new Error('zone radius must be at least 400 m');
  const angle = 2 * Math.PI * rand();
  const r = (radius_m - 200) * Math.sqrt(rand()); // uniform over the disc
  return {
    lat: place.lat + (r * Math.cos(angle)) / M_PER_DEG,
    lon: place.lon + (r * Math.sin(angle)) / (M_PER_DEG * Math.cos((place.lat * Math.PI) / 180)),
    radius_m,
  };
}

// Every home lies at least `margin` inside some zone.
export function homeInZone(homes: Place[], zones: Zone[], margin = 200): boolean {
  return homes.every((h) => zones.some((z) => haversineM(h, z) <= z.radius_m - margin));
}

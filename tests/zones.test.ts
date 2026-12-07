import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offsetZone, homeInZone } from '../lib/zones.ts';
import { validateZones, type Zone } from '../lib/privacy.ts';
import { distM, toLatLon, ORIGIN } from './helpers/fit.ts';

const M_PER_DEG = 111_320;
const HOME = { lat: 45.5, lon: -73.6 };

/** rand that returns the given values in order. */
function seq(...vals: number[]): () => number {
  let i = 0;
  return () => {
    if (i >= vals.length) throw new Error('rand called too often');
    return vals[i++]!;
  };
}

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} != ${b}`);

test('offsetZone: rand 0 then 1 puts the centre (radius - 200) m due north', () => {
  const z = offsetZone(HOME, 600, seq(0, 1));
  near(z.lat, HOME.lat + 400 / M_PER_DEG, 'lat');
  near(z.lon, HOME.lon, 'lon');
  assert.equal(z.radius_m, 600);
});

test('offsetZone: rand 0.25 then 0.25 puts the centre half of (radius - 200) m due east', () => {
  const z = offsetZone(HOME, 600, seq(0.25, 0.25));
  near(z.lat, HOME.lat, 'lat');
  near(z.lon, HOME.lon + 200 / (M_PER_DEG * Math.cos((HOME.lat * Math.PI) / 180)), 'lon');
  assert.equal(z.radius_m, 600);
});

test('offsetZone: rand 0.5 then 0.25 puts the centre half of (radius - 200) m due south', () => {
  const z = offsetZone(HOME, 800, seq(0.5, 0.25));
  near(z.lat, HOME.lat - 300 / M_PER_DEG, 'lat');
  near(z.lon, HOME.lon, 'lon');
  assert.equal(z.radius_m, 800);
});

test('offsetZone: over 1,000 random draws home is always <= radius - 200 m from the centre', () => {
  for (const radius of [400, 600, 1000]) {
    for (let i = 0; i < 1000; i++) {
      const z = offsetZone(HOME, radius);
      const d = distM(HOME, z);
      assert.ok(d <= radius - 200, `draw ${i}: home ${d.toFixed(2)} m from centre (radius ${radius})`);
      assert.equal(z.radius_m, radius);
    }
  }
});

test('offsetZone produces a zone that validateZones accepts', () => {
  assert.doesNotThrow(() => validateZones([offsetZone(HOME, 600)]));
});

test('offsetZone: radius 399 throws', () => {
  assert.throws(() => offsetZone(HOME, 399));
});

test('offsetZone: radius 400 is allowed (disc of 200 m)', () => {
  const z = offsetZone(HOME, 400, seq(0.5, 1));
  near(z.lat, HOME.lat - 200 / M_PER_DEG, 'lat');
  near(z.lon, HOME.lon, 'lon');
  assert.equal(z.radius_m, 400);
});

// Zone centred on ORIGIN; a home d m due north of it (toLatLon is exact for a pure north offset under haversine).
const ZONE: Zone = { ...ORIGIN, radius_m: 600 };
const homeAt = (d: number) => toLatLon(0, d, ORIGIN);

test('homeInZone: true with a 200 m margin (home at radius - 200.5 m)', () => {
  assert.equal(homeInZone([homeAt(600 - 200 - 0.5)], [ZONE]), true);
});

test('homeInZone: false with a 199 m margin (home at radius - 199 m)', () => {
  assert.equal(homeInZone([homeAt(600 - 199)], [ZONE]), false);
});

test('homeInZone: a custom margin is honoured', () => {
  assert.equal(homeInZone([homeAt(300)], [ZONE], 299.5), true);
  assert.equal(homeInZone([homeAt(300)], [ZONE], 301), false);
});

test('homeInZone: false when any home is outside every zone', () => {
  const far = toLatLon(5000, 5000, ORIGIN);
  assert.equal(homeInZone([homeAt(100), far], [ZONE]), false);
});

test('homeInZone: true when each home sits inside a different zone', () => {
  const other = toLatLon(10_000, 0, ORIGIN);
  const zones: Zone[] = [ZONE, { ...other, radius_m: 600 }];
  assert.equal(homeInZone([homeAt(100), toLatLon(10_000, -100, ORIGIN)], zones), true);
});

test('homeInZone: false with no zones', () => {
  assert.equal(homeInZone([HOME], []), false);
});

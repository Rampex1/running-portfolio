import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haversineM, semicirclesToDeg } from '../lib/geo.ts';

test('haversine of 0.001 degrees of latitude is about 111 m', () => {
  const d = haversineM({ lat: 45, lon: -73 }, { lat: 45.001, lon: -73 });
  assert.ok(Math.abs(d - 111) <= 0.5, `got ${d}`);
});

test('haversine of a point to itself is 0', () => {
  assert.equal(haversineM({ lat: 45, lon: -73 }, { lat: 45, lon: -73 }), 0);
});

test('haversine is symmetric', () => {
  const a = { lat: 45.5, lon: -73.6 };
  const b = { lat: 45.51, lon: -73.55 };
  assert.equal(haversineM(a, b), haversineM(b, a));
});

test('haversine across the antimeridian is short, not half the globe', () => {
  const d = haversineM({ lat: 0, lon: 179.999 }, { lat: 0, lon: -179.999 });
  assert.ok(d > 200 && d < 250, `got ${d}`);
});

test('semicircles 2^31 is 180 degrees', () => {
  assert.equal(semicirclesToDeg(2 ** 31), 180);
});

test('semicircles convert linearly, including negatives and 0', () => {
  assert.equal(semicirclesToDeg(0), 0);
  assert.equal(semicirclesToDeg(2 ** 30), 90);
  assert.equal(semicirclesToDeg(-(2 ** 31)), -180);
});

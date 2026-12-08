import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode } from '../lib/polyline.ts';

const GOOGLE: [number, number][] = [
  [38.5, -120.2],
  [40.7, -120.95],
  [43.252, -126.453],
];
const GOOGLE_STR = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

function assertClose(actual: [number, number][], expected: [number, number][], tol: number): void {
  assert.equal(actual.length, expected.length);
  actual.forEach(([lat, lon], i) => {
    const [elat, elon] = expected[i]!;
    assert.ok(Math.abs(lat - elat) <= tol && Math.abs(lon - elon) <= tol, `point ${i}: ${lat},${lon} vs ${elat},${elon}`);
  });
}

test("encode matches Google's known vector", () => {
  assert.equal(encode(GOOGLE), GOOGLE_STR);
});

test("decode matches Google's known vector", () => {
  assertClose(decode(GOOGLE_STR), GOOGLE, 1e-9);
});

test('round-trip of arbitrary points is within 1e-5', () => {
  const pts: [number, number][] = [
    [45.508888, -73.561668],
    [45.5089, -73.56167],
    [-33.868820, 151.209290],
    [0, 0],
    [89.99999, -179.99999],
    [-89.99999, 179.99999],
  ];
  assertClose(decode(encode(pts)), pts, 1e-5);
});

test('empty input encodes to an empty string and decodes back to []', () => {
  assert.equal(encode([]), '');
  assert.deepEqual(decode(''), []);
});

test('a single [0, 0] encodes to ??', () => {
  assert.equal(encode([[0, 0]]), '??');
});

test('precision 6 round-trips within 1e-6 and differs from precision 5', () => {
  const pts: [number, number][] = [
    [45.5088881, -73.5616683],
    [45.5092347, -73.5601234],
  ];
  assertClose(decode(encode(pts, 6), 6), pts, 1e-6);
  assert.notEqual(encode(pts, 6), encode(pts, 5));
});

test('a long route round-trips without accumulating drift', () => {
  const pts: [number, number][] = [];
  for (let i = 0; i < 5000; i++) pts.push([45 + i * 0.0000371, -73 + Math.sin(i / 50) * 0.01]);
  assertClose(decode(encode(pts)), pts, 1e-5);
});

// ---- M8 ----
test('decode(encode(points)) round-trips to 5 decimals with negative coordinates and a lon sign flip at the antimeridian', () => {
  const pts: [number, number][] = [
    [-12.34567, -45.67891],
    [-12.3, -179.99998],
    [-12.29, 179.99997],
    [-11.9, 179.5],
    [3.14159, -0.00001],
  ];
  const back = decode(encode(pts));
  assert.equal(back.length, pts.length);
  back.forEach(([lat, lon], i) => {
    assert.equal(lat.toFixed(5), pts[i]![0].toFixed(5), `lat ${i}`);
    assert.equal(lon.toFixed(5), pts[i]![1].toFixed(5), `lon ${i}`);
  });
});

test("decode('') is []", () => {
  assert.deepEqual(decode(''), []);
});

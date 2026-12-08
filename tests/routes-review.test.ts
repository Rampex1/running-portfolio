// M12 review fixes (synthetic coordinates only): RDP keeps the far end of an out-and-back, and a place picture is framed
// on where most runs go, so one long outing doesn't shrink the streets run every week.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeShape, simplify } from '../lib/home.ts';
import { encode } from '../lib/polyline.ts';
import { placeShape } from '../lib/routes.ts';

test('simplify keeps a point that lies beyond the end of its chord', () => {
  assert.deepEqual(simplify([[0, 0], [10, 0], [5, 0]], 0.5), [[0, 0], [10, 0], [5, 0]]);
});

test('an out-and-back on one road keeps its turnaround: the thumbnail spans the box, not a dot', () => {
  const out: [number, number][] = Array.from({ length: 300 }, (_, i) => [10 + i * 0.0002, 20]);
  const back = [...out].reverse().map(([lat, lon]) => [lat - 0.00045, lon + 0.0002] as [number, number]); // the other side of the road
  const d = routeShape([encode([...out, ...back])], 96, 96, 6, 0.5)!;
  const ys = [...d.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
  assert.ok(Math.max(...ys) - Math.min(...ys) > 60, `vertical span ${Math.max(...ys) - Math.min(...ys)} px: ${d}`);
});

test('placeShape frames on runs, not points: one long outing among 20 local loops does not set the frame', () => {
  const loop = (i: number): [number, number][] => Array.from({ length: 40 }, (_, j) => {
    const a = (j / 39) * 2 * Math.PI;
    return [10 + 0.004 * Math.sin(a) + i * 1e-5, 20 + 0.004 * Math.cos(a)];
  });
  const local = Array.from({ length: 20 }, (_, i) => [encode(loop(i))]);
  const long = [encode(Array.from({ length: 2000 }, (_, j) => [10 + j * 0.0001, 20] as [number, number]))]; // 22 km north
  const alone = placeShape(local, 300);
  const withLong = placeShape([...local, long], 300);
  assert.ok(Math.abs(withLong.h - alone.h) <= 2, `h ${alone.h} → ${withLong.h}`);
  for (const d of withLong.paths) for (const m of d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)) {
    assert.ok(Number(m[1]) <= withLong.w && Number(m[2]) <= withLong.h, 'a point outside the frame was drawn');
  }
});

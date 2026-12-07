import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { importRuns } from '../lib/importer.ts';
import type { ArchiveEntry } from '../lib/strava.ts';
import type { Zone } from '../lib/privacy.ts';
import { decode } from '../lib/polyline.ts';
import { makeFit, loopRoute, lineRoute, distM, FAR_ZONE, ZONE_ON_LINE } from './helpers/fit.ts';
import type { FitPoint, LatLon } from './helpers/fit.ts';

const TZ = 'America/Toronto';
const ZONES: Zone[] = [FAR_ZONE];

const fit = (start: string, points: FitPoint[] = loopRoute(), distance_m = 5000) =>
  makeFit({ start: new Date(start), points, totals: { distance_m } });

const noGps = (): FitPoint[] => loopRoute().map(({ t, dist }) => ({ t, dist }));

const entry = (id: string, file = `activities/${id}.fit`, over: Partial<ArchiveEntry> = {}): ArchiveEntry => ({
  id,
  name: `Run ${id}`,
  type: 'Run',
  file,
  ...over,
});

type Opts = Parameters<typeof importRuns>[0];

function run(entries: ArchiveEntry[], files: Record<string, Uint8Array>, over: Partial<Opts> = {}) {
  return importRuns({
    entries,
    read: (f) => files[f] ?? null,
    existing: [],
    hidden: [],
    zones: ZONES,
    tz: TZ,
    ...over,
  });
}

const counts = (c: Partial<ReturnType<typeof importRuns>['counts']>) => ({
  imported: 0,
  hidden: 0,
  nonFit: 0,
  duplicate: 0,
  failed: [],
  ...c,
});

test('one .fit and one .fit.gz both import', () => {
  const out = run([entry('101'), entry('102', 'activities/102.fit.gz')], {
    'activities/101.fit': fit('2026-03-10T12:00:00Z'),
    'activities/102.fit.gz': gzipSync(fit('2026-03-12T12:00:00Z')),
  });
  assert.deepEqual(out.counts, counts({ imported: 2 }));
  assert.deepEqual(
    out.records.map((r) => r.record.id),
    ['import-101', 'import-102'],
  );
  for (const { record } of out.records) assert.equal(record.distance_m, 5000);
});

test('the id is import-<Activity ID>, the Strava name passes through, source is import', () => {
  const out = run([entry('9876543210', undefined, { name: 'Lachine loop, "easy"' })], {
    'activities/9876543210.fit': fit('2026-06-01T10:00:00Z'),
  });
  const { record } = out.records[0]!;
  assert.equal(record.id, 'import-9876543210');
  assert.equal(record.name, 'Lachine loop, "easy"');
  assert.equal(record.source, 'import');
});

test('path is data/runs/<local YYYY>/import-<id>.json', () => {
  const out = run([entry('5')], { 'activities/5.fit': fit('2026-06-01T10:00:00Z') });
  assert.equal(out.records[0]!.path, 'data/runs/2026/import-5.json');
});

test('the path year is local: Dec 31 23:30 in Toronto (Jan 1 UTC) goes under the earlier year', () => {
  const out = run([entry('6')], { 'activities/6.fit': fit('2027-01-01T04:30:00Z') });
  const { path, record } = out.records[0]!;
  assert.equal(path, 'data/runs/2026/import-6.json');
  assert.equal(record.start, '2026-12-31T23:30:00-05:00');
});

test('sport comes from the Strava type and GPS: Run+GPS run, Trail Run trail, Virtual Run and no-GPS Run treadmill', () => {
  const out = run(
    [
      entry('1'),
      entry('2', undefined, { type: 'Trail Run' }),
      entry('3', undefined, { type: 'Virtual Run' }),
      entry('4'),
    ],
    {
      'activities/1.fit': fit('2026-04-01T12:00:00Z'),
      'activities/2.fit': fit('2026-04-02T12:00:00Z'),
      'activities/3.fit': fit('2026-04-03T12:00:00Z', noGps()),
      'activities/4.fit': fit('2026-04-04T12:00:00Z', noGps()),
    },
  );
  assert.deepEqual(
    out.records.map((r) => [r.record.id, r.record.sport]),
    [
      ['import-1', 'run'],
      ['import-2', 'trail'],
      ['import-3', 'treadmill'],
      ['import-4', 'treadmill'],
    ],
  );
  assert.equal(out.records[3]!.record.route, null);
});

test('a hidden id is skipped and counted', () => {
  let reads = 0;
  const files = { 'activities/7.fit': fit('2026-05-01T12:00:00Z'), 'activities/8.fit': fit('2026-05-02T12:00:00Z') };
  const out = run([entry('7'), entry('8')], files, {
    hidden: ['import-7'],
    read: (f) => (reads++, files[f as keyof typeof files] ?? null),
  });
  assert.deepEqual(out.counts, counts({ imported: 1, hidden: 1 }));
  assert.deepEqual(
    out.records.map((r) => r.record.id),
    ['import-8'],
  );
  assert.equal(reads, 1, 'a hidden entry is never read');
});

test("a .gpx, a .tcx.gz and a '' file all count as nonFit", () => {
  const out = run([entry('10', 'activities/10.gpx'), entry('11', 'activities/11.tcx.gz'), entry('12', ''), entry('13')], {
    'activities/10.gpx': new TextEncoder().encode('<gpx/>'),
    'activities/11.tcx.gz': gzipSync(new TextEncoder().encode('<tcx/>')),
    'activities/13.fit': fit('2026-05-03T12:00:00Z'),
  });
  assert.deepEqual(out.counts, counts({ imported: 1, nonFit: 3 }));
});

test('a duplicate of an existing record (+30 s, +0.5 %) is skipped and counted', () => {
  const out = run([entry('20')], { 'activities/20.fit': fit('2026-03-10T12:00:00Z') }, {
    // 2026-03-10T12:00:00Z is 08:00:00 EDT; the existing COROS record starts 30 s later and is 0.5 % longer.
    existing: [{ id: 'coros-1', start: '2026-03-10T08:00:30-04:00', distance_m: 5025 }],
  });
  assert.deepEqual(out.counts, counts({ duplicate: 1 }));
  assert.deepEqual(out.records, []);
});

test('a non-matching existing record does not block the import', () => {
  const out = run([entry('21')], { 'activities/21.fit': fit('2026-03-10T12:00:00Z') }, {
    existing: [{ id: 'coros-2', start: '2026-03-10T09:00:00-04:00', distance_m: 5000 }],
  });
  assert.deepEqual(out.counts, counts({ imported: 1 }));
});

test('a duplicate inside the same batch is skipped; the first one wins', () => {
  const bytes = fit('2026-03-11T12:00:00Z');
  const out = run([entry('30'), entry('31')], { 'activities/30.fit': bytes, 'activities/31.fit': bytes });
  assert.deepEqual(out.counts, counts({ imported: 1, duplicate: 1 }));
  assert.deepEqual(
    out.records.map((r) => r.record.id),
    ['import-30'],
  );
});

test('a corrupt FIT counts as failed and the rest still import', () => {
  const good = fit('2026-07-01T12:00:00Z');
  const out = run([entry('40'), entry('41'), entry('42')], {
    'activities/40.fit': good,
    'activities/41.fit': good.slice(0, Math.floor(good.length / 2)),
    'activities/42.fit': fit('2026-07-02T12:00:00Z'),
  });
  assert.deepEqual(out.counts, counts({ imported: 2, failed: ['41'] }));
  assert.deepEqual(
    out.records.map((r) => r.record.id),
    ['import-40', 'import-42'],
  );
});

test('a .fit.gz that is not valid gzip counts as failed and the rest still import', () => {
  const out = run([entry('43', 'activities/43.fit.gz'), entry('44')], {
    'activities/43.fit.gz': new Uint8Array([1, 2, 3, 4]),
    'activities/44.fit': fit('2026-07-03T12:00:00Z'),
  });
  assert.deepEqual(out.counts, counts({ imported: 1, failed: ['43'] }));
});

test('read returning null counts as failed', () => {
  const out = run([entry('50'), entry('51')], { 'activities/51.fit': fit('2026-08-01T12:00:00Z') });
  assert.deepEqual(out.counts, counts({ imported: 1, failed: ['50'] }));
});

test('no zones throws before any file is read or record built', () => {
  let reads = 0;
  const files = { 'activities/60.fit': fit('2026-09-01T12:00:00Z') };
  const read = (f: string) => (reads++, files[f as keyof typeof files] ?? null);
  assert.throws(() => run([entry('60')], files, { zones: [], read }));
  assert.throws(() => run([entry('60')], files, { zones: [{ ...FAR_ZONE, radius_m: 100 }], read }));
  assert.equal(reads, 0);
});

test('no zones throws even with no entries', () => {
  assert.throws(() => run([], {}, { zones: [] }));
});

test("every record's decoded route is >= 200 m from its raw first and last fix, and outside every zone", () => {
  const routes = { '70': loopRoute(), '71': lineRoute() };
  const zones: Zone[] = [FAR_ZONE, ZONE_ON_LINE];
  const out = run([entry('70'), entry('71')], {
    'activities/70.fit': fit('2026-10-01T12:00:00Z', routes['70']),
    'activities/71.fit': fit('2026-10-02T12:00:00Z', routes['71'], 6000),
  }, { zones });
  assert.equal(out.records.length, 2);
  for (const { record } of out.records) {
    const pts = routes[record.id.slice('import-'.length) as keyof typeof routes];
    const first: LatLon = pts[0]!;
    const last: LatLon = pts.at(-1)!;
    assert.ok(record.route && record.route.length > 0, `${record.id} has a route`);
    for (const seg of record.route) {
      for (const [lat, lon] of decode(seg)) {
        const p = { lat, lon };
        assert.ok(distM(p, first) >= 200, `${record.id}: point ${distM(p, first).toFixed(1)} m from first fix`);
        assert.ok(distM(p, last) >= 200, `${record.id}: point ${distM(p, last).toFixed(1)} m from last fix`);
        for (const z of zones) assert.ok(distM(p, z) >= z.radius_m, `${record.id}: point inside a zone`);
      }
    }
  }
});

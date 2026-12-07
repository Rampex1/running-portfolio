// Review round (M3): id validation, Virtual Run routes, BOM, failure reasons.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importRuns } from '../lib/importer.ts';
import { activityTypes, archiveEntries, type ArchiveEntry } from '../lib/strava.ts';
import { makeFit, loopRoute, FAR_ZONE } from './helpers/fit.ts';

const fit = (start: string, sport = 'running') => makeFit({ start: new Date(start), sport, points: loopRoute(), totals: { distance_m: 5000 } });
const run = (entries: ArchiveEntry[], files: Record<string, Uint8Array>) =>
  importRuns({ entries, read: (f) => files[f] ?? null, existing: [], hidden: [], zones: [FAR_ZONE], tz: 'America/Toronto' });
const e = (id: string, type = 'Run', file = `activities/${id}.fit`): ArchiveEntry => ({ id, name: 'n', type, file });

test('a non-numeric activity id is rejected and never becomes a path', () => {
  const out = run([e('../../escape'), e('7')], { 'activities/../../escape.fit': fit('2026-03-01T12:00:00Z'), 'activities/7.fit': fit('2026-03-02T12:00:00Z') });
  assert.deepEqual(out.records.map((r) => r.path), ['data/runs/2026/import-7.json']);
  assert.deepEqual(out.counts.failed, ['../../escape']);
  assert.equal(out.failedBy['bad-id'], 1);
});

test('a Virtual Run with GPS publishes no route', () => {
  const out = run([e('8', 'Virtual Run')], { 'activities/8.fit': fit('2026-03-01T12:00:00Z') });
  assert.equal(out.records[0]!.record.route, null);
  assert.equal(out.records[0]!.record.sport, 'treadmill');
});

test('failures are counted by reason, never by message', () => {
  const out = run([e('1'), e('2', 'Run', 'activities/2.fit.gz'), e('3'), e('4')], {
    'activities/2.fit.gz': new Uint8Array([1, 2, 3]),
    'activities/3.fit': new Uint8Array([9, 9, 9, 9]),
    'activities/4.fit': fit('2026-03-01T12:00:00Z', 'cycling'),
  });
  assert.deepEqual(out.failedBy, { 'missing-file': 1, 'bad-gzip': 1, 'bad-fit': 1, 'not-running': 1 });
});

test('a UTF-8 BOM before the header is ignored', () => {
  const csv = '﻿Activity ID,Activity Name,Activity Type,Filename\n5,a,Run,activities/5.fit\n';
  assert.deepEqual(archiveEntries(csv).map((x) => x.id), ['5']);
});

test('activityTypes tallies every type, including ones not imported', () => {
  const csv = 'Activity ID,Activity Name,Activity Type,Filename\n1,a,Run,f\n2,b,Ride,f\n3,c,Run,f\n';
  assert.deepEqual(activityTypes(csv), { Run: 2, Ride: 1 });
});

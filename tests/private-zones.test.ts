// The design's LOCAL check (§5.7): runs only where .private/ exists (never in CI). Never prints coordinates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { validateZones, type Zone } from '../lib/privacy.ts';
import { homeInZone, type Place } from '../lib/zones.ts';

const HOME = new URL('../.private/home.json', import.meta.url);
const ZONES = new URL('../.private/zones.json', import.meta.url);
const exists = existsSync(HOME) && existsSync(ZONES);

test('local private zones are valid and every home is >= 200 m inside one', { skip: !exists }, () => {
  const homes = JSON.parse(readFileSync(HOME, 'utf8')) as Place[];
  const zones = JSON.parse(readFileSync(ZONES, 'utf8')) as Zone[];
  assert.ok(Array.isArray(homes) && homes.length > 0, '.private/home.json has no places');
  let invalid = false;
  try {
    validateZones(zones);
  } catch {
    invalid = true;
  }
  assert.ok(!invalid, '.private/zones.json fails validateZones');
  assert.ok(homeInZone(homes, zones), 'a home is not at least 200 m inside any zone');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yyyymmdd, describeShape, fitHeaderInfo, sportCodes } from '../lib/spike.ts';

// yyyymmdd

test('yyyymmdd defaults to America/Toronto (previous day late UTC night)', () => {
  assert.equal(yyyymmdd(new Date('2026-12-07T03:00:00Z')), '20261206');
});

test('yyyymmdd uses the given time zone', () => {
  assert.equal(yyyymmdd(new Date('2026-12-07T03:00:00Z'), 'UTC'), '20261207');
});

test('yyyymmdd zero-pads month and day', () => {
  assert.equal(yyyymmdd(new Date('2026-01-05T12:00:00Z'), 'UTC'), '20260105');
});

// describeShape

const sample = {
  token: 'SECRET123',
  link: 'https://example.com/a.fit',
  nested: { n: 5, list: [{ x: true }] },
};

type AnyShape = any;

test('describeShape output contains no string values', () => {
  const json = JSON.stringify(describeShape(sample));
  assert.ok(!json.includes('SECRET123'), json);
  assert.ok(!json.includes('example.com'), json);
});

test('describeShape marks URL strings with looksLikeUrl true', () => {
  const s: AnyShape = describeShape(sample);
  assert.equal(s.link.type, 'string');
  assert.equal(s.link.looksLikeUrl, true);
});

test('describeShape reports string length and looksLikeUrl false for non-URLs', () => {
  const s: AnyShape = describeShape(sample);
  assert.deepEqual(s.token, { type: 'string', length: 9, looksLikeUrl: false });
});

test('describeShape describes arrays with length and first item shape', () => {
  const s: AnyShape = describeShape(sample);
  assert.equal(s.nested.list.type, 'array');
  assert.equal(s.nested.list.length, 1);
  assert.deepEqual(s.nested.list.items, { x: { type: 'boolean' } });
});

test('describeShape describes numbers and null by type', () => {
  const s: AnyShape = describeShape({ n: 5, z: null });
  assert.deepEqual(s, { n: { type: 'number' }, z: { type: 'null' } });
});

test('describeShape handles an empty array', () => {
  const s: AnyShape = describeShape([]);
  assert.equal(s.type, 'array');
  assert.equal(s.length, 0);
});

// fitHeaderInfo

function fitHeader(headerSize: number, dataSize: number, sig = '.FIT'): Uint8Array {
  const buf = new Uint8Array(headerSize);
  buf[0] = headerSize;
  buf[1] = 0x10;
  new DataView(buf.buffer).setUint32(4, dataSize, true);
  for (let i = 0; i < 4; i++) buf[8 + i] = sig.charCodeAt(i);
  return buf;
}

test('fitHeaderInfo accepts a valid 14-byte header and reads data size', () => {
  assert.deepEqual(fitHeaderInfo(fitHeader(14, 1234)), { valid: true, dataSize: 1234 });
});

test('fitHeaderInfo accepts a valid 12-byte header', () => {
  assert.deepEqual(fitHeaderInfo(fitHeader(12, 99)), { valid: true, dataSize: 99 });
});

test('fitHeaderInfo reads a large little-endian data size', () => {
  assert.deepEqual(fitHeaderInfo(fitHeader(14, 0xfffffffe)), { valid: true, dataSize: 0xfffffffe });
});

test('fitHeaderInfo rejects bytes without the .FIT signature', () => {
  const buf = new Uint8Array([14, 0x10, 0x55, 0x08, 0xd2, 0x04, 0, 0, 0x41, 0x42, 0x43, 0x44, 0x7f, 0x13]);
  assert.equal(fitHeaderInfo(buf).valid, false);
});

test('fitHeaderInfo rejects a header size other than 12 or 14', () => {
  const buf = new Uint8Array(20);
  buf.set(fitHeader(14, 1234));
  buf[0] = 20;
  assert.equal(fitHeaderInfo(buf).valid, false);
});

test('fitHeaderInfo rejects a buffer too short for a header', () => {
  assert.equal(fitHeaderInfo(new Uint8Array(5)).valid, false);
});

test('fitHeaderInfo rejects an empty buffer', () => {
  assert.equal(fitHeaderInfo(new Uint8Array(0)).valid, false);
});

// sportCodes

test('sportCodes returns distinct codes in ascending order', () => {
  assert.deepEqual(sportCodes('1. Sport(100) — a\n2. Sport(102) — b\n3. Sport(100) — c'), [100, 102]);
});

test('sportCodes sorts numerically, not lexically', () => {
  assert.deepEqual(sportCodes('Sport(200) Sport(8) Sport(31)'), [8, 31, 200]);
});

test('sportCodes returns an empty array for empty text', () => {
  assert.deepEqual(sportCodes(''), []);
});

test('sportCodes ignores text without Sport(n) markers', () => {
  assert.deepEqual(sportCodes('Run 100 km, Sport() and Sport(abc)'), []);
});

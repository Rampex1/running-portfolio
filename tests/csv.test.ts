import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../lib/csv.ts';

test('headers map to keys, one record per data row', () => {
  assert.deepEqual(parseCsv('a,b\n1,2\n3,4'), [
    { a: '1', b: '2' },
    { a: '3', b: '4' },
  ]);
});

test('a quoted comma stays inside the field', () => {
  assert.deepEqual(parseCsv('name,n\n"Run, easy",1'), [{ name: 'Run, easy', n: '1' }]);
});

test('an escaped quote "" becomes one quote', () => {
  assert.deepEqual(parseCsv('name\n"He said ""hi"""'), [{ name: 'He said "hi"' }]);
});

test('a newline inside quotes stays inside the field', () => {
  assert.deepEqual(parseCsv('name,n\n"line1\nline2",1\n'), [{ name: 'line1\nline2', n: '1' }]);
});

test('CRLF line endings leave no \\r in headers or values', () => {
  assert.deepEqual(parseCsv('a,b\r\n1,2\r\n3,4\r\n'), [
    { a: '1', b: '2' },
    { a: '3', b: '4' },
  ]);
});

test('a trailing newline adds no empty row', () => {
  assert.deepEqual(parseCsv('a\n1\n'), [{ a: '1' }]);
});

test("an empty field gives '' (middle and last column)", () => {
  assert.deepEqual(parseCsv('a,b,c\n1,,3\n4,5,\n'), [
    { a: '1', b: '', c: '3' },
    { a: '4', b: '5', c: '' },
  ]);
});

test('a quoted empty field gives empty string', () => {
  assert.deepEqual(parseCsv('a,b\n"",2'), [{ a: '', b: '2' }]);
});

test('a header-only file gives no rows', () => {
  assert.deepEqual(parseCsv('a,b\n'), []);
});

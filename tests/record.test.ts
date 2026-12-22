import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buyingRecord, compareRecords, recordKey } from '../src/core/record.ts';
import { M, rates } from './helpers.ts';

test('counts buying years only inside the five-year window', () => {
  const r = buyingRecord([90 * M, 90 * M, 0, 5 * M, null, 7 * M, 0], 6);
  assert.equal(r.years, 2);
  assert.equal(r.last, false);
  assert.equal(r.total, 12 * M);
});

test('never looks past the chosen year', () => {
  const past = [1 * M, 2 * M, 3 * M, 4 * M, 5 * M];
  assert.deepEqual(buyingRecord([...past, 999 * M, 999 * M], 4), buyingRecord([...past, 0, null], 4));
});

test('zero, negative, missing and tiny amounts are not buying years', () => {
  assert.equal(buyingRecord([0, -800 * M, null, 999_999, 1 * M], 4).years, 1);
});

test('one giant deal moves the peak share but not the typical year', () => {
  const r = buyingRecord([10 * M, 12 * M, 9000 * M, 11 * M, 13 * M], 4);
  assert.equal(r.typical, 12 * M);
  assert.equal(r.quietest, 10 * M);
  assert.equal(r.peakIndex, 2);
  assert.ok(r.peakShare > 0.99);
});

test('typical year is the midpoint of an even number of buying years', () => {
  assert.equal(buyingRecord([0, 10 * M, 20 * M, 40 * M, 80 * M], 4).typical, 30 * M);
});

test('record groups split at the documented floors', () => {
  const five = (q: number) => recordKey(buyingRecord([q, 900 * M, 900 * M, 900 * M, 900 * M], 4));
  assert.equal(five(9.99 * M), '5of5|last-year|under10M');
  assert.equal(five(10 * M), '5of5|last-year|10M+');
  assert.equal(five(50 * M), '5of5|last-year|50M+');
  assert.equal(recordKey(buyingRecord([0, 900 * M, 900 * M, 900 * M, 0], 4)), '3of5|not-last-year|10M+');
  assert.equal(recordKey(buyingRecord([0, 0, 0, 0, 0], 4)), 'none');
});

test('higher repeat rate wins, then the higher quiet year', () => {
  const steady = buyingRecord([60 * M, 60 * M, 60 * M, 60 * M, 60 * M], 4);
  const steadier = buyingRecord([70 * M, 70 * M, 70 * M, 70 * M, 70 * M], 4);
  const oneOff = buyingRecord([0, 0, 0, 0, 9000 * M], 4);
  assert.deepEqual([oneOff, steady, steadier].sort((a, b) => compareRecords(rates, a, b)), [steadier, steady, oneOff]);
});

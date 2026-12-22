import assert from 'node:assert/strict';
import { test } from 'node:test';
import { interval, precisionAt, seeded, type Ranked } from '../scripts/metrics.ts';

const list = (hits: number[], ties?: number[]): Ranked[] => hits.map((h, i) => ({ id: i, hit: h === 1, tie: ties ? ties[i]! : i }));

test('precision counts hits in the top k', () => {
  assert.equal(precisionAt(2, list([1, 0, 1, 1])), 0.5);
  assert.equal(precisionAt(4, list([1, 0, 1, 1])), 0.75);
});

test('a tie across the cut-off scores its average, not a lucky order', () => {
  assert.equal(precisionAt(2, list([1, 1, 0, 0], [0, 0, 0, 0])), 0.5);
  assert.equal(precisionAt(2, list([1, 1, 0], [0, 1, 1])), 0.75);
});

test('too few companies gives no score', () => {
  assert.equal(precisionAt(5, list([1, 1])), null);
});

test('bootstrap weights repeat and drop companies', () => {
  assert.equal(precisionAt(2, list([1, 0, 0]), [2, 1, 0]), 1);
  assert.equal(precisionAt(2, list([1, 0, 1]), [0, 1, 1]), 0.5);
});

test('interval covers the middle 95%, and the generator repeats', () => {
  assert.deepEqual(interval(Array.from({ length: 1001 }, (_, i) => i)), [25, 975]);
  const a = seeded(7);
  const b = seeded(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

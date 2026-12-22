import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstFiled, lastAnnual, pickFact, yearToDate, type ConceptFact } from '../scripts/facts.ts';
import { bestName, cleanName, sameName } from '../scripts/names.ts';

const fact = (val: number, accn = 'a') => ({ accn, cik: 1, entityName: 'X', start: '2024-01-01', end: '2024-12-31', val });
const row = (start: string, end: string, val: number, filed: string, accn = filed): ConceptFact => ({ start, end, val, filed, accn, form: '10-Q' });

test('prefers the main tag and never adds tags together', () => {
  assert.equal(pickFact([{ tag: 1, fact: fact(70) }, { tag: 0, fact: fact(50) }]).val, 50);
});

test('a payment under a second tag beats a zero under the first, and is marked', () => {
  const p = pickFact([{ tag: 0, fact: fact(0) }, { tag: 1, fact: fact(70, 'b') }]);
  assert.deepEqual([p.val, p.tag, p.accn, p.overrodeZero], [70, 1, 'b', true]);
});

test('keeps a negative figure as filed when nothing better exists', () => {
  assert.equal(pickFact([{ tag: 0, fact: fact(-789) }]).val, -789);
});

test('first filed value is the earliest filing for exactly the same period', () => {
  const facts = [row('2024-01-01', '2024-12-31', 9, '2026-02-01'), row('2024-01-01', '2024-12-31', 5, '2025-02-01'), row('2024-01-01', '2024-06-30', 1, '2024-08-01')];
  assert.equal(firstFiled(facts, { start: '2024-01-01', end: '2024-12-31' }), 5);
  assert.equal(firstFiled(facts, { start: '2023-01-01', end: '2023-12-31' }), null);
});

test('a quarterly report cannot override the annual figure', () => {
  const facts = [
    { ...row('2025-01-01', '2025-12-31', 7000, '2026-02-19'), form: '10-K' },
    { ...row('2025-01-01', '2025-12-31', 1831, '2026-04-23'), form: '10-Q' },
  ];
  assert.equal(lastAnnual(facts, { start: '2025-01-01', end: '2025-12-31' })!.val, 7000);
  assert.equal(lastAnnual(facts.slice(1), { start: '2025-01-01', end: '2025-12-31' }), null);
});

test('year to date takes the longest running total and ignores single quarters', () => {
  const facts = [
    row('2026-01-01', '2026-03-31', 10, '2026-05-01'),
    row('2026-01-01', '2026-09-30', 45, '2026-11-01'),
    row('2026-07-01', '2026-09-30', 20, '2026-11-01'),
    row('2025-01-01', '2025-12-31', 99, '2026-02-01'),
  ];
  assert.deepEqual(yearToDate(facts, '2025-12-31'), [45, '2026-01-01', '2026-09-30', '2026-11-01']);
  assert.equal(yearToDate(facts.slice(3), '2025-12-31'), null);
  assert.equal(yearToDate(facts, ''), null);
});

test('names lose EDGAR suffixes and shouting, but short initials stay', () => {
  assert.equal(cleanName('ROLLINS, INC.'), 'Rollins, Inc.');
  assert.equal(cleanName('AAR CORP'), 'AAR Corp');
  assert.equal(cleanName('PULTEGROUP INC/MI/'), 'Pultegroup Inc');
  assert.equal(cleanName('EMCOR Group, Inc.'), 'EMCOR Group, Inc.');
  assert.equal(cleanName('CASEY’S GENERAL STORES, INC.'), 'Casey’s General Stores, Inc.');
  assert.equal(cleanName("CAMPBELL'S Co"), "Campbell's Co");
  assert.equal(cleanName('Quad/Graphics, Inc.'), 'Quad/Graphics, Inc.');
  assert.equal(cleanName('Alight, Inc. / Delaware'), 'Alight, Inc.');
  assert.equal(bestName('BUILDERS FIRSTSOURCE, INC.', 'Builders FirstSource, Inc.'), 'Builders FirstSource, Inc.');
  assert.equal(bestName('MODINE MANUFACTURING COMPANY', 'MODEXUS SOLUTIONS, INC.'), 'Modexus Solutions, Inc.');
  assert.equal(bestName('Rollins, Inc.', 'ROLLINS INC'), 'Rollins, Inc.');
  assert.equal(bestName('ROLLINS, INC.', ''), 'Rollins, Inc.');
  assert.ok(sameName('ROLLINS INC', 'Rollins, Inc.'));
  assert.ok(!sameName('Modine Manufacturing Co', 'Modexus Solutions, Inc.'));
});

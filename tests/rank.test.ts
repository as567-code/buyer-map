import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldMatch, INDUSTRIES, industryById, PLACED } from '../src/core/industries.ts';
import { distanceFit, latestRevenue, rankBuyers, sizeFit } from '../src/core/rank.ts';
import { milesBetween, STATES } from '../src/core/states.ts';
import { buyer, END, M, rates } from './helpers.ts';

const seller = { industry: 'hvac', state: 'TX', revenue: 20 * M };

test('score is repeat rate x field x size x distance', () => {
  const [near] = rankBuyers([buyer({ sic: '7340', state: 'TX' })], seller, rates, END);
  assert.equal(near!.field, 'near');
  assert.ok(Math.abs(near!.score - 100 * 0.8 * 0.7 * 1 * 1) < 1e-9);
});

test('distance lowers the score itself, not just the note beside it', () => {
  const [home, away] = [buyer({ cik: 1, state: 'TX' }), buyer({ cik: 2, state: 'NY' })];
  const list = rankBuyers([away, home], seller, rates, END);
  assert.deepEqual(list.map((s) => s.company.cik), [1, 2]);
  assert.ok(Math.abs(list[1]!.score - list[0]!.score * distanceFit('TX', 'NY').factor) < 1e-9);
});

test('a steady buyer outranks a bigger one-off', () => {
  const steady = buyer({ cik: 1 });
  const oneOff = buyer({ cik: 2, spend: [0, 0, 0, 0, 0, 0, 0, 0, 0, 9000 * M] });
  assert.deepEqual(rankBuyers([oneOff, steady], seller, rates, END).map((s) => s.company.cik), [1, 2]);
});

test('leaves out unrelated fields and companies with no recent purchase', () => {
  const list = rankBuyers([buyer({ cik: 1, sic: '2834' }), buyer({ cik: 2, spend: [50 * M, 0, 0, 0, 0, 0, 0, 0, 0, 0] }), buyer({ cik: 3, sic: '' })], seller, rates, END);
  assert.equal(list.length, 0);
});

test('ranking as of an earlier year ignores everything later', () => {
  const a = buyer();
  const b = buyer({ spend: a.spend.map((v, i) => (i > 7 ? 5000 * M : v)), revenue: a.revenue.map((v, i) => (i > 7 ? 1 : v)) });
  assert.deepEqual(rankBuyers([a], seller, rates, 7)[0]!.score, rankBuyers([b], seller, rates, 7)[0]!.score);
});

test('ties go to the higher quiet year, then the lower company number, whatever the input order', () => {
  const a = buyer({ cik: 5 });
  const b = buyer({ cik: 4 });
  const c = buyer({ cik: 9, spend: [0, 0, 0, 0, 0, 25 * M, 30 * M, 40 * M, 50 * M, 60 * M] });
  for (const order of [[a, b, c], [c, b, a]]) assert.deepEqual(rankBuyers(order, seller, rates, END).map((s) => s.company.cik), [9, 4, 5]);
});

test('size fit steps', () => {
  const s = 20 * M;
  assert.equal(sizeFit(4 * M, null, s)[0], 'too-small');
  assert.equal(sizeFit(5 * M, null, s)[0], 'tight');
  assert.equal(sizeFit(20 * M, null, s)[0], 'fits');
  assert.equal(sizeFit(2000 * M, null, s)[0], 'fits');
  assert.equal(sizeFit(2001 * M, null, s)[0], 'large');
  assert.equal(sizeFit(20_001 * M, null, s)[0], 'very-large');
  assert.equal(sizeFit(100 * M, 19 * M, s)[0], 'buyer-smaller');
});

test('distance takes off at most a tenth', () => {
  assert.deepEqual(distanceFit('TX', 'TX'), { miles: 0, factor: 1 });
  assert.deepEqual(distanceFit('', 'NY'), { miles: null, factor: 1 });
  assert.deepEqual(distanceFit('TX', ''), { miles: null, factor: 0.9 });
  assert.equal(distanceFit('FL', 'AK').factor, 0.9);
  const ok = distanceFit('TX', 'OK');
  assert.ok(ok.miles! > 250 && ok.miles! < 350, String(ok.miles));
});

test('distance is symmetric and covers every state', () => {
  assert.equal(Object.keys(STATES).length, 51);
  assert.equal(milesBetween('NY', 'CA'), milesBetween('CA', 'NY'));
  assert.ok(milesBetween('NY', 'CA')! > 2200 && milesBetween('NY', 'CA')! < 2600);
});

test('uses the latest sales figure, at most two years old', () => {
  assert.equal(latestRevenue(buyer({ revenue: [1, 2, 3, null, null] }), 4), 3);
  assert.equal(latestRevenue(buyer({ revenue: [1, 2, null, null, null] }), 4), null);
});

test('rejects bad sellers', () => {
  assert.throws(() => rankBuyers([], { ...seller, industry: 'nope' }, rates, END), RangeError);
  assert.throws(() => rankBuyers([], { ...seller, revenue: 0 }, rates, END), RangeError);
  assert.throws(() => rankBuyers([], { ...seller, revenue: Number.NaN }, rates, END), RangeError);
});

test('industry map: unique ids, plausible codes, and no code listed as both same and near', () => {
  assert.equal(new Set(INDUSTRIES.map((i) => i.id)).size, INDUSTRIES.length);
  for (const i of INDUSTRIES) {
    for (const code of [...i.same, ...i.near]) assert.match(code, /^\d{2,4}$/);
    for (const code of i.near) assert.ok(!i.same.some((s) => code.startsWith(s)), `${i.id}: ${code}`);
  }
  assert.deepEqual(fieldMatch(industryById('hvac')!, '1731'), { field: 'same' });
  assert.deepEqual(fieldMatch(industryById('hvac')!, '3585'), { field: 'near' });
  assert.equal(fieldMatch(industryById('hvac')!, '6021'), null);
});

test('a hand-placed company matches only the industry it was placed in, and says why', () => {
  for (const p of PLACED) assert.ok(industryById(p.industry), p.name);
  const chemed = buyer({ cik: 19584, sic: '8082', sicName: 'Services-Home Health Care Services' });
  const [s] = rankBuyers([chemed], { ...seller, industry: 'plumbing' }, rates, END);
  assert.deepEqual([s!.field, s!.placed], ['same', 'owns Roto-Rooter']);
  assert.equal(rankBuyers([chemed], seller, rates, END).length, 0);
});

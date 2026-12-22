import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, toCsv } from '../src/core/csv.ts';
import { filingUrl } from '../src/core/dataset.ts';
import { money, reason } from '../src/core/explain.ts';
import { rankBuyers } from '../src/core/rank.ts';
import { readSeller } from '../src/site/query.ts';
import { buyer, dataset, END, M, rates } from './helpers.ts';

const seller = { industry: 'hvac', state: 'TX', revenue: 20 * M };
const why = (over: Parameters<typeof buyer>[0]) => reason(rankBuyers([buyer(over)], seller, rates, END)[0]!, { firstYear: 2016, lastYear: 2025 });

test('money rounds to three figures without odd units', () => {
  assert.deepEqual([1_022_105_000, 279_610_000, 19_198_000, 1_000_000, 999_600, 999_400, 12_345, 950, 0, -789_996_000].map(money),
    ['$1.02B', '$280M', '$19.2M', '$1.00M', '$1.00M', '$999K', '$12.3K', '$950', '$0', '-$790M']);
  assert.equal(money(999_960_000), '$1.00B');
});

test('the sentence matches the record', () => {
  assert.equal(why({}), 'Has bought businesses in each of the last five years, $60.0M in 2025 and never less than $20.0M in a year; same field (electrical contracting).');
  assert.equal(why({ spend: [0, 0, 0, 0, 0, 0, 0, 30 * M, 0, 0] }), 'Has bought in one of the last five years, $30.0M in 2023; same field (electrical contracting).');
  assert.match(why({ spend: [0, 0, 0, 0, 0, 0, 900 * M, 0, 50 * M, 50 * M] }), /three of the last five years, but 90% of the \$1\.00B was spent in 2022/);
  assert.match(why({ spend: [0, 0, 0, 0, 0, 30 * M, 0, 40 * M, 30 * M, 0] }), /\$100M in all, but nothing over \$1M in 2025/);
});

test('CSV cells are quoted, and formulas are disarmed', () => {
  assert.equal(cell('Rollins, "Inc"'), '"Rollins, ""Inc"""');
  assert.equal(cell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(cell('+1'), "'+1");
  assert.equal(cell(-5), '-5');
  assert.equal(cell(null), '');
});

test('CSV has one row per buyer and a value for every column', () => {
  const data = dataset([buyer({ name: 'A, B', spend: [null, 0, 0, 0, 0, 20 * M, 30 * M, 40 * M, 50 * M, 60 * M] })]);
  const csv = toCsv(rankBuyers(data.companies, seller, rates, END), data);
  const [head, row, tail] = csv.split('\r\n');
  const split = (s: string) => s.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.slice(0, -1).length;
  assert.equal(split(row!), split(head!));
  assert.ok(row!.includes('"A, B"') && row!.includes('60000000'));
  assert.equal(tail, '');
});

test('filing links use the accession number with and without dashes', () => {
  assert.equal(filingUrl(84839, '0000084839-26-000008'), 'https://www.sec.gov/Archives/edgar/data/84839/000008483926000008/0000084839-26-000008-index.htm');
});

test('a link in the address bar is honoured, and nonsense falls back to the example', () => {
  assert.deepEqual(readSeller('?industry=food&state=any&revenue=50000000'), { industry: 'food', state: '', revenue: 50 * M });
  assert.deepEqual(readSeller('?industry=<script>&state=ZZ&revenue=-1'), seller);
  assert.deepEqual(readSeller(''), seller);
});

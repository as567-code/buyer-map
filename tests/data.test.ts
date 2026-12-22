// Checks on the committed files themselves, so a bad rebuild can't slip through.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Dataset } from '../src/core/dataset.ts';
import { fieldMatch, INDUSTRIES } from '../src/core/industries.ts';
import { rankBuyers } from '../src/core/rank.ts';
import { buyingRecord, isPurchase, recordKey, type RepeatRates } from '../src/core/record.ts';

const read = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')) as T;
const data = read<Dataset>('data/buyers.json');
const rates = read<RepeatRates>('data/repeat-rates.json');
const panel = read<{ pulled: string; companies: { cik: number; spend: (number | null)[] }[] }>('data/panel.json');
const backtest = read<{ dataPulled: string; repeatRates: { heldOut: RepeatRates }; tuningForecasts: number[]; heldOutForecasts: number[]; heldOut: Record<string, { methods: Record<string, { precision: number; ci: [number, number]; byYear: number[] }> }> }>('results/backtest.json');
const END = data.lastYear - data.firstYear;

test('every figure has a source filing and lines up with its year', () => {
  for (const c of data.companies) {
    assert.equal(c.spend.length, END + 1);
    c.spend.forEach((v, i) => {
      const f = c.facts[i];
      if (v === null) return;
      assert.ok(f, `${c.name} ${data.firstYear + i} has no source`);
      assert.match(f[0], /^\d{10}-\d{2}-\d{6}$/);
      // A frame year is the calendar year holding most of the fiscal year, so its end is within about six months.
      const gap = (Date.parse(f[1]) - Date.parse(`${data.firstYear + i}-12-31`)) / 864e5;
      assert.ok(Math.abs(gap) <= 200, `${c.name} ${f[1]} filed under ${data.firstYear + i}`);
    });
  }
});

test('every listed company bought recently, is in a mapped field, and appears once', () => {
  assert.equal(new Set(data.companies.map((c) => c.cik)).size, data.companies.length);
  for (const c of data.companies) {
    const r = buyingRecord(c.spend, END);
    assert.ok(r.years > 0, c.name);
    assert.ok(rates[recordKey(r)], recordKey(r));
    assert.ok(INDUSTRIES.some((i) => fieldMatch(i, c.sic, c.cik)), c.sic);
  }
});

test('site data and backtest data agree', () => {
  const spend = new Map(panel.companies.map((c) => [c.cik, c.spend]));
  assert.equal(panel.pulled, data.pulled);
  assert.equal(backtest.dataPulled, data.pulled);
  assert.deepEqual(backtest.repeatRates.heldOut, rates);
  for (const c of data.companies) assert.deepEqual(spend.get(c.cik)?.slice(-(END + 1)), c.spend, c.name);
});

test('tuning and held-out years do not overlap, and intervals contain the estimate', () => {
  assert.ok(Math.max(...backtest.tuningForecasts) < Math.min(...backtest.heldOutForecasts));
  assert.ok(backtest.heldOutForecasts.length >= 3);
  for (const k of ['10', '25', '50']) {
    for (const m of Object.values(backtest.heldOut[k]!.methods)) {
      assert.equal(m.byYear.length, backtest.heldOutForecasts.length);
      assert.ok(m.precision >= m.ci[0] && m.precision <= m.ci[1]);
    }
  }
});

test('every industry gives the visitor a usable list', () => {
  for (const i of INDUSTRIES) {
    const list = rankBuyers(data.companies, { industry: i.id, state: 'TX', revenue: 20e6 }, rates, END);
    assert.ok(list.length >= 5, `${i.id}: ${list.length}`);
    assert.ok(list.every((s) => s.score > 0 && s.score <= 100 && s.company.spend.slice(-5).some(isPurchase)));
  }
});

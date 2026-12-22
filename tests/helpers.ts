import type { Buyer, Dataset } from '../src/core/dataset.ts';
import type { RepeatRates } from '../src/core/record.ts';

export const M = 1_000_000;

export function buyer(over: Partial<Buyer> = {}): Buyer {
  const spend = over.spend ?? [0, 0, 0, 0, 0, 20 * M, 30 * M, 40 * M, 50 * M, 60 * M];
  return {
    cik: 1, name: 'Test Co', former: [], ticker: 'TST', sic: '1731', sicName: 'Electrical Work', state: 'TX', country: '',
    spend, revenue: spend.map(() => 500 * M),
    facts: spend.map((v, i) => (v === null ? null : [`0000000001-${String(17 + i)}-000001`, `${2016 + i}-12-31`, 0] as const)),
    ytd: null, annual: null, ...over,
  };
}

export const dataset = (companies: Buyer[]): Dataset => ({ pulled: '2026-12-22', firstYear: 2016, lastYear: 2025, tags: ['PaymentsToAcquireBusinessesNetOfCashAcquired'], companies });
export const END = 9;

export const rates: RepeatRates = {
  '5of5|last-year|50M+': { rate: 0.9, n: 100 },
  '5of5|last-year|10M+': { rate: 0.8, n: 100 },
  '5of5|last-year|under10M': { rate: 0.7, n: 100 },
  '1of5|last-year|10M+': { rate: 0.4, n: 100 },
  '1of5|not-last-year|10M+': { rate: 0.2, n: 100 },
};

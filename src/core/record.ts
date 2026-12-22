import type { Spend } from './types.ts';

/** A year counts as a buying year when at least this much cash went on acquisitions. */
export const MIN_PURCHASE = 1_000_000;
export const WINDOW = 5;

export interface BuyingRecord {
  /** How many of the last five years were buying years. */
  years: number;
  /** Whether the most recent year was one. */
  last: boolean;
  /** Smallest buying-year total: how much it spends even in a slow year. */
  quietest: number;
  /** Median buying-year total. Not moved much by one giant deal. */
  typical: number;
  total: number;
  /** Largest single year as a share of the five-year total. */
  peakShare: number;
  /** Position of the largest year inside the spend array. */
  peakIndex: number;
}

export const isPurchase = (v: number | null | undefined): v is number => v != null && v >= MIN_PURCHASE;

/** Summarises the five years ending at position `end` of a spend array. Looks at nothing after `end`. */
export function buyingRecord(spend: Spend, end: number): BuyingRecord {
  const bought: number[] = [];
  let peakIndex = -1;
  for (let i = Math.max(0, end - WINDOW + 1); i <= end; i++) {
    const v = spend[i];
    if (!isPurchase(v)) continue;
    bought.push(v);
    if (peakIndex < 0 || v > spend[peakIndex]!) peakIndex = i;
  }
  const sorted = [...bought].sort((a, b) => a - b);
  const total = bought.reduce((s, v) => s + v, 0);
  const mid = Math.floor(sorted.length / 2);
  const typical = sorted.length === 0 ? 0 : sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return {
    years: bought.length,
    last: isPurchase(spend[end]),
    quietest: sorted[0] ?? 0,
    typical,
    total,
    peakShare: total > 0 ? sorted[sorted.length - 1]! / total : 0,
    peakIndex,
  };
}

/** Groups companies with the same kind of record, so each group's repeat rate can be measured. */
export function recordKey(r: BuyingRecord): string {
  if (r.years === 0) return 'none';
  const floor = r.quietest >= 50e6 && r.years === WINDOW ? '50M+' : r.quietest >= 10e6 ? '10M+' : 'under10M';
  return `${r.years}of5|${r.last ? 'last-year' : 'not-last-year'}|${floor}`;
}

/** Share of companies in each group that bought again the following year. Measured by scripts/backtest.ts. */
export type RepeatRates = Record<string, { rate: number; n: number }>;

export const repeatRate = (rates: RepeatRates, r: BuyingRecord): { rate: number; n: number } =>
  rates[recordKey(r)] ?? { rate: 0, n: 0 };

/** Orders two records: higher repeat rate first, then the one that spends more in its slowest year. */
export function compareRecords(rates: RepeatRates, a: BuyingRecord, b: BuyingRecord): number {
  return repeatRate(rates, b).rate - repeatRate(rates, a).rate || b.quietest - a.quietest;
}

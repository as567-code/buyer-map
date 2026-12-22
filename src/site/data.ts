import type { Dataset } from '../core/dataset.ts';
import type { RepeatRates } from '../core/record.ts';
import buyers from '../../data/buyers.json';
import rates from '../../data/repeat-rates.json';
import backtest from '../../results/backtest.json';
import cleaning from '../../results/cleaning.json';

export const data = buyers as unknown as Dataset;
export const repeatRates = rates as RepeatRates;
export { backtest, cleaning };

export const END = data.lastYear - data.firstYear;
export const YEARS = Array.from({ length: END + 1 }, (_, i) => data.firstYear + i);
/** Position of the first year that counts towards the score. */
export const SCORED_FROM = END - 4;

export const longDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

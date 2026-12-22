import type { Buyer, Dataset } from './dataset.ts';
import type { Scored, SizeNote } from './rank.ts';
import { WINDOW } from './record.ts';
import { fieldName } from './sic-names.ts';
import { STATES } from './states.ts';

const UNITS = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const;

/** 1234567 becomes "$1.23M": three significant figures, or whole dollars under a thousand. */
export function money(v: number): string {
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  for (const [size, unit] of UNITS) {
    // 999,600 would round to "1000K", so move up a unit once rounding reaches the next one.
    if (a < size * 0.9995) continue;
    const n = Math.max(a / size, 1);
    const digits = n >= 99.95 ? 0 : n >= 9.995 ? 1 : 2;
    return `${sign}$${n.toFixed(digits)}${unit}`;
  }
  return `${sign}$${a.toFixed(0)}`;
}

export const percent = (x: number): string => `${Math.round(x * 100)}%`;

const titleCase = (s: string): string =>
  /[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s(])[a-z]/g, (c) => c.toUpperCase());

/** "Texas", "Ireland", or an empty string when the head office is not on file. */
export const homeOf = (b: Buyer): string => (b.state ? STATES[b.state]!.name : titleCase(b.country));

/** True when one year makes up most of the spending, which looks more like a single deal than a habit. */
export const isLumpy = (s: Scored): boolean => s.record.years >= 2 && s.record.peakShare >= 0.75;

const COUNT = ['none', 'one', 'two', 'three', 'four', 'five'];

/** The single sentence shown with each buyer. Every number in it comes from the record. */
export function reason(s: Scored<Buyer>, data: Pick<Dataset, 'firstYear' | 'lastYear'>): string {
  const { record: r, company: c } = s;
  const how =
    r.years === WINDOW
      ? 'Has bought businesses in each of the last five years'
      : `Has bought in ${COUNT[r.years]} of the last five years`;
  const peakYear = data.firstYear + r.peakIndex;
  let amount: string;
  if (r.years === 1) {
    amount = `${money(r.total)} in ${peakYear}`;
  } else if (isLumpy(s)) {
    amount = `but ${percent(r.peakShare)} of the ${money(r.total)} was spent in ${peakYear}`;
  } else if (r.last) {
    const latest = c.spend[data.lastYear - data.firstYear]!;
    amount = `${money(latest)} in ${data.lastYear} and never less than ${money(r.quietest)} in a ${r.years === WINDOW ? 'year' : 'buying year'}`;
  } else {
    amount = `${money(r.total)} in all, but nothing over $1M in ${data.lastYear}`;
  }
  const field = `${s.field === 'same' ? 'same field' : 'neighboring field'} (${s.placed ?? fieldName(c.sic, c.sicName)})`;
  return `${how}, ${amount}; ${field}.`;
}

export const SIZE_TEXT: Record<SizeNote, string> = {
  fits: 'its typical yearly spending suits a sale this size',
  tight: 'its typical yearly spending is below your annual sales',
  'too-small': 'its typical yearly spending is far below your annual sales',
  large: 'its typical yearly spending is over 100 times your annual sales, so this would be a small deal for it',
  'very-large': 'its typical yearly spending is over 1,000 times your annual sales, so this would barely register',
  'buyer-smaller': 'it has lower annual sales than you do',
};

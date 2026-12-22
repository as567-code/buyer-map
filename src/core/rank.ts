import { fieldMatch, industryById, type Field } from './industries.ts';
import { buyingRecord, repeatRate, type BuyingRecord, type RepeatRates } from './record.ts';
import { milesBetween } from './states.ts';
import type { Company, Seller } from './types.ts';

/** Fit discounts. Judgment calls: no public data says who bought which small company, so these are untested. */
export const FIT = {
  near: 0.7,
  tooSmall: 0.5,
  tight: 0.8,
  large: 0.85,
  veryLarge: 0.7,
  smallerThanSeller: 0.5,
  /** The most distance can take off, reached at 2,500 miles or for a head office outside the US. */
  distance: 0.1,
} as const;

export type SizeNote = 'fits' | 'too-small' | 'tight' | 'large' | 'very-large' | 'buyer-smaller';

export interface Scored<C extends Company = Company> {
  company: C;
  record: BuyingRecord;
  /** Share of companies with this kind of record that bought again the next year, and how many were counted. */
  repeat: { rate: number; n: number };
  field: Field;
  /** Why the company was placed in this field by hand, when its SEC code didn't fit. */
  placed?: string;
  fieldFactor: number;
  size: SizeNote;
  sizeFactor: number;
  /** null when the seller gave no state or the buyer is outside the US. */
  miles: number | null;
  distanceFactor: number;
  /** 0 to 100: repeat rate x field x size x distance. */
  score: number;
}

/** Compares what a buyer spends in a typical buying year with the seller's annual sales. */
export function sizeFit(typical: number, buyerRevenue: number | null, sellerRevenue: number): [SizeNote, number] {
  if (buyerRevenue != null && buyerRevenue < sellerRevenue) return ['buyer-smaller', FIT.smallerThanSeller];
  const ratio = typical / sellerRevenue;
  if (ratio < 0.25) return ['too-small', FIT.tooSmall];
  if (ratio < 1) return ['tight', FIT.tight];
  if (ratio <= 100) return ['fits', 1];
  if (ratio <= 1000) return ['large', FIT.large];
  return ['very-large', FIT.veryLarge];
}

export function distanceFit(sellerState: string, buyerState: string): { miles: number | null; factor: number } {
  if (!sellerState) return { miles: null, factor: 1 };
  const miles = milesBetween(sellerState, buyerState);
  return { miles, factor: 1 - FIT.distance * Math.min(1, (miles ?? 2500) / 2500) };
}

/** Last reported revenue at or before `end`, looking back at most two years. */
export function latestRevenue(c: Company, end: number): number | null {
  for (let i = end; i >= Math.max(0, end - 2); i--) if (c.revenue[i] != null) return c.revenue[i]!;
  return null;
}

/**
 * Ranks companies for one seller using only what was reported up to position `end` of their yearly arrays.
 * Leaves out unrelated fields and companies with no purchase in the last five years.
 */
export function rankBuyers<C extends Company>(companies: readonly C[], seller: Seller, rates: RepeatRates, end: number): Scored<C>[] {
  const industry = industryById(seller.industry);
  if (!industry) throw new RangeError(`Unknown industry: ${seller.industry}`);
  if (!(seller.revenue > 0)) throw new RangeError('Revenue must be above zero');
  const out: Scored<C>[] = [];
  for (const company of companies) {
    const match = fieldMatch(industry, company.sic, company.cik);
    if (!match) continue;
    const { field, placed } = match;
    const record = buyingRecord(company.spend, end);
    if (record.years === 0) continue;
    const repeat = repeatRate(rates, record);
    const fieldFactor = field === 'same' ? 1 : FIT.near;
    const [size, sizeFactor] = sizeFit(record.typical, latestRevenue(company, end), seller.revenue);
    const { miles, factor: distanceFactor } = distanceFit(seller.state, company.state);
    const score = 100 * repeat.rate * fieldFactor * sizeFactor * distanceFactor;
    out.push({ company, record, repeat, field, fieldFactor, size, sizeFactor, miles, distanceFactor, score, ...(placed ? { placed } : {}) });
  }
  return out.sort((a, b) => b.score - a.score || b.record.quietest - a.record.quietest || a.company.cik - b.company.cik);
}

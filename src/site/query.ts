import { useEffect, useState } from 'react';
import { industryById } from '../core/industries.ts';
import { isState } from '../core/states.ts';
import type { Seller } from '../core/types.ts';

export const REVENUES = [5, 7.5, 10, 15, 20, 30, 40, 50, 75, 100].map((m) => m * 1e6);
const DEFAULT: Seller = { industry: 'hvac', state: 'TX', revenue: 20e6 };

/** Reads the seller from the address bar, ignoring anything it doesn't know. */
export function readSeller(search: string): Seller {
  const p = new URLSearchParams(search);
  const industry = p.get('industry') ?? '';
  const state = p.get('state');
  const revenue = Number(p.get('revenue'));
  return {
    industry: industryById(industry) ? industry : DEFAULT.industry,
    state: state === 'any' ? '' : state && isState(state) ? state : DEFAULT.state,
    revenue: REVENUES.includes(revenue) ? revenue : DEFAULT.revenue,
  };
}

/** Keeps the seller in the address bar, so a result can be shared as a link. */
export function useSeller(): [Seller, (change: Partial<Seller>) => void] {
  const [seller, setSeller] = useState(() => readSeller(location.search));
  useEffect(() => {
    const p = new URLSearchParams({ industry: seller.industry, state: seller.state || 'any', revenue: String(seller.revenue) });
    history.replaceState(null, '', `?${p}${location.hash}`);
  }, [seller]);
  return [seller, (change) => setSeller((s) => ({ ...s, ...change }))];
}

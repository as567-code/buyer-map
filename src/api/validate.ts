import { z } from 'zod';
import { industryById } from '../core/industries.ts';
import { isState } from '../core/states.ts';

/** Limits match the site's controls, with some room either side of the $5M to $100M it is built for. */
export const MIN_REVENUE = 1_000_000;
export const MAX_REVENUE = 1_000_000_000;

const wholeNumber = (label: string) => z.string().regex(/^\d{1,12}$/, `${label} must be a whole number`).transform(Number);

export const buyersQuery = z.strictObject({
  industry: z.string({ error: 'industry is required' }).refine((v) => industryById(v) !== undefined, 'Unknown industry. See /api/industries'),
  state: z.string().transform((v) => v.toUpperCase()).refine((v) => v === '' || isState(v), 'state must be a two-letter US state code').default(''),
  revenue: wholeNumber('revenue').refine((v) => v >= MIN_REVENUE && v <= MAX_REVENUE, 'revenue must be between 1000000 and 1000000000 US dollars'),
  field: z.enum(['same', 'any'], { error: 'field must be "same" or "any"' }).default('any'),
  limit: wholeNumber('limit').refine((v) => v >= 1 && v <= 100, 'limit must be between 1 and 100').default(25),
  format: z.enum(['json', 'csv'], { error: 'format must be "json" or "csv"' }).default('json'),
});
export type BuyersQuery = z.infer<typeof buyersQuery>;

export type Parsed = { ok: true; query: BuyersQuery } | { ok: false; problems: { field: string; message: string }[] };

export function parseBuyersQuery(params: URLSearchParams): Parsed {
  const repeated = [...new Set(params.keys())].filter((k) => params.getAll(k).length > 1);
  if (repeated.length) return { ok: false, problems: repeated.map((field) => ({ field, message: 'given more than once' })) };
  const result = buyersQuery.safeParse(Object.fromEntries(params));
  if (result.success) return { ok: true, query: result.data };
  return {
    ok: false,
    problems: result.error.issues.flatMap((i) =>
      i.code === 'unrecognized_keys' ? i.keys.map((field) => ({ field, message: 'not a known parameter' })) : [{ field: i.path.join('.'), message: i.message }],
    ),
  };
}

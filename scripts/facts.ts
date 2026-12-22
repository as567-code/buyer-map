import type { FrameFact } from './tags.ts';

export interface PickedFact { val: number; accn: string; start: string; end: string; tag: number; overrodeZero?: true }

/**
 * Chooses one figure for a company and year. Options come in order of tag preference.
 * A positive figure under a later tag beats a zero under an earlier one: some filers leave the main line
 * at zero and report the payment elsewhere. Figures are never added together.
 */
export function pickFact(options: { tag: number; fact: FrameFact }[]): PickedFact {
  const ordered = [...options].sort((a, b) => a.tag - b.tag);
  const chosen = ordered.find((o) => o.fact.val > 0) ?? ordered[0]!;
  const { val, accn, start = '', end } = chosen.fact;
  const picked: PickedFact = { val, accn, start, end, tag: chosen.tag };
  if (chosen !== ordered[0] && ordered[0]!.fact.val === 0) picked.overrodeZero = true;
  return picked;
}

export interface ConceptFact { start: string; end: string; val: number; accn: string; form: string; filed: string }

/** The value the company first filed for the same period, before any restatement. */
export function firstFiled(facts: ConceptFact[], f: { start: string; end: string }): number | null {
  let best: ConceptFact | null = null;
  for (const x of facts) if (x.start === f.start && x.end === f.end && (!best || x.filed < best.filed)) best = x;
  return best?.val ?? null;
}

/** The value in the most recent annual report for the same period, or null when no annual report has it. */
export function lastAnnual(facts: ConceptFact[], f: { start: string; end: string }): ConceptFact | null {
  let best: ConceptFact | null = null;
  for (const x of facts) if (x.start === f.start && x.end === f.end && /^(10-K|20-F|40-F)/.test(x.form) && (!best || x.filed > best.filed)) best = x;
  return best;
}

/**
 * Spending so far in the fiscal year after the one ending `lastEnd`. Quarterly reports give running
 * totals from the start of the year, so this takes the one that runs latest and never adds quarters.
 */
export function yearToDate(facts: ConceptFact[], lastEnd: string): [val: number, start: string, end: string, accn: string] | null {
  if (!lastEnd) return null;
  const yearStart = Date.parse(lastEnd) + 864e5;
  const candidates = facts.filter((f) => f.end > lastEnd && Math.abs(Date.parse(f.start) - yearStart) <= 7 * 864e5);
  candidates.sort((a, b) => (a.end !== b.end ? (a.end < b.end ? 1 : -1) : a.filed < b.filed ? 1 : -1));
  const f = candidates[0];
  return f ? [f.val, f.start, f.end, f.accn] : null;
}

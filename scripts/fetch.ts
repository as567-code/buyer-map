// Downloads everything the dataset needs from data.sec.gov into .cache/.
//   node scripts/fetch.ts frames       about 250 requests
//   node scripts/fetch.ts companies    SIC code, state, names and filing list per company
//   node scripts/fetch.ts concepts     every value each recent buyer ever filed, with filing dates
import { cik10, each, get, readCached } from './sec.ts';
import { ACQ_TAGS, REVENUE_TAGS, YEARS, framePath, LAST_YEAR, type Frame } from './tags.ts';

const GOODWILL_FLOW = 'GoodwillAcquiredDuringPeriod';

function framePaths(): string[] {
  const paths: string[] = [];
  for (const y of YEARS) {
    for (const t of [...ACQ_TAGS, ...REVENUE_TAGS, GOODWILL_FLOW]) paths.push(framePath(t, `CY${y}`));
    for (const t of ['Assets', 'Goodwill']) paths.push(framePath(t, `CY${y}Q4I`));
  }
  for (const q of ['Q1', 'Q2', 'Q3']) paths.push(framePath(ACQ_TAGS[0], `CY${LAST_YEAR + 1}${q}`));
  return paths;
}

/** Every company with a positive acquisition payment in any year from `from` on. */
function buyers(from: number): number[] {
  const ciks = new Set<number>();
  for (const y of YEARS.filter((y) => y >= from)) {
    for (const t of ACQ_TAGS) {
      for (const f of readCached<Frame>(framePath(t, `CY${y}`))?.data ?? []) if (f.val > 0) ciks.add(f.cik);
    }
  }
  return [...ciks].sort((a, b) => a - b);
}

/** The largest companies by assets each year, needed for the "largest companies" baseline. */
function largest(perYear: number): number[] {
  const ciks = new Set<number>();
  for (const y of YEARS) {
    const rows = readCached<Frame>(framePath('Assets', `CY${y}Q4I`))?.data ?? [];
    for (const f of [...rows].sort((a, b) => b.val - a.val).slice(0, perYear)) ciks.add(f.cik);
  }
  return [...ciks];
}

interface Submissions {
  filings: { recent: Record<string, unknown[]> };
  [k: string]: unknown;
}
/** Keeps the header fields and only the annual and quarterly reports from the filing list. */
function slimSubmissions(s: Submissions): unknown {
  const r = s.filings.recent;
  const keep = (r['form'] as string[]).map((f, i) => (/^(10-K|10-Q|10-KT|20-F|40-F)(\/A)?$/.test(f) ? i : -1)).filter((i) => i >= 0);
  const recent = Object.fromEntries(
    ['accessionNumber', 'form', 'filingDate', 'reportDate', 'primaryDocument'].map((k) => [k, keep.map((i) => r[k]![i])]),
  );
  const { name, sic, sicDescription, tickers, exchanges, formerNames, addresses, stateOfIncorporation, category, entityType, fiscalYearEnd, cik } = s;
  return { cik, name, sic, sicDescription, tickers, exchanges, formerNames, addresses, stateOfIncorporation, category, entityType, fiscalYearEnd, filings: { recent } };
}

const step = process.argv[2] ?? 'all';
if (step === 'frames' || step === 'all') {
  await each(framePaths(), (p) => get(p), 'frames');
  console.log(`companies that ever paid for an acquisition: ${buyers(YEARS[0]!).length}; since ${LAST_YEAR - 4}: ${buyers(LAST_YEAR - 4).length}`);
}
if (step === 'concepts' || step === 'all') {
  // From 2015 on, so the held-out backtest can be rerun on values as first filed.
  await each(buyers(2015), (c) => get(`/api/xbrl/companyconcept/CIK${cik10(c)}/us-gaap/${ACQ_TAGS[0]}.json`), 'concepts');
}
if (step === 'companies' || step === 'all') {
  const recent = buyers(LAST_YEAR - 4);
  const all = [...new Set([...recent, ...buyers(YEARS[0]!), ...largest(400)])];
  await each(all, (c) => get<Submissions>(`/submissions/CIK${cik10(c)}.json`, slimSubmissions), 'companies');
}

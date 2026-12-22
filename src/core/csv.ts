import { companyUrl, filingUrl, type Buyer, type Dataset } from './dataset.ts';
import { homeOf, reason } from './explain.ts';
import type { Scored } from './rank.ts';

/** Quotes a cell when needed, and stops a spreadsheet from running text that looks like a formula. */
export function cell(v: string | number | null): string {
  if (v === null) return '';
  if (typeof v === 'number') return String(v);
  const safe = /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
  return /[",\n\r]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}

export function toCsv(list: readonly Scored<Buyer>[], data: Dataset): string {
  const years = Array.from({ length: data.lastYear - data.firstYear + 1 }, (_, i) => data.firstYear + i);
  const header = [
    'Rank',
    'Company',
    'Ticker',
    'SEC company number (CIK)',
    'Score (0-100)',
    'Buying years out of last 5',
    'Similar records that bought again next year (%)',
    'Similar records counted',
    'Field',
    'SEC industry',
    'Head office',
    'Miles from seller (state centers)',
    'Typical buying year (USD)',
    'Quietest buying year (USD)',
    ...years.map((y) => `Acquisition spending ${y} (USD)`),
    `Filing for ${data.lastYear}`,
    'All annual reports',
    'Why',
  ];
  const rows = list.map((s, i) => {
    const c = s.company;
    const fact = c.facts[data.lastYear - data.firstYear];
    return [
      i + 1,
      c.name,
      c.ticker,
      c.cik,
      Number(s.score.toFixed(1)),
      s.record.years,
      Number((100 * s.repeat.rate).toFixed(1)),
      s.repeat.n,
      s.field === 'same' ? 'Same field' : 'Neighboring field',
      `${c.sic} ${c.sicName}`,
      homeOf(c),
      s.miles === null ? null : Math.round(s.miles),
      s.record.typical,
      s.record.quietest,
      ...c.spend,
      fact ? filingUrl(c.cik, fact[0]) : null,
      companyUrl(c.cik),
      reason(s, data),
    ];
  });
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

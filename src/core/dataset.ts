import type { Company } from './types.ts';

/** One reported figure: accession number of the filing, last day of the fiscal year, index into `tags`. */
export type Fact = readonly [accn: string, end: string, tag: number];

export interface Buyer extends Company {
  /** Earlier names used since the dataset's first year. */
  former: { name: string; until: string }[];
  ticker: string;
  sicName: string;
  /** Head-office country when it is not a US state. */
  country: string;
  /** Aligned with `spend`; null where nothing was reported. */
  facts: (Fact | null)[];
  /** Spending so far in the fiscal year after the last full one. Shown, never scored. */
  ytd: readonly [val: number, start: string, end: string, accn: string] | null;
  /** Latest annual report: accession, main document, period end, form. */
  annual: readonly [accn: string, doc: string, end: string, form: string] | null;
}

export interface Dataset {
  /** Date the SEC responses were downloaded. */
  pulled: string;
  firstYear: number;
  lastYear: number;
  tags: string[];
  companies: Buyer[];
}

/** SEC page listing every document in one filing. */
export const filingUrl = (cik: number, accn: string): string =>
  `https://www.sec.gov/Archives/edgar/data/${cik}/${accn.replaceAll('-', '')}/${accn}-index.htm`;

/** Every value the company ever filed under one tag, straight from the SEC's data service. */
export const rawDataUrl = (cik: number, tag: string): string =>
  `https://data.sec.gov/api/xbrl/companyconcept/CIK${String(cik).padStart(10, '0')}/us-gaap/${tag}.json`;

/** The company's list of annual reports on sec.gov. */
export const companyUrl = (cik: number): string =>
  `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${String(cik).padStart(10, '0')}&type=10-K&owner=exclude&count=40`;

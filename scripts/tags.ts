// Which XBRL tags count as "cash paid to buy businesses", in order of preference.
// For each company and year the first tag with a value is used; tags are never added together,
// because a filer that reports two of them is usually describing the same money twice.
export const ACQ_TAGS = [
  'PaymentsToAcquireBusinessesNetOfCashAcquired',
  'PaymentsToAcquireBusinessesGross',
  'PaymentsToAcquireBusinessesAndInterestInAffiliates',
  'PaymentsToAcquireBusinessTwoNetOfCashAcquired',
] as const;
export type AcqTag = (typeof ACQ_TAGS)[number];

export const REVENUE_TAGS = [
  'Revenues',
  'RevenueFromContractWithCustomerExcludingAssessedTax',
  'RevenueFromContractWithCustomerIncludingAssessedTax',
  'SalesRevenueNet',
  'RevenuesNetOfInterestExpense',
] as const;

export const FIRST_YEAR = 2009;
export const LAST_YEAR = 2025;
export const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

export const framePath = (tag: string, period: string): string => `/api/xbrl/frames/us-gaap/${tag}/USD/${period}.json`;

export interface FrameFact {
  accn: string;
  cik: number;
  entityName: string;
  loc?: string;
  start?: string;
  end: string;
  val: number;
}
export interface Frame {
  tag: string;
  ccp: string;
  data: FrameFact[];
}

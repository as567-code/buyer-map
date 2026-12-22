/** Cash a company reported paying for acquisitions, one entry per year. null = no figure reported. */
export type Spend = readonly (number | null)[];

export interface Company {
  cik: number;
  name: string;
  /** Four-digit industry code the SEC assigns to the company. */
  sic: string;
  /** Two-letter state of the head office, or '' when it is outside the US or unknown. */
  state: string;
  /** US dollars, aligned to the dataset's `firstYear`. */
  spend: Spend;
  /** US dollars, same alignment. */
  revenue: Spend;
}

export interface Seller {
  industry: string;
  /** Two-letter state, or '' for "anywhere". */
  state: string;
  /** Annual sales in US dollars. */
  revenue: number;
}

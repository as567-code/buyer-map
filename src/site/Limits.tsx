import { PLACED } from '../core/industries.ts';
import { FIT } from '../core/rank.ts';
import { percent } from '../core/explain.ts';
import { cleaning } from './data.ts';

const n = (v: number): string => v.toLocaleString('en-US');

export function Limits() {
  const c = cleaning.cleaning;
  return (
    <section className="prose" id="limits" aria-labelledby="limits-title">
      <h2 id="limits-title">What this can’t show</h2>
      <ul>
        <li><strong>Many buyers of small businesses aren’t here.</strong> Private equity firms, family offices, search funds and private companies don’t file these reports. Treat this as the public-company part of a buyer list.</li>
        <li><strong>The size of any single deal.</strong> Companies report one yearly total. $300M could be one deal or sixty.</li>
        <li><strong>What they bought.</strong> Matching is by the buyer’s own SEC industry code, which can be out of date or too broad. A steady buyer in your field may have been buying something else. {PLACED.length} matches were placed by hand where the code was plainly misleading, and each one says so.</li>
        <li><strong>Deals paid for in shares, or under another label.</strong> Only cash reported under four standard tags is counted. Some companies use a tag of their own and look inactive here.</li>
        <li><strong>Whether the field, size and distance discounts are right.</strong> The test covers the buying record. A neighboring field takes off {percent(1 - FIT.near)}, distance at most {percent(FIT.distance)}, and a poor size match up to {percent(1 - FIT.tooSmall)}. Those are judgment calls: no public data says who bought which small company.</li>
      </ul>
      <h3>How the figures were cleaned</h3>
      <p>
        Out of {n(c.companyYearsWithAFigure)} yearly figures, {n(c.negative)} were negative and aren’t counted as buying, because a minus sign can mean either a filing slip or a target that came with more cash than it cost.
        Another {n(c.under1M)} were under $1M. {n(c.moreThanTwiceTotalAssets)} were more than twice the company’s total assets and were dropped as likely unit errors.{' '}
        {n(c.yearlySpendingFromQuarterlyReport)} spending figures and {n(c.yearlyRevenueFromQuarterlyReport)} sales figures came from quarterly reports that gave an amount with full-year dates, which can be a labeling slip.
        For spending, the annual report’s figure was used wherever there was one. The sales figures weren’t used.
        In {n(c.mainTagZeroButOtherTagPositive)} cases the main line said zero while another tag showed a payment, so the payment was used. {n(c.coFilerDuplicatesRemoved)} subsidiaries that filed the same figures as their parent were removed.
        Fiscal years are matched to the calendar year they mostly cover, and every bar shows its real end date.
      </p>
      <p>
        Filers also restate old figures. Of {n(cleaning.restated.companyYearsChecked)} figures checked against the first version filed, {(100 * cleaning.restated.valueChangedShare).toFixed(1)}% had changed,
        and {(100 * cleaning.restated.boughtFlagChangedShare).toFixed(1)}% changed enough to alter whether the year counts as a buying year.
      </p>
    </section>
  );
}

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { filingUrl, type Buyer } from '../core/dataset.ts';
import { homeOf, money, percent } from '../core/explain.ts';
import { latestRevenue, type Scored } from '../core/rank.ts';
import { fieldName } from '../core/sic-names.ts';
import { data, END, longDate } from './data.ts';
import { YearBars } from './YearBars.tsx';

interface Props {
  list: Scored<Buyer>[];
  /** Seller's yearly sales in dollars. */
  sales: number;
  onClose: () => void;
}

export function Compare({ list, sales, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const max = Math.max(1, ...list.flatMap((s) => [...s.company.spend.map((v) => v ?? 0), s.company.ytd?.[0] ?? 0]));

  const rows: [string, (s: Scored<Buyer>) => ReactNode][] = [
    ['Score', (s) => <strong>{s.score.toFixed(1)}</strong>],
    ['Buying years, last five', (s) => `${s.record.years} of 5`],
    ['Similar records that bought again', (s) => percent(s.repeat.rate)],
    ['Total, last five years', (s) => money(s.record.total)],
    ['Typical buying year', (s) => money(s.record.typical)],
    ['Quietest buying year', (s) => money(s.record.quietest)],
    ['Share spent in its biggest year', (s) => percent(s.record.peakShare)],
    ['This year so far', (s) => (s.company.ytd ? `${money(s.company.ytd[0])} to ${longDate(s.company.ytd[2])}` : 'Nothing filed yet')],
    [`Typical year against ${money(sales)} of sales`, (s) => `${(s.record.typical / sales).toFixed(1)} times`],
    ['Its own latest yearly sales', (s) => { const r = latestRevenue(s.company, END); return r === null ? 'Not on file' : money(r); }],
    ['Field', (s) => fieldName(s.company.sic, s.company.sicName)],
    ['Head office', (s) => homeOf(s.company) || 'Not on file'],
    [`${data.lastYear} filing`, (s) => { const f = s.company.facts[END]; return f ? <a href={filingUrl(s.company.cik, f[0])}>Open on sec.gov</a> : 'No figure filed'; }],
  ];

  return (
    <dialog ref={dialog} className="compare" aria-labelledby="compare-title" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <div className="inside">
        <div className="compare-head">
          <h2 id="compare-title">Side by side</h2>
          <button type="button" className="button" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <p className="note">All bars share one scale here, topping out at {money(max)}.</p>
        <div className="scroll" tabIndex={0} role="group" aria-label="Comparison table">
          <table style={{ '--n': list.length } as CSSProperties}>
            <thead>
              <tr>
                <td />
                {list.map((s) => <th key={s.company.cik} scope="col">{s.company.name}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="bars-row">
                <th scope="row">Cash spent buying businesses</th>
                {list.map((s) => <td key={s.company.cik}><YearBars buyer={s.company} max={max} /></td>)}
              </tr>
              {rows.map(([label, value]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {list.map((s) => <td key={s.company.cik}>{value(s)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </dialog>
  );
}

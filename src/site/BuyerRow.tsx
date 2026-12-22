import { useId } from 'react';
import { companyUrl, filingUrl, rawDataUrl, type Buyer } from '../core/dataset.ts';
import { homeOf, percent, reason, SIZE_TEXT } from '../core/explain.ts';
import type { Scored } from '../core/rank.ts';
import { data, END, longDate, YEARS } from './data.ts';
import { YearBars } from './YearBars.tsx';

interface Props {
  rank: number;
  scored: Scored<Buyer>;
  open: boolean;
  onToggle: () => void;
  picked: boolean;
  canPick: boolean;
  onPick: () => void;
}

const factor = (v: number): string => `× ${v.toFixed(2)}`;

export function BuyerRow({ rank, scored: s, open, onToggle, picked, canPick, onPick }: Props) {
  const c = s.company;
  const panel = useId();
  const latest = c.facts[END];
  const place = homeOf(c);
  return (
    <li className={`buyer${picked ? ' picked' : ''}`}>
      <div className="line">
        <label className="pick" title={canPick || picked ? 'Select to compare' : 'Three is the most you can compare'}>
          <input type="checkbox" checked={picked} disabled={!picked && !canPick} onChange={onPick} aria-label={`Compare ${c.name}`} />
        </label>
        <span className="rank">{rank}</span>
        <div className="who">
          <h3>
            {c.name}
            {c.ticker && <span className="ticker"> {c.ticker}</span>}
          </h3>
          <p className="why">{reason(s, data)}</p>
          <p className="links">
            {latest && <a href={filingUrl(c.cik, latest[0])}>{data.lastYear} filing</a>}
            <a href={companyUrl(c.cik)}>All annual reports</a>
            <button type="button" className="link" aria-expanded={open} aria-controls={panel} onClick={onToggle}>
              {open ? 'Hide the working' : 'Show the working'}
            </button>
          </p>
        </div>
        <YearBars buyer={c} />
        <div className="figure repeat">
          <strong>{percent(s.repeat.rate)}</strong>
          <span>bought again</span>
        </div>
        <div className="figure score">
          <strong>{s.score.toFixed(0)}</strong>
          <span>score</span>
        </div>
      </div>
      {open && (
        <div className="working" id={panel}>
          <div>
            <h4>How the score is worked out</h4>
            <table className="sum">
              <tbody>
                <tr>
                  <th scope="row">
                    Buying record. Of {s.repeat.n.toLocaleString('en-US')} past cases with a record like this, this share bought again the next year
                  </th>
                  <td>{(100 * s.repeat.rate).toFixed(1)}</td>
                </tr>
                <tr>
                  <th scope="row">{s.field === 'same' ? 'Same field' : 'Neighboring field'}
                    {s.placed && `. Placed by hand, because its SEC code doesn’t show that it ${/^(an?|the) /.test(s.placed) ? 'is ' : ''}${s.placed}`}
                  </th>
                  <td>{factor(s.fieldFactor)}</td>
                </tr>
                <tr>
                  <th scope="row">Size: {SIZE_TEXT[s.size]}</th>
                  <td>{factor(s.sizeFactor)}</td>
                </tr>
                <tr>
                  <th scope="row">
                    Distance:{' '}
                    {s.distanceFactor === 1 && s.miles === null
                      ? 'no state chosen'
                      : s.miles === 0
                        ? `head office is in ${place}`
                        : s.miles === null
                          ? `head office is ${place ? `in ${place}` : 'not on file'}`
                          : `head office is in ${place}, about ${(Math.round(s.miles / 10) * 10).toLocaleString('en-US')} miles away`}
                  </th>
                  <td>{factor(s.distanceFactor)}</td>
                </tr>
                <tr className="total">
                  <th scope="row">Score</th>
                  <td>{s.score.toFixed(1)}</td>
                </tr>
              </tbody>
            </table>
            {c.former.length > 0 && (
              <p className="note">Filed as {c.former.map((f) => `${f.name} until ${f.until.slice(0, 4)}`).join(' and ')}.</p>
            )}
          </div>
          <div>
            <h4>What it reported, and where</h4>
            <table className="facts">
              <thead>
                <tr>
                  <th scope="col">Fiscal year to</th>
                  <th scope="col">Cash spent buying businesses</th>
                  <th scope="col">Source</th>
                </tr>
              </thead>
              <tbody>
                {c.ytd && (
                  <tr className="sofar">
                    <td>So far, to {longDate(c.ytd[2])}</td>
                    <td>{c.ytd[0].toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}</td>
                    <td><a href={filingUrl(c.cik, c.ytd[3])}>Filing</a></td>
                  </tr>
                )}
                {YEARS.map((y, i) => ({ y, i })).reverse().map(({ y, i }) => {
                  const f = c.facts[i];
                  const v = c.spend[i];
                  return (
                    <tr key={y}>
                      <td>{f ? longDate(f[1]) : y}</td>
                      <td>{v == null ? 'No figure filed' : v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}</td>
                      <td>{f ? <a href={filingUrl(c.cik, f[0])}>Filing</a> : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="note">
              {latest && <a href={rawDataUrl(c.cik, data.tags[latest[2]]!)}>See every figure the SEC holds under this tag</a>}
              {latest ? '. ' : ''}A filing can restate earlier years, so a link may open a later report than the year it describes.
            </p>
          </div>
        </div>
      )}
    </li>
  );
}

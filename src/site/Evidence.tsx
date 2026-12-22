import { percent } from '../core/explain.ts';
import { INDUSTRIES, type Industry } from '../core/industries.ts';
import { backtest, data } from './data.ts';

interface Cell { precision: number; ci: number[]; byYear: number[] }
type Methods = Record<string, Cell>;
interface AtK { methods: Methods; gap: Record<string, { points: number; ci: number[] }> }
type ByK = Record<string, AtK | null>;

const heldOut = backtest.heldOut as unknown as ByK;
const byIndustry = new Map(backtest.industries.map((i) => [i.id, i as unknown as { averagePool: number; baseRate: number; at: ByK }]));

const LABELS: [string, string][] = [
  ['buyingRecord', 'Steadiest buying record'],
  ['spentMostLastYear', 'Spent the most last year'],
  ['boughtLastYear', 'Bought anything last year'],
  ['largestByRevenue', 'Largest by sales'],
  ['largestByAssets', 'Largest by assets'],
];
const KS = ['10', '25', '50'];
const first = backtest.heldOutForecasts[0];
const last = backtest.heldOutForecasts.at(-1);
const range = (ci: number[]): string => `${percent(ci[0]!)} to ${percent(ci[1]!)}`;

/** One line under the question: how this industry's own list did in the test, good or bad. */
export function IndustryCheck({ industry }: { industry: Industry }) {
  const r = byIndustry.get(industry.id)?.at['10'];
  if (!r) return <p className="check">Too few companies have bought in this field to test this list fairly.</p>;
  const outOfTen = (id: string): string => (r.methods[id]!.precision * 10).toFixed(1);
  const [low, high] = r.gap['spentMostLastYear']!.ci as [number, number];
  const verdict = low > 0 ? 'so steadiness wins here' : high < 0 ? 'so the simple pick did better here' : 'too close to call in one industry';
  const all = heldOut['50']!.methods;
  return (
    <p className="check">
      Tested on {first} to {last}: on average, <strong>{outOfTen('asShown')} of the top 10</strong> on this industry’s list bought again the next year.
      Just taking whoever spent the most last year gives {outOfTen('spentMostLastYear')}, {verdict}. Across all companies the gap is clear: {percent(all['buyingRecord']!.precision)}{' '}
      against {percent(all['spentMostLastYear']!.precision)} in the top 50. <a href="#tested">See the test</a>
    </p>
  );
}

function Dots({ k }: { k: string }) {
  const methods = heldOut[k]!.methods;
  return (
    <figure className="dots">
      <figcaption>Top {k}</figcaption>
      {LABELS.map(([id, label]) => {
        const c = methods[id]!;
        return (
          <div key={id} className={`dot-row${id === 'buyingRecord' ? ' ours' : ''}`} title={`95% interval ${range(c.ci)}`}>
            <span className="dot-label">{label}</span>
            <span className="track" aria-hidden="true">
              <span className="whisker" style={{ left: percent(c.ci[0]!), right: `${100 - Math.round(100 * c.ci[1]!)}%` }} />
              <span className="dot" style={{ left: `${100 * c.precision}%` }} />
            </span>
            <span className="dot-value">{percent(c.precision)}</span>
          </div>
        );
      })}
    </figure>
  );
}

export function Evidence() {
  const gap = heldOut['25']!.gap['spentMostLastYear']!;
  const ladder = backtest.repeatByYears.heldOut;
  const open = backtest.openForecast;
  const board = backtest.industryScoreboard;
  const within = backtest.averageAcrossIndustries['10'];
  const avg = within.methods;
  const signed = (x: number): string => (100 * x).toFixed(1);
  return (
    <section className="prose" id="tested" aria-labelledby="tested-title">
      <h2 id="tested-title">Does past buying predict future buying?</h2>
      <p>
        Yes, and steadiness matters more than size. For each year from {first} to {last}, companies were ranked using only earlier years, then checked
        against what they went on to report. The rule was chosen on {backtest.tuningForecasts[0]} to {backtest.tuningForecasts.at(-1)} and not changed afterwards.
      </p>

      <h3>Share that bought again the next year, by buying years in the last five</h3>
      <div className="ladder">
        {ladder.map((r) => (
          <div key={r.years} className="rung">
            <span className="rung-label">{r.years === 0 ? 'None' : `${r.years} of 5`}</span>
            <span className="rung-track"><span className="rung-bar" style={{ width: `${100 * r.rate}%` }} /></span>
            <span className="rung-value"><strong>{percent(r.rate)}</strong> of {r.n.toLocaleString('en-US')}</span>
          </div>
        ))}
      </div>

      <h3>Share of each top list that bought the next year, across all {Math.round(backtest.averageFilers).toLocaleString('en-US')} or so companies filing each year</h3>
      <div className="dots-grid">{KS.map((k) => <Dots key={k} k={k} />)}</div>
      <p className="note">
        Lines show 95% intervals from resampling companies {backtest.bootstrap.draws.toLocaleString('en-US')} times. In the top 25, the buying record beats “spent the most last year” by{' '}
        {(100 * gap.points).toFixed(0)} points ({(100 * gap.ci[0]!).toFixed(0)} to {(100 * gap.ci[1]!).toFixed(0)}). “Bought” means at least $1M in the year. Picked at random, {percent(backtest.baseRate)} would have.
      </p>

      <p>
        The {open.year} forecast is still open. Of the 50 companies here with the steadiest records through {data.lastYear}, {open.boughtSoFar.buyingRecord['50']} have already
        reported at least $1M of acquisition spending this year, against {open.boughtSoFar.spentMostLastYear['50']} of the 50 that spent the most in {data.lastYear}.
      </p>

      <h3>The gap is smaller inside one industry</h3>
      <p>
        Each industry has fewer companies to choose from, so the methods land closer together. Averaged over {within.industries} industries, the buying record gets {percent(avg.buyingRecord)} of
        its top 10 right and “spent the most last year” gets {percent(avg.spentMostLastYear)}. The list shown on this page gets {percent(avg.asShown)}, because it gives up a little accuracy to put
        companies in the seller’s own field first. That is {signed(within.shownOverSpentMost.points)} points over the simple pick on average
        ({signed(within.shownOverSpentMost.ci[0]!)} to {signed(within.shownOverSpentMost.ci[1]!)}). Taken one at a time, it is clearly better in {board.clearlyBetter} {board.clearlyBetter === 1 ? 'industry' : 'industries'}, clearly
        worse in {board.clearlyWorse || 'none'}, and too close to call in {board.tooCloseToCall}.
      </p>
      <details>
        <summary>Results for every industry</summary>
        <div className="scroll" tabIndex={0} role="group" aria-label="Results by industry">
          <table className="by-industry">
            <thead>
              <tr>
                <th scope="col">Industry</th>
                <th scope="col">Past buyers to choose from</th>
                <th scope="col">Bought next year</th>
                <th scope="col">This page’s top 10</th>
                <th scope="col">95% interval</th>
                <th scope="col">Record only</th>
                <th scope="col">Spent most</th>
                <th scope="col">Largest by sales</th>
                <th scope="col">This page’s top 25</th>
                <th scope="col">Top 50</th>
              </tr>
            </thead>
            <tbody>
              {INDUSTRIES.map((ind) => {
                const r = byIndustry.get(ind.id)!;
                const at = (k: string, m: string): string => (r.at[k] ? percent(r.at[k]!.methods[m]!.precision) : 'too few');
                return (
                  <tr key={ind.id}>
                    <th scope="row">{ind.label}</th>
                    <td>{Math.round(r.averagePool)}</td>
                    <td>{percent(r.baseRate)}</td>
                    <td><strong>{at('10', 'asShown')}</strong></td>
                    <td>{r.at['10'] ? range(r.at['10']!.methods['asShown']!.ci) : ''}</td>
                    <td>{at('10', 'buyingRecord')}</td>
                    <td>{at('10', 'spentMostLastYear')}</td>
                    <td>{at('10', 'largestByRevenue')}</td>
                    <td>{at('25', 'asShown')}</td>
                    <td>{at('50', 'asShown')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

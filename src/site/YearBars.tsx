import { money } from '../core/explain.ts';
import type { Buyer } from '../core/dataset.ts';
import { data, END, longDate, SCORED_FROM, YEARS } from './data.ts';

interface Props {
  buyer: Buyer;
  /** Top of the scale in dollars. Defaults to this company's own largest year. */
  max?: number;
}

function describe(buyer: Buyer, i: number): string {
  const v = buyer.spend[i];
  const end = buyer.facts[i]?.[1];
  const when = end ? `Year to ${longDate(end)}` : String(YEARS[i]);
  if (v == null) return `${YEARS[i]}: no figure filed`;
  if (v < 0) return `${when}: filed as ${money(v)}, not counted as buying`;
  if (v === 0) return `${when}: filed as zero`;
  return `${when}: ${money(v)}`;
}

/** Ten yearly bars in fixed columns, so years line up from one company to the next. */
export function YearBars({ buyer, max }: Props) {
  const top = max ?? Math.max(1, ...buyer.spend.map((v) => v ?? 0), buyer.ytd?.[0] ?? 0);
  const height = (v: number): string => `${Math.max(3, (100 * v) / top)}%`;
  const peak = Math.max(...buyer.spend.map((v) => v ?? 0));
  const ytd = buyer.ytd;
  const summary = `Cash spent on acquisitions by year: ${YEARS.map((y, i) => `${y} ${buyer.spend[i] == null ? 'no figure' : money(buyer.spend[i]!)}`).join(', ')}.`;
  return (
    <div className="bars" role="img" aria-label={summary}>
      {YEARS.map((y, i) => {
        const v = buyer.spend[i];
        const labelled = !max && v != null && v === peak && v > 0;
        const kind = v == null ? 'none' : v <= 0 ? 'zero' : i < SCORED_FROM ? 'earlier' : 'scored';
        return (
          <div key={y} className="slot" data-tip={describe(buyer, i)} data-side={i < 3 ? 'left' : i > 7 ? 'right' : undefined}>
            <div className="well">
              <div className={`bar ${kind}`} style={kind === 'earlier' || kind === 'scored' ? { height: height(v!) } : undefined}>
                {labelled && <span className="peak">{money(v)}</span>}
              </div>
            </div>
            <span className="tick">{`'${String(y).slice(2)}`}</span>
          </div>
        );
      })}
      <div
        className="slot partial"
        data-side="right"
        data-tip={ytd ? `${longDate(ytd[1])} to ${longDate(ytd[2])}: ${money(ytd[0])}, not scored` : `${data.lastYear + 1}: nothing filed yet under the main tag`}
      >
        <div className="well">{ytd && ytd[0] > 0 && <div className="bar sofar" style={{ height: height(ytd[0]) }} />}</div>
        <span className="tick">{`'${String(YEARS[END]! + 1).slice(2)}`}</span>
      </div>
    </div>
  );
}

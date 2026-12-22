import { useMemo, useState } from 'react';
import { toCsv } from '../core/csv.ts';
import { INDUSTRIES, industryById } from '../core/industries.ts';
import { rankBuyers } from '../core/rank.ts';
import { STATES } from '../core/states.ts';
import { BuyerRow } from './BuyerRow.tsx';
import { Compare } from './Compare.tsx';
import { data, END, longDate, repeatRates, SCORED_FROM, YEARS } from './data.ts';
import { Evidence, IndustryCheck } from './Evidence.tsx';
import { Limits } from './Limits.tsx';
import { REVENUES, useSeller } from './query.ts';

const FIRST_PAGE = 15;
const article = (label: string): string => (/^(HVAC|IT |[AEIO])/.test(label) ? 'an' : 'a');

export function App() {
  const [seller, change] = useSeller();
  const [sameOnly, setSameOnly] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [comparing, setComparing] = useState(false);

  const industry = industryById(seller.industry)!;
  const ranked = useMemo(() => rankBuyers(data.companies, seller, repeatRates, END), [seller]);
  const list = sameOnly ? ranked.filter((s) => s.field === 'same') : ranked;
  const shown = showAll ? list : list.slice(0, FIRST_PAGE);
  const chosen = ranked.filter((s) => picked.includes(s.company.cik));
  const sameCount = ranked.filter((s) => s.field === 'same').length;

  const update = (next: Parameters<typeof change>[0]): void => {
    change(next);
    setShowAll(false);
    if (next.industry) {
      setPicked([]);
      setOpen(null);
    }
  };
  const pick = (cik: number): void => setPicked((p) => (p.includes(cik) ? p.filter((x) => x !== cik) : [...p, cik]));

  const download = (): void => {
    // The byte-order mark makes Excel read the file as UTF-8.
    const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(list, data)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `buyers-${seller.industry}-${seller.state || 'any-state'}-${seller.revenue / 1e6}M.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <header className="top">
        <span className="brand">buyer-map</span>
        <nav aria-label="Page sections">
          <a href="#tested">How it was tested</a>
          <a href="#limits">What it can’t show</a>
        </nav>
      </header>

      <main>
        <section className="ask" aria-labelledby="title">
          <h1 id="title">Which public companies have bought in your field before?</h1>
          <p className="sentence">
            I’m selling {article(industry.label)}{' '}
            <select aria-label="Industry" value={seller.industry} onChange={(e) => update({ industry: e.target.value })}>
              {INDUSTRIES.map((i) => (
                <option key={i.id} value={i.id}>{i.label}</option>
              ))}
            </select>{' '}
            business in{' '}
            <select aria-label="State" value={seller.state} onChange={(e) => update({ state: e.target.value })}>
              <option value="">any state</option>
              {Object.entries(STATES).map(([code, s]) => (
                <option key={code} value={code}>{s.name}</option>
              ))}
            </select>{' '}
            with{' '}
            <select aria-label="Yearly sales" value={seller.revenue} onChange={(e) => update({ revenue: Number(e.target.value) })}>
              {REVENUES.map((r) => (
                <option key={r} value={r}>{`$${r / 1e6}M`}</option>
              ))}
            </select>{' '}
            in yearly sales.
          </p>
          <p className="answer" role="status">
            {ranked.length} public companies in this field or next to it have spent cash buying businesses in the last five years.{' '}
            {sameCount} {sameCount === 1 ? 'is' : 'are'} in the same field. The ones with the steadiest record come first.
          </p>
          <IndustryCheck industry={industry} />
        </section>

        <section className="sheet" aria-label="Ranked buyers">
          <div className="tools">
            <label className="toggle">
              <input type="checkbox" checked={sameOnly} onChange={(e) => setSameOnly(e.target.checked)} />
              Same field only
            </label>
            <p className="key">
              <span><i className="swatch scored" />last five years, scored</span>
              <span><i className="swatch earlier" />earlier</span>
              <span><i className="swatch sofar" />{data.lastYear + 1} so far</span>
            </p>
            <button type="button" className="button" onClick={download} disabled={list.length === 0}>
              Download CSV
            </button>
          </div>
          <div className="columns" aria-hidden="true">
            <span className="c-who">Company and its record</span>
            <span className="c-bars">
              <span>Cash spent buying businesses, each on its own scale</span>
              <span className="axis">
                {[...YEARS, data.lastYear + 1].map((y, i) => (
                  <span key={y} className={i > END ? 'partial' : i < SCORED_FROM ? 'dim' : ''}>{`'${String(y).slice(2)}`}</span>
                ))}
              </span>
            </span>
            <span className="c-num">Similar records that bought again</span>
            <span className="c-num">Score of 100</span>
          </div>
          {shown.length === 0 ? (
            <p className="empty">No company in exactly this field bought anything in the last five years. Untick “Same field only” to see neighboring fields.</p>
          ) : (
            <ol className="list">
              {shown.map((s, i) => (
                <BuyerRow
                  key={s.company.cik}
                  rank={i + 1}
                  scored={s}
                  open={open === s.company.cik}
                  onToggle={() => setOpen((o) => (o === s.company.cik ? null : s.company.cik))}
                  picked={picked.includes(s.company.cik)}
                  canPick={picked.length < 3}
                  onPick={() => pick(s.company.cik)}
                />
              ))}
            </ol>
          )}
          {list.length > FIRST_PAGE && (
            <button type="button" className="more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? `Show the first ${FIRST_PAGE}` : `Show all ${list.length}`}
            </button>
          )}
        </section>

        <Evidence />
        <Limits />
      </main>

      <footer>
        <p>
          Independent project by Aditya Swaroop, not affiliated with OffDeal or any company listed here. Built with Claude Code.{' '}
          <a href="https://github.com/as567-code/buyer-map">Code, tests and data</a>
        </p>
        <p>
          Figures come from company filings through the SEC’s public data service, downloaded {longDate(data.pulled)}. This describes past spending. It
          isn’t investment advice, and it doesn’t mean any company wants to buy a business now.
        </p>
      </footer>

      {picked.length > 0 && (
        <div className="tray" role="region" aria-label="Companies to compare">
          <p>{picked.length === 1 ? `${chosen[0]?.company.name ?? 'One company'} selected. Pick one or two more to compare.` : `${picked.length} selected`}</p>
          <button type="button" className="link" onClick={() => setPicked([])}>Clear</button>
          <button type="button" className="button solid" disabled={picked.length < 2} onClick={() => setComparing(true)}>
            Compare
          </button>
        </div>
      )}
      {comparing && chosen.length > 1 && <Compare list={chosen} sales={seller.revenue} onClose={() => setComparing(false)} />}
    </>
  );
}

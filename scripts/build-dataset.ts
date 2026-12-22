// Turns the cached SEC responses into two committed files:
//   data/panel.json   every company that ever reported buying a business, 2009-2025, for the backtest
//   data/buyers.json  companies that bought in the last five years and still file, for the site and API
// It also writes results/cleaning.json: how many figures each cleaning rule touched.
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, cachePath, cik10, isCached, readCached } from './sec.ts';
import { ACQ_TAGS, FIRST_YEAR, LAST_YEAR, REVENUE_TAGS, YEARS, framePath, type Frame } from './tags.ts';
import { buyingRecord, isPurchase, MIN_PURCHASE } from '../src/core/record.ts';
import { fieldMatch, INDUSTRIES } from '../src/core/industries.ts';
import { isState } from '../src/core/states.ts';
import { bestName, cleanName, sameName } from './names.ts';
import { pickFact, firstFiled, lastAnnual, yearToDate, type ConceptFact, type PickedFact } from './facts.ts';

const ROOT = join(import.meta.dirname, '..');
const SITE_FIRST = 2016;

interface Submissions {
  cik: string;
  name: string;
  sic: string;
  sicDescription: string;
  tickers: string[];
  exchanges: (string | null)[];
  formerNames: { name: string; from: string; to: string }[];
  addresses: { business?: { stateOrCountry: string | null; stateOrCountryDescription: string | null } };
  filings: { recent: { accessionNumber: string[]; form: string[]; filingDate: string[]; reportDate: string[]; primaryDocument: string[] } };
}

const frame = (tag: string, period: string) => readCached<Frame>(framePath(tag, period))?.data ?? [];
const sum = (o: Record<number, number>): number => Object.values(o).reduce((a, b) => a + b, 0);

// 1. Company headers, and the form type behind each accession number.
const subs = new Map<number, Submissions>();
const quarterly = new Set<string>();
for (const file of readdirSync(join(CACHE, 'submissions'))) {
  const cik = Number(/^CIK(\d{10})\.json\.gz$/.exec(file)?.[1]);
  if (!cik) continue;
  const s = readCached<Submissions>(`/submissions/CIK${cik10(cik)}.json`);
  if (!s) continue;
  subs.set(cik, s);
  s.filings.recent.form.forEach((form, i) => { if (form.startsWith('10-Q')) quarterly.add(s.filings.recent.accessionNumber[i]!); });
}
const concept = (cik: number): ConceptFact[] => {
  const p = `/api/xbrl/companyconcept/CIK${cik10(cik)}/us-gaap/${ACQ_TAGS[0]}.json`;
  return isCached(p) ? (readCached<{ units: { USD?: ConceptFact[] } }>(p)?.units.USD ?? []) : [];
};

// 2. Read the yearly frames.
// The SEC serves the most recently filed figure for each year. When that comes from a quarterly report it can be
// one quarter's amount labeled with full-year dates, so the annual report's figure is preferred. Sales from a
// quarterly report are not used at all: the year before is a safer guide to a company's size.
const cleaning = {
  companyYearsWithAFigure: 0,
  reportedZero: 0,
  negative: 0,
  under1M: 0,
  usedSecondChoiceTag: 0,
  mainTagZeroButOtherTagPositive: 0,
  moreThanTwiceTotalAssets: 0,
  yearlySpendingFromQuarterlyReport: 0,
  yearlySpendingCorrected: 0,
  yearlyRevenueFromQuarterlyReport: 0,
  coFilerDuplicatesRemoved: 0,
  shellCompaniesRemoved: 0,
};
interface Row { spend: (PickedFact | null)[]; revenue: (number | null)[]; assets: (number | null)[]; frameName: string }
const rows = new Map<number, Row>();
const blank = (): Row => ({ spend: YEARS.map(() => null), revenue: YEARS.map(() => null), assets: YEARS.map(() => null), frameName: '' });
const row = (cik: number): Row => rows.get(cik) ?? rows.set(cik, blank()).get(cik)!;
const filersByYear: number[] = [];

YEARS.forEach((y, i) => {
  const perCik = new Map<number, { tag: number; fact: Frame['data'][number] }[]>();
  ACQ_TAGS.forEach((t, tag) => {
    for (const fact of frame(t, `CY${y}`)) perCik.set(fact.cik, [...(perCik.get(fact.cik) ?? []), { tag, fact }]);
  });
  const filers = new Set(perCik.keys());
  for (const [cik, options] of perCik) {
    const picked = pickFact(options);
    if (quarterly.has(picked.accn)) {
      cleaning.yearlySpendingFromQuarterlyReport++;
      const annual = picked.tag === 0 ? lastAnnual(concept(cik), picked) : null;
      // With no annual figure to compare, keep it: some companies (Amazon is one) report real twelve-month
      // totals in quarterly reports, and dropping those would hide genuine purchases.
      if (annual && annual.val !== picked.val) cleaning.yearlySpendingCorrected++;
      if (annual) Object.assign(picked, { val: annual.val, accn: annual.accn });
    }
    row(cik).spend[i] = picked;
    row(cik).frameName = options[0]!.fact.entityName;
  }
  for (const t of REVENUE_TAGS) {
    for (const f of frame(t, `CY${y}`)) {
      const r = row(f.cik);
      if (quarterly.has(f.accn)) { cleaning.yearlyRevenueFromQuarterlyReport++; continue; }
      r.revenue[i] = Math.max(r.revenue[i] ?? 0, f.val);
      filers.add(f.cik);
    }
  }
  for (const f of frame('Assets', `CY${y}Q4I`)) {
    row(f.cik).assets[i] = f.val;
    filers.add(f.cik);
  }
  filersByYear.push(filers.size);
});

// 3. Clean, counting what each rule touches.
for (const r of rows.values()) {
  r.spend.forEach((f, i) => {
    if (!f) return;
    cleaning.companyYearsWithAFigure++;
    if (f.val === 0) cleaning.reportedZero++;
    if (f.val < 0) cleaning.negative++;
    if (f.val > 0 && f.val < MIN_PURCHASE) cleaning.under1M++;
    if (f.val > 0 && f.tag > 0) cleaning.usedSecondChoiceTag++;
    if (f.overrodeZero) cleaning.mainTagZeroButOtherTagPositive++;
    const assets = r.assets[i];
    if (assets && f.val > 2 * assets) {
      cleaning.moreThanTwiceTotalAssets++;
      r.spend[i] = null; // almost always a figure filed in the wrong unit
    }
  });
}

// 4. A parent and its subsidiary often file the same cash flow statement. Keep one of them.
const seen = new Map<string, number[]>();
for (const [cik, r] of rows) {
  r.spend.forEach((f, i) => {
    if (f && f.val >= MIN_PURCHASE) {
      const key = `${i}|${f.val}|${f.end}`;
      seen.set(key, [...(seen.get(key) ?? []), cik]);
    }
  });
}
const pairs = new Map<string, number>();
for (const [key, ciks] of seen) {
  const i = Number(key.split('|')[0]);
  for (const a of ciks) for (const b of ciks) {
    if (a >= b) continue;
    const sameFiling = rows.get(a)!.spend[i]!.accn === rows.get(b)!.spend[i]!.accn;
    // One shared filing is proof. Otherwise ask for two matching years, so round numbers don't collide.
    pairs.set(`${a}|${b}`, (pairs.get(`${a}|${b}`) ?? 0) + (sameFiling ? 2 : 1));
  }
}
const weight = (c: number): number => (subs.get(c)?.tickers.length ? 1e18 : 0) + Math.max(0, ...rows.get(c)!.revenue.map((v) => v ?? 0));
const dropped = new Set<number>();
for (const [pair, matches] of pairs) {
  if (matches < 2) continue;
  const [a, b] = pair.split('|').map(Number) as [number, number];
  dropped.add(weight(a) >= weight(b) ? b : a);
}
cleaning.coFilerDuplicatesRemoved = dropped.size;

// 5. Compare with the figures as first filed.
const restated = { companyYearsChecked: 0, valueChanged: 0, boughtFlagChanged: 0 };

// 6. The backtest panel.
const topBy = new Set<number>();
for (let i = 0; i < YEARS.length; i++) {
  for (const k of ['revenue', 'assets'] as const) {
    [...rows].filter(([c, r]) => r[k][i] != null && !dropped.has(c)).sort((a, b) => b[1][k][i]! - a[1][k][i]!).slice(0, 60).forEach(([c]) => topBy.add(c));
  }
}
const stateOf = (cik: number): string => {
  const s = subs.get(cik)?.addresses.business?.stateOrCountry ?? '';
  return isState(s) ? s : '';
};
/** Blank-check companies, and filers with no revenue in any year and under $25M of assets. */
const isShell = (cik: number, r: Row): boolean =>
  subs.get(cik)?.sic === '6770' || (r.revenue.every((v) => !v) && r.assets.every((v) => (v ?? 0) < 25e6));
const panel = [];
const millions = (v: number | null): number | null => (v == null ? null : Number((v / 1e6).toPrecision(4)));
for (const [cik, r] of [...rows].sort((a, b) => a[0] - b[0])) {
  if (dropped.has(cik)) continue;
  const bought = r.spend.some((f) => f && isPurchase(f.val));
  if (!bought && !topBy.has(cik)) continue;
  if (bought && isShell(cik, r)) { cleaning.shellCompaniesRemoved++; if (!topBy.has(cik)) continue; }
  const facts = concept(cik);
  const first: Record<number, number> = {};
  r.spend.forEach((f, i) => {
    if (!f || f.tag !== 0 || !facts.length) return;
    const original = firstFiled(facts, f);
    if (original === null) return;
    restated.companyYearsChecked++;
    if (original === f.val) return;
    restated.valueChanged++;
    if (isPurchase(original) !== isPurchase(f.val)) restated.boughtFlagChanged++;
    first[i] = original;
  });
  panel.push({
    cik,
    name: bestName(r.frameName, subs.get(cik)?.name) || String(cik),
    sic: subs.get(cik)?.sic ?? '',
    state: stateOf(cik),
    spend: r.spend.map((f) => f?.val ?? null),
    revenueM: r.revenue.map(millions),
    assetsM: r.assets.map(millions),
    ...(Object.keys(first).length ? { first } : {}),
  });
}

// 7. The site's buyers: bought in the last five years, and still filing reports.
const pulled = statSync(cachePath(framePath(ACQ_TAGS[0], `CY${LAST_YEAR}`))).mtime.toISOString().slice(0, 10);
const daysAgo = (d: string): number => (Date.parse(pulled) - Date.parse(d)) / 864e5;
const from = SITE_FIRST - FIRST_YEAR;
const buyers = [];
const skipped = { noLongerFiling: 0, shell: 0, outsideMappedIndustries: 0 };
for (const [cik, r] of rows) {
  if (dropped.has(cik)) continue;
  const spend = r.spend.map((f) => f?.val ?? null);
  if (buyingRecord(spend, YEARS.length - 1).years === 0) continue;
  const s = subs.get(cik);
  if (!s) continue;
  if (isShell(cik, r)) { skipped.shell++; continue; }
  const f = s.filings.recent;
  const latest = f.filingDate[0];
  const annualOnly = /^(20-F|40-F)/.test(f.form[0] ?? '');
  if (!latest || daysAgo(latest) > (annualOnly ? 420 : 200)) { skipped.noLongerFiling++; continue; }
  if (!INDUSTRIES.some((ind) => fieldMatch(ind, s.sic, cik))) { skipped.outsideMappedIndustries++; continue; }
  const annual = f.form.findIndex((x) => /^(10-K|20-F|40-F)$/.test(x));
  const lastEnd = r.spend.findLast((x) => x)?.end ?? '';
  const display = bestName(r.frameName, s.name);
  const former = s.formerNames
    .filter((n) => n.to.slice(0, 4) >= String(SITE_FIRST) && !sameName(n.name, display))
    .map((n) => ({ name: cleanName(n.name), until: n.to.slice(0, 7) }));
  buyers.push({
    cik,
    name: display,
    former: former.slice(0, 2),
    ticker: s.tickers[0] ?? '',
    sic: s.sic,
    sicName: s.sicDescription,
    state: stateOf(cik),
    country: stateOf(cik) ? '' : (s.addresses.business?.stateOrCountryDescription ?? ''),
    spend: spend.slice(from),
    revenue: r.revenue.slice(from),
    facts: r.spend.slice(from).map((x) => (x ? [x.accn, x.end, x.tag] : null)),
    ytd: yearToDate(concept(cik), lastEnd),
    annual: annual >= 0 ? [f.accessionNumber[annual], f.primaryDocument[annual], f.reportDate[annual], f.form[annual]] : null,
  });
}
buyers.sort((a, b) => a.cik - b.cik);

mkdirSync(join(ROOT, 'data'), { recursive: true });
mkdirSync(join(ROOT, 'results'), { recursive: true });
const lines = (xs: unknown[]): string => '[\n' + xs.map((x) => JSON.stringify(x)).join(',\n') + '\n]';
writeFileSync(join(ROOT, 'data/panel.json'), `{"pulled":"${pulled}","firstYear":${FIRST_YEAR},"lastYear":${LAST_YEAR},"filersByYear":${JSON.stringify(filersByYear)},"companies":${lines(panel)}}\n`);
writeFileSync(join(ROOT, 'data/buyers.json'), `{"pulled":"${pulled}","firstYear":${SITE_FIRST},"lastYear":${LAST_YEAR},"tags":${JSON.stringify(ACQ_TAGS)},"companies":${lines(buyers)}}\n`);
const report = {
  pulled,
  years: [FIRST_YEAR, LAST_YEAR],
  filersInAnyYear: rows.size,
  panelCompanies: panel.length,
  siteCompanies: buyers.length,
  cleaning,
  restated: { ...restated, valueChangedShare: restated.valueChanged / restated.companyYearsChecked, boughtFlagChangedShare: restated.boughtFlagChanged / restated.companyYearsChecked },
  siteSkipped: skipped,
  filerYears: sum(filersByYear),
};
writeFileSync(join(ROOT, 'results/cleaning.json'), JSON.stringify(report, null, 2) + '\n');
console.log(report);

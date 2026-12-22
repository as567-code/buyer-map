// Does past buying predict next year's buying? Uses only data/panel.json, so it runs offline.
//   Rule chosen and repeat rates measured on forecasts of 2014-2019.
//   Everything reported as "held out" is forecasts of 2020-2025.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Buyer, Dataset } from '../src/core/dataset.ts';
import { INDUSTRIES, fieldMatch } from '../src/core/industries.ts';
import { rankBuyers } from '../src/core/rank.ts';
import { buyingRecord, compareRecords, isPurchase, recordKey, type RepeatRates } from '../src/core/record.ts';
import type { Company } from '../src/core/types.ts';
import { interval, mean, precisionAt, seeded, type Ranked } from './metrics.ts';

const ROOT = join(import.meta.dirname, '..');
interface PanelRow { cik: number; name: string; sic: string; state: string; spend: (number | null)[]; revenueM: (number | null)[]; assetsM: (number | null)[]; first?: Record<string, number> }
interface Panel { pulled: string; firstYear: number; lastYear: number; filersByYear: number[]; companies: PanelRow[] }
const panel = JSON.parse(readFileSync(join(ROOT, 'data/panel.json'), 'utf8')) as Panel;

const TUNE = [2013, 2014, 2015, 2016, 2017, 2018]; // last year of data used; each forecasts the year after
const TEST = [2019, 2020, 2021, 2022, 2023, 2024];
const KS = [10, 25, 50] as const;
const REPS = 1000;
/** Seller used when testing the full site ranking. Any state gives the same order here because none is set. */
const TEST_SELLER = { state: '', revenue: 20e6 };

type Co = Company & { id: number; assets: (number | null)[]; firstFiled: (number | null)[] };
const companies: Co[] = panel.companies.map((c, id) => ({
  id, cik: c.cik, name: c.name, sic: c.sic, state: c.state, spend: c.spend,
  revenue: c.revenueM.map((v) => (v == null ? null : v * 1e6)),
  assets: c.assetsM,
  firstFiled: c.spend.map((v, i) => c.first?.[i] ?? v),
}));
const at = (year: number): number => year - panel.firstYear;
const filed = (c: Co, i: number): boolean => c.spend[i] != null || c.revenue[i] != null || c.assets[i] != null;
const boughtBy = (c: Co, i: number): boolean => c.spend.slice(0, i + 1).some(isPurchase);

function measureRates(years: number[], spendOf: (c: Co) => Company['spend'] = (c) => c.spend): RepeatRates {
  const tally: Record<string, [n: number, hits: number]> = {};
  for (const y of years) {
    const i = at(y);
    let withRecord = 0;
    for (const c of companies) {
      if (!filed(c, i)) continue;
      const key = recordKey(buyingRecord(spendOf(c), i));
      if (key !== 'none') { withRecord++; (tally[key] ??= [0, 0])[0]++; }
      if (isPurchase(spendOf(c)[i + 1])) (tally[key] ??= [0, 0])[1]++;
    }
    // Companies that never bought are not in the panel one by one, only in the yearly count of filers.
    (tally['none'] ??= [0, 0])[0] += panel.filersByYear[i]! - withRecord;
  }
  return Object.fromEntries(Object.entries(tally).sort().map(([k, [n, hits]]) => [k, { rate: hits / n, n }]));
}

/** The same thing with fewer groups: share that bought again, by number of buying years in the last five. */
function ratesByYearsBought(rates: RepeatRates): { years: number; rate: number; n: number }[] {
  return [0, 1, 2, 3, 4, 5].map((years) => {
    const groups = Object.entries(rates).filter(([k]) => (years === 0 ? k === 'none' : k.startsWith(`${years}of5`)));
    const n = groups.reduce((s, [, g]) => s + g.n, 0);
    return { years, rate: groups.reduce((s, [, g]) => s + g.rate * g.n, 0) / n, n };
  });
}

type Method = (pool: Co[], i: number) => Co[][]; // groups of companies the method can't tell apart, best first
const by = (score: (c: Co, i: number) => number): Method => (pool, i) => {
  const groups = new Map<number, Co[]>();
  for (const c of pool) { const s = score(c, i); const g = groups.get(s); if (g) g.push(c); else groups.set(s, [c]); }
  return [...groups].sort((a, b) => b[0] - a[0]).map((g) => g[1]);
};
interface Options { spendOf: (c: Co) => Company['spend']; hit: (c: Co, i: number) => boolean }
const usual: Options = { spendOf: (c) => c.spend, hit: (c, i) => isPurchase(c.spend[i + 1]) };

function methodsFor(rates: RepeatRates, o: Options): Record<string, Method> {
  return {
    buyingRecord: (pool, i) =>
      pool.map((c) => ({ c, r: buyingRecord(o.spendOf(c), i) })).sort((a, b) => compareRecords(rates, a.r, b.r) || a.c.cik - b.c.cik).map((x) => [x.c]),
    spentMostLastYear: by((c, i) => Math.max(0, o.spendOf(c)[i] ?? 0)),
    boughtLastYear: by((c, i) => (isPurchase(o.spendOf(c)[i]) ? 1 : 0)),
    largestByRevenue: by((c, i) => c.revenue[i] ?? -1),
    largestByAssets: by((c, i) => c.assets[i] ?? -1),
  };
}

const toRanked = (groups: Co[][], i: number, o: Options): Ranked[] => groups.flatMap((g, tie) => g.map((c) => ({ id: c.id, hit: o.hit(c, i), tie })));

// Bootstrap: draw companies with replacement, keeping each company's years together.
const random = seeded(20261222);
const draws = Array.from({ length: REPS }, () => {
  const w = new Uint8Array(companies.length);
  for (let j = 0; j < w.length; j++) { const pick = Math.floor(random() * w.length); w[pick] = w[pick]! + 1; }
  return w;
});

interface Cell { precision: number; ci: [number, number]; byYear: number[] }
type Lists = Record<string, Ranked[][]>; // method -> one ranking per year
/** `keep` receives every bootstrap value, for averages taken across several evaluations. */
function evaluate(lists: Lists, k: number, main: string, keep?: (boot: Record<string, number[]>) => void): { methods: Record<string, Cell>; gap: Record<string, { points: number; ci: [number, number] }> } | null {
  const point: Record<string, number[]> = {};
  for (const [m, years] of Object.entries(lists)) {
    const p = years.map((r) => precisionAt(k, r));
    if (p.some((x) => x === null)) return null; // some year has fewer than k companies
    point[m] = p as number[];
  }
  const boot: Record<string, number[]> = {};
  for (const [m, years] of Object.entries(lists)) boot[m] = draws.map((w) => mean(years.map((r) => precisionAt(k, r, w) ?? precisionAt(k, r)!)));
  keep?.(boot);
  const methods = Object.fromEntries(Object.keys(lists).map((m) => [m, { precision: mean(point[m]!), ci: interval(boot[m]!), byYear: point[m]! }]));
  const gap = Object.fromEntries(
    Object.keys(lists).filter((m) => m !== main).map((m) => [m, {
      points: mean(point[main]!) - mean(point[m]!),
      ci: interval(boot[main]!.map((v, b) => v - boot[m]![b]!)),
    }]),
  );
  return { methods, gap };
}

function overall(years: number[], rates: RepeatRates, o: Options = usual) {
  const lists: Lists = {};
  for (const [name, method] of Object.entries(methodsFor(rates, o))) {
    lists[name] = years.map((y) => toRanked(method(companies.filter((c) => filed(c, at(y))), at(y)), at(y), o).slice(0, 4000));
  }
  return Object.fromEntries(KS.map((k) => [k, evaluate(lists, k, 'buyingRecord')!]));
}

const tuneRates = measureRates(TUNE);
const testRates = measureRates(TEST);

const industryBoot: Record<number, Record<string, number[]>[]> = { 10: [], 25: [], 50: [] };
function byIndustry(years: number[]) {
  return INDUSTRIES.map((ind) => {
    const lists: Lists = {};
    const poolSizes: number[] = [];
    const buyersNext: number[] = [];
    const inField = companies.filter((c) => fieldMatch(ind, c.sic, c.cik));
    for (const y of years) {
      const i = at(y);
      const pool = inField.filter((c) => filed(c, i) && boughtBy(c, i));
      poolSizes.push(pool.length);
      buyersNext.push(pool.filter((c) => usual.hit(c, i)).length);
      for (const [name, method] of Object.entries(methodsFor(tuneRates, usual))) (lists[name] ??= []).push(toRanked(method(pool, i), i, usual));
      // The list this site would have shown at the end of year y, with every fit discount applied.
      const shown = rankBuyers(pool, { industry: ind.id, ...TEST_SELLER }, tuneRates, i).map((s) => [s.company]);
      const rest = pool.filter((c) => !shown.some(([s]) => s === c));
      (lists['asShown'] ??= []).push(toRanked(rest.length ? [...shown, rest] : shown, i, usual));
    }
    const at_ = Object.fromEntries(KS.map((k) => [k, evaluate(lists, k, 'asShown', (b) => industryBoot[k]!.push(b))]));
    return { id: ind.id, label: ind.label, averagePool: mean(poolSizes), baseRate: mean(buyersNext.map((b, j) => b / poolSizes[j]!)), at: at_ };
  });
}

/** The candidate rules, compared on the tuning years only. This is how the rule in use was picked. */
function ruleChoice() {
  const years = (c: Co, i: number): number => buyingRecord(c.spend, i).years;
  const tieBreak = (v: number): number => Math.log10(1 + Math.max(0, v)) / 100; // always under one buying year
  const rules: Record<string, Method> = {
    buyingYearsOnly: by(years),
    thenSpentLastYear: by((c, i) => years(c, i) + tieBreak(c.spend[i] ?? 0)),
    thenTypicalYear: by((c, i) => years(c, i) + tieBreak(buyingRecord(c.spend, i).typical)),
    sumOfLogSpending: by((c, i) => c.spend.slice(i - 4, i + 1).reduce<number>((s, v) => s + Math.log10(1 + Math.max(0, v ?? 0) / 1e6), 0)),
    repeatRateThenQuietestYear: methodsFor(tuneRates, usual)['buyingRecord']!,
  };
  return Object.fromEntries(Object.entries(rules).map(([name, method]) => {
    const lists = TUNE.map((y) => toRanked(method(companies.filter((c) => filed(c, at(y))), at(y)), at(y), usual));
    return [name, Object.fromEntries(KS.map((k) => [k, mean(lists.map((l) => precisionAt(k, l)!))]))];
  }));
}

console.time('backtest');
const industries = byIndustry(TEST);
const averageAcrossIndustries = Object.fromEntries(
  KS.map((k) => {
    const usable = industries.filter((x) => x.at[k]);
    const names = Object.keys(usable[0]!.at[k]!.methods);
    const average = Object.fromEntries(names.map((m) => [m, mean(usable.map((x) => x.at[k]!.methods[m]!.precision))]));
    const gapTo = (main: string, other: string) => ({
      points: average[main]! - average[other]!,
      ci: interval(draws.map((_w, d) => mean(industryBoot[k]!.map((b) => b[main]![d]! - b[other]![d]!)))),
    });
    return [k, { industries: usable.length, methods: average, recordOverSpentMost: gapTo('buyingRecord', 'spentMostLastYear'), shownOverSpentMost: gapTo('asShown', 'spentMostLastYear') }];
  }),
);

/** How this page's top 10 compares with "spent the most last year", industry by industry. */
const againstSimplePick = industries.flatMap((x) => (x.at[10] ? [x.at[10].gap['spentMostLastYear']!] : []));
const industryScoreboard = {
  industries: againstSimplePick.length,
  clearlyBetter: againstSimplePick.filter((g) => g.ci[0] > 0).length,
  tooCloseToCall: againstSimplePick.filter((g) => g.ci[0] <= 0 && g.ci[1] >= 0).length,
  clearlyWorse: againstSimplePick.filter((g) => g.ci[1] < 0).length,
};

const anyPositive: Options = { spendOf: (c) => c.spend, hit: (c, i) => (c.spend[i + 1] ?? 0) > 0 };
const flipped = (s: Company['spend']): (number | null)[] => s.map((v) => (v == null ? null : Math.abs(v)));
const absSpend = new Map(companies.map((c) => [c.id, flipped(c.spend)]));
const negativesCount: Options = { spendOf: (c) => absSpend.get(c.id)!, hit: (c, i) => isPurchase(absSpend.get(c.id)![i + 1]) };
const asFirstFiled: Options = { spendOf: (c) => c.firstFiled, hit: (c, i) => isPurchase(c.firstFiled[i + 1]) };
const brief = (o: Options) => {
  const r = overall(TEST, tuneRates, o);
  return Object.fromEntries(KS.map((k) => [k, Object.fromEntries(Object.entries(r[k]!.methods).map(([m, c]) => [m, c.precision]))]));
};

// The forecast that is still open: ranked on data through the last full year, checked against the part of the
// following year reported so far. Companies in the site's industries only. The share can still rise.
const site = JSON.parse(readFileSync(join(ROOT, 'data/buyers.json'), 'utf8')) as Dataset;
function openForecast() {
  const end = site.lastYear - site.firstYear;
  const hit = (b: Buyer): boolean => isPurchase(b.ytd?.[0]);
  const lists: Record<string, Buyer[]> = {
    buyingRecord: site.companies.map((b) => ({ b, r: buyingRecord(b.spend, end) })).sort((x, y) => compareRecords(tuneRates, x.r, y.r) || x.b.cik - y.b.cik).map((x) => x.b),
    spentMostLastYear: [...site.companies].sort((x, y) => (y.spend[end] ?? 0) - (x.spend[end] ?? 0)),
  };
  return {
    year: site.lastYear + 1,
    companies: site.companies.length,
    reportedSoFar: site.companies.filter((b) => b.ytd).length,
    boughtSoFar: Object.fromEntries(Object.entries(lists).map(([m, l]) => [m, Object.fromEntries(KS.map((k) => [k, l.slice(0, k).filter(hit).length]))])),
  };
}

const filersNow = TEST.map((y) => panel.filersByYear[at(y)]!);
const buyersNext = TEST.map((y) => companies.filter((c) => filed(c, at(y)) && usual.hit(c, at(y))).length);
const out = {
  dataPulled: panel.pulled,
  question: 'Using only data through year N, which companies report at least $1M of acquisition spending in year N+1?',
  tuningForecasts: TUNE.map((y) => y + 1),
  heldOutForecasts: TEST.map((y) => y + 1),
  bootstrap: { draws: REPS, unit: 'company, with all its years', interval: '95%' },
  baseRate: mean(buyersNext.map((b, j) => b / filersNow[j]!)),
  averageFilers: mean(filersNow),
  heldOut: overall(TEST, tuneRates),
  tuning: overall(TUNE, tuneRates),
  ruleChoiceOnTuningYears: ruleChoice(),
  averageAcrossIndustries,
  industryScoreboard,
  industries,
  repeatRates: { tuning: tuneRates, heldOut: testRates },
  repeatByYears: { tuning: ratesByYearsBought(tuneRates), heldOut: ratesByYearsBought(testRates) },
  openForecast: openForecast(),
  sensitivity: { anyPositiveAmountCounts: brief(anyPositive), negativeAmountsCountAsPurchases: brief(negativesCount), valuesAsFirstFiled: brief(asFirstFiled) },
};
writeFileSync(join(ROOT, 'results/backtest.json'), JSON.stringify(out, (_k, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(4)) : v), 1) + '\n');
writeFileSync(join(ROOT, 'data/repeat-rates.json'), JSON.stringify(testRates, (_k, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(4)) : v), 1) + '\n');
console.timeEnd('backtest');

const pc = (x: number): string => (100 * x).toFixed(0).padStart(3) + '%';
for (const [name, r] of [['HELD OUT 2020-2025', out.heldOut], ['tuning 2014-2019', out.tuning]] as const) {
  console.log(`\n${name}`);
  for (const m of Object.keys(r[10]!.methods)) {
    console.log(m.padEnd(20), KS.map((k) => { const c = r[k]!.methods[m]!; return `@${k} ${pc(c.precision)} [${pc(c.ci[0])},${pc(c.ci[1])}]`; }).join('  '), ' @50 by year', r[50]!.methods[m]!.byYear.map(pc).join(''));
  }
  console.log('gap to spentMost', KS.map((k) => { const g = r[k]!.gap['spentMostLastYear']!; return `@${k} ${(100 * g.points).toFixed(1)} [${(100 * g.ci[0]).toFixed(1)}, ${(100 * g.ci[1]).toFixed(1)}]`; }).join('  '));
}
console.log('\nAverage across industries', JSON.stringify(averageAcrossIndustries, (_k, v: unknown) => (typeof v === 'number' ? Number(v.toFixed(3)) : v)));
for (const x of industries) {
  const c = x.at[10];
  console.log(x.id.padEnd(18), 'pool', x.averagePool.toFixed(0).padStart(4), 'base', pc(x.baseRate), c ? '@10 record' + pc(c.methods['buyingRecord']!.precision) + ' shown' + pc(c.methods['asShown']!.precision) + ' spentMost' + pc(c.methods['spentMostLastYear']!.precision) + ' boughtLast' + pc(c.methods['boughtLastYear']!.precision) + ' largest' + pc(c.methods['largestByRevenue']!.precision) : 'too few');
}
console.log('\nrepeat rates (tuning -> held out)');
for (const k of Object.keys(testRates)) console.log(k.padEnd(32), pc(tuneRates[k]?.rate ?? 0), '->', pc(testRates[k]!.rate), `n=${testRates[k]!.n}`);
console.log('rule choice (tuning years)', JSON.stringify(out.ruleChoiceOnTuningYears));
console.log('industry scoreboard', JSON.stringify(industryScoreboard));
console.log('open forecast', JSON.stringify(out.openForecast));
console.log('sensitivity', JSON.stringify(out.sensitivity));

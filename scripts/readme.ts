// Writes the results section of README.md from results/*.json, so the numbers can't drift.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
interface Cell { precision: number; ci: [number, number] }
interface Backtest {
  tuningForecasts: number[]; heldOutForecasts: number[]; baseRate: number;
  heldOut: Record<string, { methods: Record<string, Cell>; gap: Record<string, { points: number; ci: [number, number] }> }>;
  averageAcrossIndustries: Record<string, { industries: number; methods: Record<string, number>; shownOverSpentMost: { points: number; ci: [number, number] } }>;
  industryScoreboard: { clearlyBetter: number; tooCloseToCall: number; clearlyWorse: number };
  repeatByYears: { heldOut: { years: number; rate: number; n: number }[] };
  openForecast: { year: number; companies: number; boughtSoFar: Record<string, Record<string, number>> };
  sensitivity: Record<string, Record<string, Record<string, number>>>;
}
const b = JSON.parse(readFileSync(join(ROOT, 'results/backtest.json'), 'utf8')) as Backtest;
const spot = JSON.parse(readFileSync(join(ROOT, 'results/spotcheck.json'), 'utf8')) as { figures: number; matched: number; checkedOn: string };
const pc = (x: number): string => `${Math.round(100 * x)}%`;
const names: [string, string][] = [
  ['buyingRecord', '**Steadiest buying record (used here)**'], ['spentMostLastYear', 'Spent the most last year'], ['boughtLastYear', 'Bought anything last year'],
  ['largestByRevenue', 'Largest by sales'], ['largestByAssets', 'Largest by assets'],
];
const cell = (k: string, m: string): string => { const c = b.heldOut[k]!.methods[m]!; return `${pc(c.precision)} (${pc(c.ci[0])} to ${pc(c.ci[1])})`; };
const five = b.repeatByYears.heldOut[5]!;
const none = b.repeatByYears.heldOut[0]!;
const ind = b.averageAcrossIndustries['10']!;
const gap = b.heldOut['50']!.gap['spentMostLastYear']!;
const first = b.sensitivity['valuesAsFirstFiled']!['50']!;
const open = b.openForecast;
const text = `## Does past buying predict future buying?

Yes. For each year from ${b.heldOutForecasts[0]} to ${b.heldOutForecasts.at(-1)}, companies were ranked using earlier years only, then checked against what they went on to report. The rule was picked on ${b.tuningForecasts[0]} to ${b.tuningForecasts.at(-1)}. Share of each list that spent at least $1M on acquisitions the next year, with 95% intervals:

| Ranked by | Top 10 | Top 25 | Top 50 |
| --- | --- | --- | --- |
${names.map(([id, label]) => `| ${label} | ${cell('10', id)} | ${cell('25', id)} | ${cell('50', id)} |`).join('\n')}

- Companies that bought in all of the last five years bought again ${pc(five.rate)} of the time (${five.n.toLocaleString('en-US')} cases). Those that bought in none did ${pc(none.rate)} of the time.
- In the top 50, the buying record beats "spent the most last year" by ${(100 * gap.points).toFixed(0)} points (${(100 * gap.ci[0]).toFixed(0)} to ${(100 * gap.ci[1]).toFixed(0)}). Using figures as first filed, before any restatement, the two get ${pc(first['buyingRecord']!)} and ${pc(first['spentMostLastYear']!)}.
- The ${open.year} forecast is still open. Among the ${open.companies} companies on the site, ${open.boughtSoFar['buyingRecord']!['50']} of the 50 steadiest have already reported at least $1M of acquisition spending this year, against ${open.boughtSoFar['spentMostLastYear']!['50']} of the 50 that spent the most last year.
- Inside a single industry the gap is smaller, because there are fewer companies to pick from: averaged over ${ind.industries} industries, ${pc(ind.methods['buyingRecord']!)} against ${pc(ind.methods['spentMostLastYear']!)} for the top 10. The list the site shows, after its field and size discounts, gets ${pc(ind.methods['asShown']!)}, which is ${(100 * ind.shownOverSpentMost.points).toFixed(1)} points over "spent the most last year" (${(100 * ind.shownOverSpentMost.ci[0]).toFixed(1)} to ${(100 * ind.shownOverSpentMost.ci[1]).toFixed(1)}). Taken one industry at a time, most are too close to call (${b.industryScoreboard.tooCloseToCall} of ${ind.industries}).
- ${spot.matched} of ${spot.figures} figures shown on the site matched the SEC's raw response when re-downloaded on ${spot.checkedOn}.

The rule was the best of five simple candidates on the tuning years (\`ruleChoiceOnTuningYears\` in the results file). An early exploratory run printed both periods side by side before the rule was fixed, so read the held-out figures as a strong check, not a sealed one.

Full results, by year and by industry, are in [\`results/backtest.json\`](results/backtest.json).`;
const file = join(ROOT, 'README.md');
const readme = readFileSync(file, 'utf8');
writeFileSync(file, readme.replace(/<!-- results:start -->[\s\S]*<!-- results:end -->/, () => `<!-- results:start -->\n${text}\n<!-- results:end -->`));
console.log('README.md updated');

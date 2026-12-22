// Re-downloads figures the site shows and compares them with the SEC's raw response, bypassing the cache.
// The dataset is built from the "frames" endpoint; this checks it against the separate "companyconcept" one.
//   node scripts/spotcheck.ts        about 40 requests, 10 seconds
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Buyer, Dataset } from '../src/core/dataset.ts';
import { INDUSTRIES } from '../src/core/industries.ts';
import { rankBuyers } from '../src/core/rank.ts';
import type { RepeatRates } from '../src/core/record.ts';
import { cik10, fetchRaw } from './sec.ts';
import { seeded } from './metrics.ts';
import type { ConceptFact } from './facts.ts';

const ROOT = join(import.meta.dirname, '..');
const read = <T>(f: string): T => JSON.parse(readFileSync(join(ROOT, f), 'utf8')) as T;
const data = read<Dataset>('data/buyers.json');
const rates = read<RepeatRates>('data/repeat-rates.json');
const END = data.lastYear - data.firstYear;

interface Item { company: string; cik: number; year: string; shown: number; accn: string; end: string; tag: string }
const items: Item[] = [];
const add = (c: Buyer, i: number): void => {
  const f = c.facts[i];
  if (!f || c.spend[i] == null) return;
  items.push({ company: c.name, cik: c.cik, year: String(data.firstYear + i), shown: c.spend[i]!, accn: f[0], end: f[1], tag: data.tags[f[2]]! });
};

// The opening result: the latest full year, and this year so far, for its first eight companies.
const opening = rankBuyers(data.companies, { industry: 'hvac', state: 'TX', revenue: 20e6 }, rates, END).slice(0, 8);
for (const { company: c } of opening) {
  add(c, END);
  if (c.ytd) items.push({ company: c.name, cik: c.cik, year: `${data.lastYear + 1} so far`, shown: c.ytd[0], accn: c.ytd[3], end: c.ytd[2], tag: data.tags[0]! });
}
// Two companies from other lists, in a year picked by a seeded generator, for ten industries.
const random = seeded(2026);
const seen = new Set(opening.map((s) => s.company.cik));
for (const ind of [...INDUSTRIES].sort(() => random() - 0.5).slice(0, 10)) {
  const list = rankBuyers(data.companies, { industry: ind.id, state: 'OH', revenue: 20e6 }, rates, END).slice(0, 15).filter((s) => !seen.has(s.company.cik));
  for (let j = 0; j < 2 && list.length; j++) {
    const [s] = list.splice(Math.floor(random() * list.length), 1);
    seen.add(s!.company.cik);
    const years = s!.company.spend.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    add(s!.company, years[Math.floor(random() * years.length)]!);
  }
}
// Figures that needed special handling: negative values, and values from a second-choice tag.
const special = (pick: (c: Buyer) => number): void => {
  const c = data.companies.find((x) => !seen.has(x.cik) && pick(x) >= 0);
  if (c) { seen.add(c.cik); add(c, pick(c)); }
};
special((c) => c.spend.findIndex((v) => v !== null && v < 0));
special((c) => c.facts.findIndex((f, i) => f !== null && f[2] === 1 && (c.spend[i] ?? 0) > 0));
special((c) => c.facts.findIndex((f, i) => f !== null && f[2] === 2 && (c.spend[i] ?? 0) > 0));

const results = await Promise.all(items.map(async (item) => {
  const path = `/api/xbrl/companyconcept/CIK${cik10(item.cik)}/us-gaap/${item.tag}.json`;
  const raw = await fetchRaw(path);
  const facts = raw ? ((JSON.parse(raw) as { units: { USD?: ConceptFact[] } }).units.USD ?? []) : [];
  const same = facts.find((f) => f.accn === item.accn && f.end === item.end && f.val === item.shown);
  return { ...item, match: same !== undefined, source: `https://data.sec.gov${path}` };
}));

// Industry code and state for the opening result.
interface Header { sic: string; addresses: { business: { stateOrCountry: string } } }
const headers = await Promise.all(opening.map(async ({ company: c }) => {
  const raw = JSON.parse((await fetchRaw(`/submissions/CIK${cik10(c.cik)}.json`))!) as Header;
  const state = raw.addresses.business.stateOrCountry;
  return { company: c.name, sic: c.sic, state: c.state, match: raw.sic === c.sic && (c.state === '' || state === c.state) };
}));

const matched = results.filter((r) => r.match).length;
const report = { checkedOn: new Date().toISOString().slice(0, 10), figures: results.length, matched, headersChecked: headers.length, headersMatched: headers.filter((h) => h.match).length, results, headers };
writeFileSync(join(ROOT, 'results/spotcheck.json'), JSON.stringify(report, null, 1) + '\n');
for (const r of results) console.log(r.match ? 'match   ' : 'MISMATCH', r.company, r.year, r.shown, r.accn);
console.log(`${matched} of ${results.length} figures match; ${report.headersMatched} of ${headers.length} industry codes and states match`);
if (matched !== results.length || report.headersMatched !== headers.length) process.exitCode = 1;

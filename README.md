# buyer-map

Describe a business (industry, state, yearly sales) and get a ranked list of public companies that have actually spent cash buying others in that field, year by year, with a link to the SEC filing behind every figure.

**[Open the site](https://as567-code.github.io/buyer-map/)**

Independent project, not affiliated with OffDeal. Built with Claude Code.

<!-- results:start -->
## Does past buying predict future buying?

Yes. For each year from 2020 to 2025, companies were ranked using earlier years only, then checked against what they went on to report. The rule was picked on 2014 to 2019. Share of each list that spent at least $1M on acquisitions the next year, with 95% intervals:

| Ranked by | Top 10 | Top 25 | Top 50 |
| --- | --- | --- | --- |
| **Steadiest buying record (used here)** | 98% (90% to 100%) | 93% (89% to 98%) | 91% (86% to 95%) |
| Spent the most last year | 78% (65% to 88%) | 75% (66% to 82%) | 73% (66% to 78%) |
| Bought anything last year | 57% (55% to 58%) | 57% (55% to 58%) | 57% (55% to 58%) |
| Largest by sales | 72% (42% to 93%) | 54% (37% to 70%) | 53% (41% to 63%) |
| Largest by assets | 18% (3% to 40%) | 27% (15% to 39%) | 29% (20% to 39%) |

- Companies that bought in all of the last five years bought again 79% of the time (1,892 cases). Those that bought in none did 4% of the time.
- In the top 50, the buying record beats "spent the most last year" by 18 points (12 to 25). Using figures as first filed, before any restatement, the two get 91% and 72%.
- The 2026 forecast is still open. Among the 989 companies on the site, 46 of the 50 steadiest have already reported at least $1M of acquisition spending this year, against 35 of the 50 that spent the most last year.
- Inside a single industry the gap is smaller, because there are fewer companies to pick from: averaged over 28 industries, 81% against 75% for the top 10. The list the site shows, after its field and size discounts, gets 79%, which is 4.2 points over "spent the most last year" (1.8 to 7.2). Taken one industry at a time, most are too close to call (26 of 28).
- 39 of 39 figures shown on the site matched the SEC's raw response when re-downloaded on 2026-12-22.

The rule was the best of five simple candidates on the tuning years (`ruleChoiceOnTuningYears` in the results file). An early exploratory run printed both periods side by side before the rule was fixed, so read the held-out figures as a strong check, not a sealed one.

Full results, by year and by industry, are in [`results/backtest.json`](results/backtest.json).
<!-- results:end -->

## How the ranking works

`score = repeat rate × field × size × distance`

- **Repeat rate.** Each company's last five years are summarized as: how many had at least $1M of acquisition spending, whether the latest one did, and how much it spent in its quietest buying year. Companies with the same kind of record are grouped, and the repeat rate is the share of that group that bought again the next year.
- **Field.** Full marks for the same field, 0.7 for a neighboring one, based on SEC industry codes. The pairings are in [`src/core/industries.ts`](src/core/industries.ts).
- **Size.** Compares a typical buying year with the seller's yearly sales.
- **Distance.** Takes off at most a tenth, by head-office state.

Only the repeat rate is tested. The other three are judgment calls, because no public data says who bought which small company.

## Data

Everything comes from `data.sec.gov`: the yearly XBRL frames for four acquisition-payment tags, each company's filing list and industry code, and each buyer's full history of filed values. The committed files are small extracts; the raw responses stay in a git-ignored cache.

Problems handled along the way, each counted in [`results/cleaning.json`](results/cleaning.json):

- fiscal years that don't match calendar years
- companies that use a second-choice tag, or leave the main line at zero and report the payment elsewhere
- negative amounts, which can be a sign slip or a target that came with more cash than it cost
- amounts filed in the wrong unit
- a quarterly report that labels one quarter's figure with full-year dates, which then replaces the correct annual figure in the SEC's yearly files
- parents and subsidiaries that file the same numbers
- renamed companies, blank-check shells, and one-off giant deals
- figures restated later (the backtest is also run on values as first filed)

## What this doesn't do

- It covers public companies only. Private equity, family offices, search funds and private companies, which buy many small businesses, aren't here.
- It can't see individual deals. Companies report one total per year.
- It doesn't know what was bought, only the buyer's own industry code.
- It misses deals paid in shares, and companies that report under a tag of their own.
- Industry codes are today's, even when testing past years.
- It isn't investment advice, and it doesn't mean any company wants to buy anything now.

## Run it

Needs Node 24 or newer.

```bash
npm install
```

```bash
npm test
```

```bash
npm run backtest
```

`backtest` works offline from `data/panel.json` and takes a few seconds. To rebuild everything from the SEC (about 40 minutes at 4.5 requests a second, resumable):

```bash
npm run fetch && npm run dataset && npm run backtest && npm run spotcheck && npm run readme && npm run build
```

The site is in `src/site` and builds to `docs/`. The API serves the same ranking code:

```bash
npm run api
```

```bash
curl 'http://localhost:8787/api/buyers?industry=hvac&state=TX&revenue=20000000&limit=3'
```

| Path | What it does |
| --- | --- |
| `GET /api/industries` | Industries and the SEC codes each one covers |
| `GET /api/buyers` | Ranked buyers. `industry` and `revenue` are required; `state`, `field=same`, `limit` and `format=csv` are optional |
| `GET /api/health` | Company count and download date |

MIT license.

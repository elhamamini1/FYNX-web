# Investing tools

| Part | File |
| --- | --- |
| Maths, shared by the free pages and the Terminal | `assets/js/desk/investing-core.js` |
| Free pages | `content/investing-pages.cjs` (text), `assets/js/desk/investing-pages.js` (behaviour), `assets/css/investing.css`, then `npm run build:investing` |
| Terminal `IDEAS`, `FAIR`, `DIVS`, `BIGMONEY`, `GAUGES` | `assets/js/terminal/investing.js`, `assets/css/terminal-investing.css` |
| Data job | `scripts/refresh-investing.cjs`, `.github/workflows/refresh-investing.yml` (daily, 10:47 UTC) to the `investing-data` branch |
| Tests | `npm run test:investing` |

## Data rules

- Annual figures come from SEC XBRL frames. Each company starts from its own newest annual report, so fiscal years differ between companies.
- A company is used only when its share count from the filing times the price agrees with its market value, or differs by a whole number (a split since the report, or foreign shares that trade in bundles).
- `odd` marks extreme ratios. They usually mean a spin-off, a sale or a price collapse after the report. Those rows are labelled and sorted last.
- An older dividend is restated for a split only when the share count jumped by the same multiple. Otherwise a lower dividend counts as a cut.
- 13F reports name companies, not tickers. A ticker is added only when the name matches one SEC registrant.
- If a source fails, the last good copy of that file is published again. Investors whose newest report is over 230 days old are left out.

## Not included, on purpose

- Trades by members of Congress: see step 3 of `docs/INSIDER-TRACKER.md`. A lawyer should confirm the use first.
- Analyst price targets and full call transcripts: they need a paid licence.
- Short interest: check FINRA's terms for commercial use first.

A Terminal IPO page: `IPOCAL` (docs/PRO-DESK.md) covers it.

Run the workflow by hand on another branch to publish a test copy to `investing-data-preview`. The site never reads that copy.

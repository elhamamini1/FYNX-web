# Terminal Pro Desk

Added 2026-12-26. Functions people pay research platforms for, rebuilt on public data in FYNX's own design. No platform's text, artwork, layout or data is used.

| Need | Seen on | FYNX function |
|---|---|---|
| Standard statements, quarterly and trailing | S&P Capital IQ, Fiscal.ai, FactSet | `STMT` |
| Chart any fundamental measure, several companies | YCharts, Koyfin | `FCHART` |
| Valuation against its own history | Koyfin, YCharts | `BANDS` |
| Rank against the sector | Koyfin, Capital IQ | `RELVAL` |
| Credit strength, accounting quality | S&P Ratings, LSEG | `CREDIT` |
| Dividend record and income | Bloomberg | `DVD` |
| One-page company report | YCharts, AlphaSense | `REPORT` |
| Scatter plot of a universe | YCharts, Capital IQ | `SCATTER` |
| Search inside documents | AlphaSense | `FSEARCH` |
| Deals and private rounds | PitchBook, AlphaSense | `DEALS`, `PRIVATE` |
| New listings | LSEG, PitchBook | `IPOCAL` |
| Scenario tests, attribution | FactSet | `STRESS`, `ATTRIB` |
| Function menu, command suggestions | Bloomberg | `MENU` |

## Not built, and why
- Expert-call transcripts, broker research and analyst estimates: licensed content.
- Private-company valuations and investor names: Form D does not contain them.
- Official credit ratings and ESG scores: licensed. `CREDIT` shows a labelled FYNX estimate.
- Sanctions screening: a compliance decision needs licensed, tested data.

## Code
- `assets/js/terminal/prodesk-core.js`: every calculation, no DOM. `prodesk.js`: company pages and the chart kit. `prodesk-market.js`: markets, deals, portfolios, panels, desk. `prodesk-menu.js`: MENU and suggestions; loads last.
- `backend/statements-core.cjs`: XBRL statements, full-text search, Form D. New read-only actions in `research-data.cjs`: `statements`, `fulltext`, `formd`. New `op=actions` in `fn/market.js`: closes that are split-adjusted but not dividend-adjusted, dividends and splits.
- `scripts/refresh-private-markets.cjs` publishes to the `private-markets-data` branch.

## Rules the numbers follow
- A missing fourth quarter is the year minus nine months, only within one XBRL tag, and is marked. Per-share figures are never derived.
- `BANDS` matches each week's price only with results already filed on that date. Share counts are restated for later splits.
- Company figures filed in the wrong unit, or covering part of revenue (some banks and landlords), are dropped (`cleanFacts`). On 2026-12-25 this affected FDX, ANET, ED and about 30 other companies above $2B.
- Altman, Beneish and interest cover are withheld for financial companies.
- `ATTRIB` is Brinson–Fachler on current S&P 500 members by market value. Check on 2026-12-24: 8.99% year to date rebuilt, 8.55% for ^GSPC.
- `STRESS` uses beta × S&P 500 when a holding did not trade yet, and says so.
- Form D: the people named in a notice are never read, stored or shown.

## Tests
`node --test scripts/test-prodesk-core.cjs scripts/test-refresh-private-markets.cjs backend/statements.test.cjs`, and in a browser `node --test scripts/test-prodesk-e2e.cjs` (Playwright and Chrome). Response shapes from SEC full-text search, Form D, Yahoo Finance and the Nasdaq IPO calendar were checked against live replies on 2026-12-26.

## After release
1. Run "Refresh private rounds and IPO calendar" once from the Actions tab.
2. Open `STMT AAPL`, `BANDS KO`, `DVD KO`, `CREDIT F`, `FSEARCH tariffs` and `DEALS`. The build workspace could not reach SEC or Yahoo, so these server calls have run on recorded and test data only.
3. The Cloud Function copy of the research service (`webResearchData`) needs its next normal deploy to serve as the fallback for the new actions. The Vercel copy ships with the release.

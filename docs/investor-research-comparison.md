# Investment research comparison

Reviewed Koyfin’s [screen workflow](https://www.koyfin.com/help/my-screens/), [historical charts](https://www.koyfin.com/help/charts-and-graphs/), [chart transformations](https://www.koyfin.com/help/release-notes/release-v3-15/) and [historical filter support](https://www.koyfin.com/help/release-notes/v3-67-historic-data-in-watchlist-screener/). FYNX reads its existing public data feeds and SEC filings. No Koyfin data or assets are used.

| Existing FYNX surface | Existing capability | Extension |
|---|---|---|
| `/screener` | US stocks and ETFs, sector, theme, market cap, price ranges, annual filters, sortable tables, presets and named local saves | Industry, country, IPO year, exact size and volume, annual figures and ratios, sector percentile filters, technical screens, watchlist universe, saved column choices, full filtered CSV, up to six selected symbols for comparison or watchlist additions |
| `/markets/compare` | Price comparisons, watchlist import, delayed quotes, aligned price returns and chart CSV | Fiscal-end comparisons with an interactive history, annual changes, common-base indexing, population statistics, per-input filings and a traceable export. Save a view in this browser, reopen it or reuse just the settings on the current symbols. |
| Terminal | FCHART plots company measures across periods. STMT, RELVAL, SCATTER, BANDS and REPORT cover statements, relative value, scatter plots, valuation history and company reports. | Existing Terminal charts and scatter plots are linked from the public tools. Shared Terminal and Research Desk definitions drive the new fiscal-end view. Custom formulas live in the Research Assistant. |
| `/markets/funds` | Mutual-fund class returns, net assets, flows, ETF leaderboards and benchmark strategies | Search the ETF directory, inspect dated fund series, review and download the ten largest reported long positions, filter mutual funds by share-class returns and export the matching portfolios. |
| `/screener?kind=etf` | Delayed prices and price changes | SEC fund size, flows, class returns and reported dates. Volatility, drawdown, tracking error and beta use the existing Index Lab on 126 shared price-return sessions against SPY. |

## How to check

1. Choose **Profitable growth** in Screener, select two companies and open **Compare financials**. Expand **Inputs** beside an observation to inspect each amount, date and original source. Save a view, change companies and apply the settings without replacing the current list.
2. Open `/markets/compare?symbols=AAPL,MSFT&metric=revenue&basis=growth&years=5`. The companies can report in different months. The chart groups only common years of fiscal end. The source table keeps the exact issuer dates.
3. Open `/markets/funds?ticker=VOO#etf-top`, expand **Fund filings**, then **Show top holdings**. Compare the original source against the mutual-fund class VFIAX for the same series. Use **Download these holdings** to verify the reporting date and blank tickers.
4. On the ETF screen, set a minimum fund size and a volatility bound. The dates for Nasdaq, Yahoo Finance and N-PORT are separate. Check that an ETF without the requested history drops out. Clear filters to restore the full list.

## Data boundaries

- Company trends use supported SEC annual US-GAAP observations and up to ten years. Year-over-year calculations require consecutive similar-length periods, the same tags and a positive prior value for relative growth. Margin changes are in percentage points. No gap is filled. The annual comparison preserves as-reported share data. Use Terminal for split-adjusted history where available.
- Sector percentiles count half of ties in a group of at least five reported values, before screening. Cohorts use Nasdaq listings, so a company with multiple share classes can have more than one entry. The separate Terminal relative-value tool has its own issuer and sector eligibility rules.
- Nasdaq screens are delayed. Historical prices cover a smaller subset. Index Lab excludes incomplete 126-session windows from ETF risk calculations. Tracking error is the annualized sample standard deviation of daily fund minus benchmark price returns. Income distributions are excluded.
- The Q3 2026 N-PORT edition has 9,960 matched series across 24,301 class symbols. It contains 89,420 position rows from 9,817 series. Report dates range from April 30 through July 31, 2026. Of these series, 3,400 have at least one usable holding ticker. Missing tickers remain blank. Holdings are historical and partial, and leveraged weights can exceed 100%. A series may have both ETF and mutual-fund classes. Assets and flows apply to the whole series. Never sum those amounts across classes.
- The ETF directory is matched by class symbol against the dated SEC directory. Over time a ticker can change or be reused. Check the displayed issuer, registered series and filing. A missing or ambiguous class is unavailable. The published directory includes only registered open-end series meeting the source filters.
- New comparison templates and existing screen presets stay in browser storage. Existing account and Terminal access controls remain in effect. These additions do not supply licensed research, international estimates, a global historical screener, daily complete fund holdings or an account connection.

## Refreshing the public fund files

Use [SEC Form N-PORT datasets](https://www.sec.gov/data-research/sec-markets-data/form-n-port-data-sets) and [the SEC investment company series and class directory](https://www.sec.gov/data-research/sec-markets-data/investment-company-series-class-information). Pass the directory date shown by the SEC. The same builder preserves the mutual screen and emits supplementary position files.

```sh
python3 scripts/prepare-mutual-funds.py 2026q3_nport.zip investment-company-series-class-2026.csv 2026-06-01 --positions
node --test tests/desk/investor-research.test.cjs tests/desk/fund-calendar.test.cjs
npm run test:desk
```

The code streams the large SEC tables. It matches registrant and series identifiers, keeps the latest eligible filing, and stores up to ten positive long lines by reported percentage. Tickers require a single explicit identifier on the original holding. Names are never converted to symbols. The public index and ten files grouped by the last digit of the accession live under `assets/data/fund-positions/`. Publish the directory and `assets/data/mutual-funds.json` together. The reader rejects mixed editions.

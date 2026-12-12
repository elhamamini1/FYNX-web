# FYNX Terminal market monitor

Open **Monitor** beside **Dashboard** or choose **Desks → Monitor** on a phone. Type `MONITOR NVDA` for a specific symbol. The Markets page and Help list shortcuts. To keep a smaller version on a desk, use Edit and choose Market monitor.

| Command | Use |
| --- | --- |
| `MONITOR` | Pick a market from the chart wall or breadth map. Change the benchmark and lookback to compare the two histories. Use Edit board to save up to 20 markets in this browser. |
| `ROTATION` | Replay the relative price trails. Choose Selected trail to read a market in isolation when an outlier stretches the axes. The chart wall below retains the latest snapshot. |
| `MATRIX` | Select a return correlation to make its row the market and its column the benchmark. Review the matching dates under the comparison. |
| `SURFACES SPY` | Rotate the implied volatility mesh and select a quote in the table to see its strike, expiry, side, bid and ask. The separate chain label identifies a different underlying from the selected market. |
| `MORNING` | Download a text brief with the board's observation time, breadth, extremes, benchmark comparison, scheduled events and headlines. |
| `TRANSCRIPTS` | Paste public English transcripts and label each source. Compare line references by topic. Clear text removes the entries for this visit. |
| `BTEST SPY` | In Strategy Lab review the split date and costs. Open Trial review to compare runs. Export the JSON before reloading or changing accounts. Existing plan allowances apply. |

## Reading the results

The monitor consumes the Terminal's existing published feeds and adds no polling. Verify timestamps before comparing snapshots. A daily bar can still be in progress. Futures represent front contracts and can jump at a roll. Different markets can have different closing hours and currencies. A yield's percentage change measures movement in that yield.

- The chart wall and breadth rank price changes over each market's own last observed intervals. Stale or incomplete series are excluded from rankings. Historical comparisons remain visible with warnings. The CSV includes market identifiers, dates, source and status.
- Comparisons use shared calendar dates. Correlation and beta use simple returns on consecutive matched points. Excess is the difference in cumulative change in percentage points. The risk measure is sample standard deviation per interval. Drawdown uses the highest prior level in the displayed window.
- Rotation measures the percentage change in market price divided by benchmark price over the chosen common intervals. Momentum is the difference between this reading and its value five common intervals earlier. Each trail ends on the replay date. Missing that date omits the trail. Scales adapt. FYNX uses this calculation without a proprietary index.
- Options use delayed Cboe data. The table selects puts below spot and calls at or above spot. It excludes the current UTC date and older expiries, crossed markets, nonpositive bids and missing or nonpositive IV. The mesh uses shared strikes and orders expiries by sequence. Blank cells remain blank. The quote table is authoritative for observed points.
- Call review uses keyword matching. A statement can appear under multiple topics. Read the source lines in context, including negation. Text stays in page memory. There is no audio or emotion classifier.

## Trial review

Each distinct completed full-page backtest in the tab contributes to the count, including losses and runs with no trades. The key includes the rule, market, interval, data range, split and parameters. A repeat with the same key refreshes the entry. Previews and runs blocked by data errors or plan limits produce no results.

The later period starts with the equity on the split date. A position can carry across the split. The closed-trade count includes only trades entered and closed after it. Each fill pays the fee, slippage and half the assumed full spread in basis points. The second run doubles those costs. Open positions are marked to market. Borrow, funding and market impact are excluded.

The mean-return test uses [Newey–West standard errors](https://www.statsmodels.org/dev/generated/statsmodels.stats.sandwich_covariance.cov_hac.html) with Bartlett weights, a finite-sample correction and the default bandwidth rule. The approximate two-sided normal p-value receives a [Bonferroni adjustment](https://www.statsmodels.org/stable/generated/statsmodels.stats.multitest.multipletests.html) across this tab's trials. Other tests may have occurred elsewhere. Changing a rule after viewing the test period compromises its independence.

Replay removes bars after the split and compares earlier equity and positions for exact equality with the original run. This tests one boundary with the same engine. Data revisions, upstream leakage and selection bias remain possible. These features support research only. They never submit orders or schedule jobs.

## Local checks

Run from the website repository root after installing its locked dependencies.

```sh
node --test scripts/test-terminal-monitor.cjs scripts/test-terminal-strategy-lab.cjs scripts/test-terminal-route-history.cjs scripts/test-release-assets.cjs
```

Set `FYNX_MONITOR_DATA` to a directory containing a published `options.json` snapshot to include the Cboe node check. The other monitor math checks read the EUR/USD and GBP/USD daily research archives in the repository.

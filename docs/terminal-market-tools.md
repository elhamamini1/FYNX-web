# Terminal market tools

Open **Markets → Crypto studies** on desktop, use **Functions → Crypto and practice**, or type `PULSE BTC` in the Terminal command bar. The shortcuts above the studies open related tools. A supported coin follows you to its order book, scanner, liquidation map, practice account or backtest. Copy link includes only the tool and a supported market symbol. Practice positions and scenario inputs stay private. The tools run in the existing full web Terminal. Membership and the saved paper portfolio keep their own access rules.

## Photo checklist

| Photo | Command | What to try |
| --- | --- | --- |
| 1 | `PULSE BTC` | Switch between closed candles and a line with rolling VWAP, then inspect the volume profile, RSI, MACD histogram, ATR, band width, funding, premium and open interest. BTC and ETH also have hourly OKX positioning. The existing monitor, chart wall, order book, cumulative volume delta, world map, clocks and wire remain available. |
| 2 | `HEATMAPS crypto` | Select a period, area measure and group. Compare sectors or use All markets for US shares and commodities alongside crypto. The saved FX preference remains available under Currencies. |
| 3 | `WHALE` | Filter large Kraken spot or perpetual prints by coin, size and taker side. Inspect the rolling net flow, per-coin totals and individual trades. Freeze holds the displayed sample. |
| 4 | `CSCAN` | Scan completed 15-minute, hourly, four-hour or daily candles. Filter for volume spikes, 20-bar breakouts, RSI extremes and funding. The default is 20 pairs. Larger scans are opt-in and depend on provider limits. |
| 5 | `LIQMAP BTC` | Change the history or leverage, inspect a price band, then select a level to arm a crossing alert while the page is visible. Refreshing, changing settings or leaving the map clears those alerts. |
| 6 | `PAPER ETH` | Preview fees and simulated liquidation prices, set targets and stops, open or close a virtual position and inspect the trade log. Reloading clears the session. |
| 7 | `REPLAY BTC` | Choose one of eight event windows or a custom date. Step or play through completed Coinbase candles, compare virtual equity with holding, or predict the direction of the next 20 bars in a mystery window. |
| 8 | `NEWS CRYPTO` | Filter while typing, search across desks with Enter, select a mention or mute a source. Optional audio starts only after activation. Headlines use the existing FYNX reader and retain publisher names. |
| 9 | `BTEST BTC-USD` | Choose a candle limit, direction and costs. Run the EMA sweep, choose a cell to fill the rules, and run the existing backtester to see its equity curve, benchmark, trades and export. |
| 10 | `WIRP` | Inspect per-meeting rate estimates, quote times, changes against previous closes and the implied stepped rate path. The original monthly curve and global policy history remain below. |
| 11 | `CAL` | Filter the published week by currency and impact. Jump from the countdown to the next high-impact release. Missing actuals, forecasts or previous values remain blank or marked with a dash. |
| 12 | `CRYP` | Compare Bitcoin and Ether with DXY, the US 10-year yield and the S&P 500. Change the overlay scale or rolling base. Export the 30, 90 and 250 interval correlations. |
| 13 | `DOTS` | Switch Federal Reserve projection releases. Compare participant dots, medians, ranges, growth, inflation and unemployment. The market-implied marker appears only for a covered December decision. |
| 14 | `OVME ETH` | Choose BTC or ETH, expiry, strike, call or put and side. Adjust quantity, forward, volatility or time. Compare the payoff at expiry with today's model, Greeks, volatility smile and open interest. Reset to the selected quote. |

## Reading the data

- **Market coverage.** Kraken USD spot and perpetual instruments, Coinbase USD history, OKX swap positioning and Deribit contracts are separate markets. Prices and coverage can differ. Each tool names its source. Missing bars, unsupported instruments, subscription gaps and stale readings are labeled. No login to an exchange is required.
- **Estimates.** The volume profile assigns each bar's volume to its VWAP. The liquidation map estimates leverage levels using spot candles and volume. Deribit reports appear in a separate section. A quiet feed does not establish that the market had no liquidations.
- **Simulation.** Paper practice checks observed quotes while visible. It can miss crossings between samples. Replay reveals candles in order. Both use isolated virtual margin, charge 0.05% per side and exclude funding, slippage and maintenance margin. Neither sends an order. Backtests use the existing close-signal and next-open fill engine with configurable trading costs. The sweep uses a common warm-up and ends by the earliest candidate's training cutoff. Selecting a rule does not verify it on unseen data.
- **Policy.** WIRP infers expected changes from delayed 30-day fed funds futures, New York Fed effective rates and scheduled decisions. It splits each move across adjacent 25 bp steps. These weights are model estimates. DOTS uses the Fed's published participant counts, with separate labels for prices implied by futures.
- **Comparisons.** CRYP matches shared dates before computing returns. For the Treasury yield it uses point changes in the correlations. Today's partial UTC date is excluded. Flat or insufficient samples have no coefficient.
- **Options.** OVME uses a zero-rate Black-76 scenario with a fixed USD premium. Actual coin settlement and fees can differ. Open interest is delayed eight hours. The put/call ratio and max pain require both sides at each listed strike.

## Release and verification

The Terminal data publisher adds the OKX series to `markets.json`. The macro publisher adds prior closes, volume, the current month plus 12 months of futures and the quarterly projection data to `desk.json`. Existing snapshots remain readable. The packaged Fed release history is refreshed with `node scripts/build-terminal-fed.cjs`. Run the following from the checkout to verify the new math and adapters without provider requests.

```sh
node --test scripts/test-terminal-crypto.cjs scripts/test-terminal-flow-tools.cjs scripts/test-terminal-practice.cjs scripts/test-terminal-fed-policy.cjs
```

With the repository's jsdom and Playwright dependencies available, run the following for UI regressions. The optional live flow check contacts public market feeds.

```sh
node --test scripts/test-terminal-heatmap-recovery.cjs scripts/test-release-assets.cjs
node --test --test-concurrency=1 scripts/test-terminal-pro-tools-e2e.cjs scripts/test-prodesk-e2e.cjs
node --test --test-name-pattern='^Terminal NEWS|^WIRE|^top bar:|^Terminal central bank|^Terminal route history|^FOCUS crypto' scripts/test-terminal-markets-plus-e2e.cjs
FYNX_FLOW_LIVE=1 node --test scripts/test-terminal-flow-tools.cjs
```

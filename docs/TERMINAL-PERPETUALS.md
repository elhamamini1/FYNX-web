# Perpetuals in FYNX Terminal

Open **Perps** between **Live** and **Monitor**, or type `PERPS` in the main Terminal command bar. The desk uses Hyperliquid perpetual contracts. Equity and pre-IPO symbols represent derivatives. This desk has no order entry, wallet connection or signing.

## Recreate the three photographed workspaces

| In the Perps command bar | What opens |
| --- | --- |
| `VIEW TRADING` | Crypto monitor, price graph, order book with trade tape and the public leaderboard |
| `VIEW PRE-IPO` | Pre-IPO and crypto monitors side by side, with depth and the leaderboard below |
| `ALRT`, then `PDF` | Mark alerts for the selected panel and the display drawer. The drawer includes the layouts, named views, zoom, text size and colors. |

The default workspace shows funding in the fourth panel to avoid the large initial rankings download. Narrow screens stack the panels. The ribbon and wide tables scroll horizontally. The leaderboard asks before its approximately 40 MB download on small screens, detected cellular connections and data saver.

Select a row to update other panels in the same letter group. Cycle the letter through A, B, C and unlinked. A contract with a venue prefix such as `xyz:TSLA` addresses that specific listing. Use **Max** to expand and restore a panel. **Display** saves up to 20 named views in the current browser. Enter `VIEW` followed by the name to reload one.

## Comparison and control inventory

The [reference terminal](https://boomers.testnet.deployontread.com/) exposed 48 selectable panel functions and two workspace commands during the December 30 review. FYNX already had Live, Monitor, charting, market calendars, research and a news reader. Those entry points remain available. PERPS adds the linked contract workspace, with its own commands to keep familiar names such as `CALC`, `CORR` and `NEWS` from changing behavior elsewhere.

| Reference functions | FYNX behavior in Perps |
| --- | --- |
| DES, GP, BOOK, HP | Contract details with separate spot metrics where matched, candle and line charts with MA, Bollinger and RSI, cumulative depth, prints and historical prices |
| COMP, HVT, BETA, SEAG, VAP | Relative returns, realized volatility, beta, calendar-month returns and volume at price |
| FUND, SPLC, TOKN, CALC | Predicted and paid funding, listing comparison and estimated depth impact, token supply and revenue, hypothetical isolated position costs and results |
| MON, WEI, IMAP, MOST, EQS | Sortable sector monitors, world markets, volume-weighted tiles, movers and numeric screening |
| CORR, CARRY, BIG | Correlation, annualized funding differences and aggregated large trades on the 25 busiest contracts at panel open |
| CAP, THEME, NEWS, FEAR | Coin rankings, theme performance, internal FYNX reader and sentiment |
| STAB, DEFI, HELD | Stablecoin supply, protocol data, corporate holdings and separately labeled SEC filings |
| OMON, IVOL, GC, FXC, CHAIN | Deribit chains and volatility, US Treasury yields, FX history and Bitcoin network data |
| HYPT, SUP, REV | HYPE supply, buybacks and staking, circulating supply gaps and protocol revenue multiples |
| TOP, PORT, SUBS, ORD, BLOT, PERF, VLT | Public rankings, positions, subaccounts, open orders, fills, profit history and vaults. Select a trader to inspect the public address. |
| CHAT | Verified full Terminal members can read contract or main rooms. Join opts into attendance and refresh. Posting, deleting one's own messages and voting are explicit actions. Ticker links carry current streaming marks. |
| W, ALRT, TIME, HELP | Browser watchlist and alerts, exchange clocks using FYNX trading calendars and a clickable function directory |
| LAYOUT, PDF | Seven arrangements including draggable and resizable desktop windows, personal views, presets and display preferences |

The ribbon also includes Cancel, Back, Crypto, Equity, Index, Commodity, Currency, Pre-IPO and All. Each panel's selector includes the complete directory.

### Commands to try

- `ETH GP 4H`, then `MA` or `RSI` toggles a study.
- `EQS FUND<0 VOL>5M` screens on hourly funding percentage and 24-hour dollar volume.
- `TSLA SPLC 250K` compares available depth on venue listings. Missing depth leaves the impact blank.
- `CORR BTC ETH GOLD`, `TOP 1W RETURN` and `BIG 500K` open the corresponding analytics.
- `W ADD BTC GOLD` stores a local watchlist. `ALRT BTC > 100K` arms a one-shot rule while the Perps workspace stays open. Only streaming marks can trigger it. Audio depends on browser permissions.
- `LAYOUT 1` through `LAYOUT 7` change the workspace. Drag the panel number or corner in free windows.

Press F1 for help. F2 through F4 and F6 through F9 select sectors. Alt plus a number selects a panel and repeating it toggles expansion. Alt with the up and down arrows steps through instruments. Alt+B goes back. Use Tab for suggestions and the arrow keys for command history.

## Data, access and release

- One shared [Hyperliquid websocket](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions) supplies venue contexts, order books, trades and candles. The [public info endpoint](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals) supplies metadata and supporting requests. The status bar distinguishes streaming marks, snapshots, stale data and disconnections. Rankings and research show their own timestamps. The Terminal header reports the broader FYNX feed status.
- CoinGecko, DefiLlama, Deribit, Frankfurter and the FYNX data archives have different update schedules. Rate limits can remove individual histories or trends. When available, the panel identifies a dated fallback, such as the FYNX coin snapshot. SEC crypto filings have different coverage from token-specific holdings. A missing Deribit history can leave current volatility and the expiry curve available.
- Full Terminal access uses the existing protected bundle. Restricted tiers retain their existing access and preview behavior. Chat uses the existing authenticated workspace service with a separate server-side membership check. The last 50 messages from the preceding 24 hours are visible. Earlier messages are pruned on the next write. Presence expires after two minutes. Joined visible rooms refresh every minute and incur database activity.
- Views exclude public lookup addresses and chat content. Browser data stays scoped to the account. Public address queries go directly to the public provider. No chat data is sent to the market provider.
- Release the workspace backend with `backend/terminal-rooms.cjs` included, then the protected web bundle with matching asset versions. Verify the live membership gate and room operations with authorized test accounts after release. The local room tests use an in-memory database and simulated identities. No production room activity is needed for those tests.

## Local verification

Run from the web repository with project dependencies and Playwright Chromium installed.

```sh
node --test scripts/test-perp-*.cjs scripts/test-terminal-perp-feed.cjs scripts/test-terminal-live.cjs scripts/test-release-assets.cjs scripts/test-terminal-ui.cjs backend/consumer-live-workspace.test.cjs backend/terminal-rooms.test.cjs backend/web-access.test.cjs
node --test --test-name-pattern='PERPS|top bar|venue status|HOURS page' scripts/test-terminal-markets-plus-e2e.cjs
node --test scripts/test-terminal-keyboard-focus-release.cjs scripts/test-terminal-heatmap-recovery.cjs scripts/test-terminal-tick-e2e.cjs scripts/test-terminal-tick.cjs
```

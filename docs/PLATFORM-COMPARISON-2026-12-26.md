# FYNX against 13 market platforms

Prepared 2026-12-26 from `main` at `2c9cb71`. The FYNX column comes from the code. The platform column comes from their public pages and recent reviews. Paid areas were not opened, so a feature behind a login may be missing here.

**Built** = added in this change. **Had it** = already on FYNX. **Next** = can be built with free official data. **Decision** = needs a paid licence, a community team or another owner choice.

| Platform | What people use it for | FYNX before | Now |
|---|---|---|---|
| TIKR | Long company financials, valuation models, fund holdings | Had it: SEC statements, DCF and reverse DCF, 13F, research score | Decision: analyst estimates, licensed transcripts |
| TradingView | Technical ratings, bar replay, seasonals, screeners, scripts, community | Had it: charts, screener, backtester, paper trading. Seasonality only in Terminal | Built: ratings, chart replay, public seasonality. Decision: community ideas and scripts, real-time prices |
| Investing.com | Technical summary, calendars, rate expectations | Had it: economic and earnings calendars, central bank pages | Built: ratings. Next: dividend, split and IPO calendars |
| Trading Economics | Country indicators, forecasts, credit ratings, widgets | Had it: country pages, indicator comparison, economic calendar | Next: embeddable widgets. Decision: agency credit ratings |
| FINVIZ | Screener, market maps, insider trades, groups | Had it: screener, heat maps, insiders, breadth | Built: ratings filter across 670 markets. Next: performance by industry over longer periods |
| Forex Factory | Calendar, market scanner, member trades | Had it: calendar, sessions, trader positions (COT) | Built: currency strength. Decision: member trades and forum |
| FXStreet | Confluence detector, rates table, forecast poll | Had it: rates, news, calendar | Built: zones where methods agree. Decision: a forecast poll needs contributors |
| Barchart | Unusual options, gamma exposure, max pain, seasonality | Had it in Terminal: chain, max pain, expected move | Built: gamma, flip point, walls, busy contracts, seasonality, as public pages |
| Macrotrends | Very long charts, ratios, company history | Had it: company history, historical data | Built: 16 ratios and a ratio builder. Next: 50 to 100 year charts from official series |
| FRED | Economic series, recession shading, data vintages | Had it: data explorer, indexing, yearly change, downloads | Next: recession shading, custom formulas, first-release against revised data |
| Nasdaq | Dividend, IPO and split calendars, short interest, halts | Had it: earnings calendar, movers, holidays | Next: those calendars, short interest, trading halts |
| CoinMarketCap | Coin ranks, sentiment, altcoin season, ETF flows, treasuries | Had it: coins, fear and greed, altcoin season (Terminal) | Built: sectors with Bitcoin share. Decision: ETF flows, treasuries, token unlocks |
| CoinGecko | Categories, category heat map, compare coins | Had the category data, not shown publicly | Built: crypto sectors, sector map, what-if calculator |

## Where the FYNX version does more
- **Ratings** list every check and test the rating against ten years of prices. For most markets and ratings the test finds no clear edge, and the page says so.
- **Levels** give each zone the share of past weeks in which price travelled that far.
- **Chart replay** hides the name, dates and price level, and scores each run against holding.
- **Seasonality** shows how many years each month rose, and marks a month only when its average is large for how much it varies.
- **Ratios** can be made from any two of about 180 markets.
- **Crypto sectors** keep stablecoins out of other sectors, where they would hide the move.

## Limits
- Quotes are delayed. Nothing here is real time.
- Ten-year history covers 17 markets. On 2026-12-26 that archive ended on 2026-12-10, although its job runs hourly.
- Gamma exposure assumes dealers bought calls and sold puts. Real positions are not published.
- Before the data job runs with this change, gamma uses the 21 strikes nearest the price in ten expiries.

No design, text, data or code was copied from these platforms. The arithmetic uses standard published formulas.

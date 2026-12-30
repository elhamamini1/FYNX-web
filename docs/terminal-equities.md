# FYNX Equities workspace

Open **Markets → Equities workspace** in the Professional web Terminal, enter `EQUITIES AAPL`, or use `/terminal#equities/AAPL`. Stock details on the public Markets pages link to the same gated destination. The workspace uses the existing paid Terminal router and packaging.

## Try the linked view

1. Change the Price chart group to **Pin**. Select MSFT in the watchlist. The company, filing and news panes follow MSFT while the chart keeps AAPL.
2. Select **Studies**, choose a lower study and add overlays. Star a study to find it quickly. Use **Compare** to align a second security to the first shared visible date. Dates without an exact match stay empty.
3. Use **Layout** to change the theme, replace panes or move them with the arrow buttons. Drag a header to reorder. Drag a divider or focus it and press an arrow key to resize. Use the expand button to read a dense table on a small screen.
4. Save up to six named layouts under **Saved layouts**. Copying a link shares the active group's ticker. A recipient opens it in group A with their own saved view. Private watchlist notes, journal entries, search text and layout names stay out of the link.
5. Under **Company**, try **Estimates**, **Debt maturities** and **ETF holdings**. Follow the SEC funds link to run a historical holdings search for the same ticker. Open an article within FYNX or follow the adjacent publisher link.

## Comparison and coverage

The reference was the [public Frame AAPL equities workspace](https://frameterminal.com/terminal/w/equities?ticker=AAPL), reviewed on December 30, 2026. This comparison covers the public controls, panes and research menus. Signed-in features, custom agents, private data and execution were outside the preview.

| Reference workflow | Existing FYNX tools used | New workspace behavior and limits |
| --- | --- | --- |
| Linked workspace | Terminal router, browser history, Studio settings and membership | Six initial panes, up to twelve, groups A–D, independent pins, four themes, full-pane view, undo and redo, named layouts and phone navigation. |
| Security overview | Market history, SEC statements, annual geographic disclosures, earnings, dividends and risk calculations | A single company selector now includes returns, bid and ask, short interest, institutions, reporting insiders, estimates, historical analyst counts and debt maturities. The SEC people list covers reporting owners. It cannot establish a complete company directory. |
| Chart and comparison | Delayed market bars, Cboe snapshots and the owner's existing journal | Four chart styles, ten ranges, volume, 22 overlay choices and 24 lower studies. One lower study per chart. Add another chart for another lower study. Configurable averages and VWAP resets. Custom study scripts and proprietary formulas are outside this implementation. |
| Watchlist | The existing Studio lists, targets and notes | Rows or tiles with sorting, quote ages and ticker selection. A list remains editable from its original page. |
| SEC filings | Existing EDGAR company lookup and recent filing index | Filter by form, text, item or filing date. Includes correspondence, filings and the EDGAR archive. An absent result in recent records can still exist in the archive. |
| Movers | Existing Nasdaq scanner snapshot | Gainers, losers and volume leaders with a price floor and links to the selected ticker. Results reflect snapshot coverage. |
| News | FYNX reader, market wire and Yahoo Finance search | Company mentions and related headlines, category and text filters, source links, publication times and Back navigation. |
| Deeper research | Statement charts, peer valuation, P/E bands, reverse DCF, reports, earnings preview, options surfaces, insider transactions, fund search and alerts | Company tools link to the existing functions. The options surface receives the selected symbol. House and Senate disclosures open official search portals. There is no automatic member-trade aggregation. |

## Data boundaries

- The chart and quotes use the existing delayed market service. The 1D and 5D ranges request intraday timestamps. The 5Y and 10Y charts use weekly and monthly bars. Multi-year returns and seasonality use the daily-history service. Missing or inconsistent inputs can leave fields unavailable.
- The research service accepts a fixed section and a validated US ticker. Nasdaq quote summaries are cached for two minutes. Analyst, ownership and short-interest tables are cached separately for one hour. Provider retrieval time and underlying report date have different meanings. Unavailable fields stay blank. No new real-time entitlement, verified float or percent of float short was added.
- Each debt schedule uses one SEC annual filing, reporting period, currency and accession. An omitted principal bucket stays unknown.
- The fund view checks issuer files for IVV, ITOT, IWF, IYW and IWM. Each file has its own as-of date and is cached for six hours across tickers. A missing match does not establish zero exposure. The broader SEC N-PORT lookup checks explicit ticker matches among the ten largest reported long positions per portfolio. It is historical and excludes smaller positions.
- The existing saved-settings service owns layout and study preferences. The application never serializes private journal entries or full provider responses into these preferences. Opening the page does not place an order or subscribe to a service.

## Verification and release

The deterministic tests use `scripts/test-terminal-equities.cjs` and `scripts/test-terminal-equities-e2e.cjs`. The account test in `scripts/test-terminal-markets-plus-e2e.cjs` uses separate browser contexts and a test account server. The encrypted browser check in `scripts/test-web-membership-browser.cjs` uses temporary keys on a disposable package. See [Terminal access](terminal-access.md) for release checks.

The web build, the Vercel research handler and the Firebase research service need compatible versions. Confirm provider terms and coverage for production distribution. After release, verify an entitled session, a lower-tier session and the new research responses on the deployed hosts. The local browser and data checks do not establish production availability.

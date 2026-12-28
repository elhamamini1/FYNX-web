# FYNX web navigation review

December 28, 2026 · Baseline `42f8796f70` · FYNX News and Finance World shared web navigation

The directory grew from **600 to 681 unique destinations**. It retained every existing path. The 81 additions include six new pages, new controls on existing pages and shortcuts that select a particular filter, tab or lesson. The count treats a named view as one destination even when the header, mobile menu and A–Z index all link to it.

The five new groups in Sections are **Stock lists & movers**, **Funds & options**, **Bonds & commodities**, **Insurance & warranties** and **Stock investing lessons**. The existing Markets and More dropdowns carry the most useful shortcuts. The primary navigation row, account actions and existing reading, membership and subscription flows stay in place.

## What was compared

Public navigation and the supplied photos were compared by function. The inventory covers the pictured menus and additional public directory links. Private product interiors, promotional banners, advertiser links, unrelated browser tabs and account-specific offers were outside this comparison. Where an editorial franchise or licensed index has a useful equivalent, the destination uses FYNX reporting, data or methodology.

| Photo | Reference area | Reused in FYNX | Added or made directly accessible |
|---|---|---|---|
| 1 | [Barron’s](https://www.barrons.com/) main navigation | Stock Picks, prices, quote search, watchlist, Weekly Edition, advisors, newsletters, markets, economics, technology, retirement, latest news, plans and member benefits | Annual forecast challenge in Puzzles & Games |
| 2 | [Barron’s topics](https://www.barrons.com/topics) | Automotive, live coverage, interviews, CEOs, earnings, energy, financial planning, health, income investing, real estate, columns, strategy and Wall Street coverage, A–Z | Newswire sources and advisor careers. Additional directory entries open bond, commodity and investment guides, sector rankings, specialist stock screens and SEC ownership filings |
| 3 | [Investor’s Business Daily](https://www.investors.com/) market trend and quick links | Weekly outlook, Morning Note, prices, sentiment, stock ideas, options, videos, watchlist, screener | ETF strategies, AI stocks, technical screens, the daily screen and 12-step learning path |
| 4 | Stock lists | Watchlist, trading volume, 20-day highs, Big Investors, ETF data and market tables | Momentum, sector, large-cap, longer-term and recent IPO leaders, changes, spotlight, breakouts, near breakouts, relative strength, revisions, weekly review and ETF rankings |
| 5 | Research | Research score, charts, screener, options, earnings, industry coverage, income investing, company analysis, graphics and reports | Daily screen, swing pullbacks, action-plan lesson, AI and software filters, fund search, rankings and strategy comparisons |
| 6 | News and economics | Digital edition, technology, personal finance, special reports, crypto, retirement, management, economics and calendar | Magnificent Seven reporting and performance, AI equities and software reporting |
| 7 | Investing education | Learn Paths, podcasts, events, graphics, explainers, chart replay and paper trading | A 12-step course with links into buying, charts, trends, timing, swing trading, short selling, reviewing sales and writing a plan. Crypto basics opens the existing Finance Map definition |
| 8 | [MarketWatch](https://www.marketwatch.com/) main menu | Headlines, watchlist, newsletters, investing, personal finance, economy, US policy, shopping, paper trading, video and podcasts | New market research, retirement and insurance shortcuts in the existing menus |
| 9 | Insurance and warranties | Insurance manager and renewal records | Side-by-side comparisons for car, pet, term life, travel, home, renters and home warranties. Compare quotes, annual cost and applicable claim scenarios using reader inputs |
| 10 | Consumer topics | Banking, lifestyle, loans, money, real estate and retirement reporting | Money questions, listings and retirement location comparisons |
| 11 | [MarketWatch tools](https://www.marketwatch.com/tools) | Watchlist, screener, multi-symbol comparison, fund fee comparison, earnings, economic and IPO calendars, mortgage calculator | Mutual fund screen, options expiration calendar, location comparison and direct mover views. Search aliases route to existing tools |
| 12 | US movers | Volume, Analyst Calls and news on extended trading | Premarket and after-hours movers, short-interest rankings, top 25 mutual funds and ETFs |
| 13 | Economy | Inflation & Prices, Federal Reserve, Policy & Regulation, Economics, economic data and calendar | Additional search terms for US policy and economic reports |
| 14 | Personal finance | Retirement, property, cards, spending, saving, taxes, careers and travel | Household money Q&A, US property listing search and price per square foot comparison |
| 15 | [MarketWatch investing](https://www.marketwatch.com/investing) | World markets, investing lessons, new ideas, financial advisors and market data | Agency directory, advisor careers and direct research shortcuts |
| 16 | Industries | Automotive, banking, internet, retail, technology and industry pages | Software reporting and software company filter |
| 17 | Financial markets | Bonds, commodities, crypto, FX, ETF quotes, futures, IPOs, funds, options and stocks | Fund rankings, fund filters, ETF strategies, options dates and bond and commodity guides |
| 18 | World markets | US, Europe, Asia and emerging markets, country and regional reporting | Canadian exchange rankings, Latin American and Middle East markets with links to covered exchanges and local reporting |
| 19 | [The Wall Street Journal](https://www.wsj.com/) | World, business, US, politics, economics, technology, finance, opinion, free expression, arts, lifestyle, real estate, personal finance, health, style, sports, language, editions, print, video, audio, latest, [games](https://www.wsj.com/games), search and market strip | No duplicate top-level buttons |
| 20–22 | FYNX | Shared desktop and phone menus, Markets, More, account switcher and A–Z | Additional groups and search terms use the FYNX directory, typography and controls |

## Data and limitations

- **Stock lists** use FYNX’s delayed Nasdaq scanner and Yahoo Finance price history. The page shows the selection rule and source dates. The first extended-hours snapshot had paired bars for 15 of the 20 largest covered listings. Short-interest rows carry the source rank. The source did not supply the percentages or settlement dates. The first six earnings forecasts establish a baseline. Revisions require two observations for the same company and quarter.
- **Funds** use 5,814 matched portfolios from the [SEC Q3 2026 N-PORT files](https://www.sec.gov/data-research/sec-markets-data/form-n-port-data-sets) and [June 2026 class directory](https://www.sec.gov/data-research/sec-markets-data/investment-company-series-class-information). The mutual fund list ranks net assets. ETF leaders use delayed price changes over a selected period. Neither list rates suitability. Refresh the historical fund file with `scripts/prepare-mutual-funds.py` when new SEC files are available.
- **Options** use the OCC [2026](https://infomemo.theocc.com/infomemos?number=57897) and [2027](https://infomemo.theocc.com/infomemos?number=60537) schedules plus the existing delayed Cboe contract sample. Listed expirations cover only the displayed sample. Calendar downloads reflect the selected view.
- **Reporting** uses existing article, source and access controls. The three new topic feeds have 22 dated fallback references from the existing December 26 GDELT archive. Fresh collection depends on publishing the updated topic configuration. Newswires opens actual agency sites. It does not include a licensed wire feed or access to paid publisher content.
- **Household comparisons** use reader inputs. The insurance and location tools have no provider quote or city-price feed. The US listing search sends the entered ZIP code to Realtor.com only on submission. Both home prices and floor areas stay on the page. The course and annual predictions use browser storage. Forecast scores wait for published December observations.
- **Scope** excludes third-party memberships, stores, proprietary tips, branded indexes, guaranteed returns, invented provider rankings, new workshops and unauthorized copies of publisher articles. Existing FYNX events and instructional materials remain available.

## Validation and release

Run `npm run test:desk` for the new calculation, navigation, relevance, lesson and forecast checks alongside the existing desk tests. Build in a disposable copy with `npm run build:site` followed by `node scripts/package-static.cjs`. The build generates the Finance Map routes. Run `npm test`, `npm run test:seo`, `node scripts/test-site-http.cjs` and `node scripts/test-iphone-navigation.cjs` against that build.

Local routes and saved coverage can be checked independently of the hosted quote and news APIs. Verification of a deployed release, scheduled collection and live account behavior is separate from a local pass.

# Search pages, 24 December 2026

Second batch after `search-pages-2026-12-21.md`. Search Console was not available, so these choices rest on keyword estimates, not FYNX traffic.

| Query | Page | Estimate per month | KD | Change |
| --- | --- | ---: | ---: | --- |
| debt payoff calculator | /tools/debt-payoff | 18,100 | 27 | Title, extra-payment table |
| stock market holidays | /tools/market-holidays | 12,100 | 35 | Title, dates in the HTML, today answer |
| market open close times | /tools/market-hours | 6,600 | 33 | Title, hours by time zone |
| stock market heatmap | /tools/research-heatmap | 5,400 | 23 | Title only |

Estimates: `content/seo-keyword-measurements.json`, United States, 10 December 2026.

## Sources for dates and hours

- [NYSE holidays and trading hours](https://www.nyse.com/trade/hours-calendars), 2026 to 2028.
- [Nasdaq holiday schedule](https://www.nasdaq.com/market-activity/stock-market-holiday-schedule), 2026 and 2027. 2028 was not published.
- Extended sessions: the calendar already used by the overnight desk (`assets/js/desk/sessions-core.js`).

## Yearly upkeep

When Nasdaq publishes 2028, change the year limit in `buildUSHolidays`, the coverage in `assets/js/exchange-holidays.js`, the API copy in `backend/developer-markets-data.cjs` and the QA baseline. Move the title in `content/product-seo.cjs` to the new years each autumn, before searches for the next year peak.

## Measure

Use the `https://fynxnews.com` property and compare non-branded queries for the four pages after 28 days. Account creation from the new line is not measured: the site has no consented analytics. `returnTo` on the sign-up link names the page, but nothing records it.

## Rollback

Revert the commit and publish. There are no data, address, price or account changes.

# Search

| Change | Pages |
| --- | --- |
| Topic first in the title. "FYNX Finance World \|" used to come first and pushed the topic past the point where Google cuts titles (about 60 characters) | Tools, markets, personal, corporate and public finance, financial system |
| Titles that use measured searches: leverage calculator, risk reward ratio calculator, savings goal calculator, pivot point calculator, options payoff calculator, liquidation calculator, options, futures and crypto trading lessons | 11 pages |
| Example table with numbers read from the page's own calculator and checked by hand arithmetic in tests | Margin, risk reward, compound, pivot, Fibonacci, stock, options, liquidation |
| Short answers to common questions | Trending, rankings, breadth, compare, watchlist, economic data, filings |

After changing a formula or the words: `node scripts/build-calculator-examples.cjs`, and `node scripts/build-market-discovery.cjs` for market pages.

Left alone on purpose: `/tools/forex`, `/tools/pip`, `/video` and `/market-memory`. New English text there would drop their finished translations. Change them together with the translations.

## Not done

- **Results are not known yet.** Search volumes are from 10 December 2026. Rankings and clicks need Google Search Console, which is not connected. Expect weeks, not days.
- "Portfolio optimizer" (1,300 searches a month, easy) and "bloomberg terminal alternative" (480): FYNX has no optimizer, so no page claims one. It would be a good free tool to build.
- `verify-discovery.cjs` reports a missing return path on `/finance-api`. It did so before this work.

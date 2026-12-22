# Search pages and duplicate language URLs, 21 December 2026

## Evidence used

- **Live checks**, 21 December 2026: both public hosts, their redirects, canonicals, robots files and sitemaps.
- **Keyword estimates**: `content/seo-keyword-measurements.json` (OpenSEO / DataForSEO, United States, 10 December 2026). National estimates, not FYNX traffic. "KD" is the provider's organic difficulty score.
- **Leading pages**: read on 21 December 2026 from a US web search. The order may differ from Google's.
- **Not available**: Google Search Console. No clicks, impressions, positions, index coverage or Google-selected canonicals were checked.

## Why these three pages

| Query | Page | Estimate per month | KD | Reason |
| --- | --- | ---: | ---: | --- |
| crypto profit calculator | /tools/crypto | 3,600 | 3 | Highest volume with the lowest difficulty |
| forex lot size calculator | /tools/position-size | 1,300 | 12 | Easier than "forex position size calculator" (1,300, KD 24) on the same page |
| free trading journal | /tools/trading-journal | 1,600 | 22 | Sign-up was the only way to see how an entry works |

Left for later: "stock market holidays" (12,100, KD 35) is the best next candidate. "forex market hours" (1,600, KD 37) is harder. "economic calendar today" (1,600, KD 75) is the hardest. "risk reward ratio calculator" (260, KD 0) and "forex pip value calculator" (20, KD 29) are small.

## What leading pages answer, and what FYNX adds

| Page | Answers well | FYNX addition |
| --- | --- | --- |
| coinlore.com/crypto-profit-calculator | Separate buy and sell fees, and the sell price for a target profit | One trade at six fee rates, showing when a gain becomes a loss |
| spark.money/tools/crypto-profit-calculator | A full example with a fee on each side | A button that runs the example in the calculator, and how the result changes when an exchange takes its fee out of the order |
| babypips.com/tools/forex-position-size-calculator | Formula and two examples | A table of lot sizes by stop distance, rounded down to a tradable size |
| compareforexbrokers.com/calculators/lot-size | Rounding and rate limitations | The same table, and a finished result on opening |
| tradesviz.com/free-trading-journal | What the free plan includes | An entry a visitor can edit before signing up |
| onetradejournal.com/learn/free-trading-journal | What to record | The same fields as the FYNX form, already filled in |

## Duplicate language URLs

On a translated page, `site-translate.js` rewrote links to untranslated pages as `/tools/position-size?lang=es`. The banner on that page then linked to `?lang=en`. Canonical tags pointed to the clean address, but every rendered translation still sent crawlers to copies. The parameter is now added when a reader uses the link, so language choice still carries over.

## Measure after release

Use the `https://fynxnews.com` property. Exclude queries containing "fynx". Compare the three pages with the other calculators as well as with their own past, because the domain move on 21 December affects every page.

**Day 7: indexing**
1. Inspect the three URLs. Google's selected canonical should be the `fynxnews.com` address.
2. Check that `/sitemap.xml` and `/sitemap-languages.xml` were read without errors.
3. In Page indexing, look at "Alternate page with proper canonical tag" and "Page with redirect". Old-domain URLs should move into the redirect group.
4. Search the report for `?lang=`. Existing copies can take weeks to leave.
5. Confirm impressions are moving from the old property to the new one.

**Day 28: performance**

| Page | Non-branded queries | Read together |
| --- | --- | --- |
| /tools/crypto | crypto profit calculator, with fees | Clicks, impressions, CTR, average position |
| /tools/position-size | forex lot size, position size | Same |
| /tools/trading-journal | free trading journal | Same |

Impressions up with a flat position usually means wider query coverage. A better position with weak CTR points to the title or description. No movement in impressions points to indexing or links before content.

**Tool completion is not measured.** `monitoring.js` records error codes only. A future count could send a page name and "completed", with consent and without any amount, price, symbol or note.

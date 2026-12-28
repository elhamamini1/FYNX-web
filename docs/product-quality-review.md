# FYNX web product review • 28 December 2026

This maintenance pass starts at `8432b878f` and keeps the existing FYNX product set. The two redundant listings now resolve to the existing heatmap and stock tools. Bookmarked aliases still work. No changes were published.

## Corrections

- Products, Explore, the header and iPhone search now resolve the same tools by title, topic and alias. The catalog contains 143 internal entries and eight separately hosted destinations.
- Small screens have more room for market tabs, tool forms and lesson controls. The calculator frame uses one navigation header. Standalone position sizing keeps its own navigation. The account gate shows a neutral status while access is checked.
- Calculator corrections cover zero-rate loans, final payments, debt ordering, invalid input, outdated results after editing and position sizing. The protected build keeps the data-free Research Score calculation module available to the public form. The private Terminal application stays in its protected bundle.
- Prices and earnings distinguish retrieval, observation, failed refresh and older snapshots. Incomplete stock data no longer makes an ETF-only portfolio unusable. The calendar snapshot was retrieved December 28 for the week beginning December 27. The December 11 historical events archive covers Fed decisions through December 9 and claims through December 10. Both files came from the [FYNX research archive](https://github.com/EA-LA/FYNX-web/tree/cc35350fd4cb1ad103779022f2379a1a6714c8d5/assets/data/research).
- The build preserves page-specific titles and existing article markup when it generates breadcrumbs. Indexable pages include structured data. Canonical aliases and private pages remain excluded from public sitemaps.

## Checks on the local candidate

| Check | Evidence |
| --- | --- |
| Browser sweep | 846 unique internal destinations, including the 703 menu entries, opened in WebKit with the iPhone 13 profile at 390 px and in desktop Chromium at 1,440 px. No page-width overflow, uncaught script exceptions or missing local assets in the final runs. |
| Responsive regression | 22 layouts at 320, 430, 1,024 and 1,440 px, including the embedded position calculator. Tables can scroll inside their containers. |
| Product browser tests | 132 product pages on two viewport sizes. Covered runtime metadata, FAQs, product cards and research navigation. |
| Other browser checks | 34 site checks, 278 iPhone navigation destinations, directory and search checks. |
| Packaged build | 168,935 local references across 2,334 HTML pages. HTTP acceptance checked 2,334 direct and legacy routes plus 30 previews and a genuine 404. |
| Search | 2,272 indexable HTML pages in the inventory, 62 excluded. Separate domain-routing simulation validated 2,014 sitemap addresses and their canonical and language links. These counts describe different stages of the build. |
| Regression tests | 35 release asset, scoring, calculator and data freshness checks. 113 account tests. The separate Funded parity fixture requires the matching historical source version. |

Run the standard site build, package and membership protection in a disposable checkout. Serve the packaged output and set `FYNX_TEST_URL` to its origin. Run `node scripts/test-product-fit.cjs` with installed Playwright WebKit and Chromium, `node scripts/test-directory-search.cjs`, `npm run test:site-browser` and `npm run test:product-browser`. Use `FYNX_WEBKIT_PATH` and `FYNX_CHROMIUM_PATH` for non-default browser executables. Run `npm run test:seo` after building the social images and `npm run test:edge-publication` after preparing the localized package.

## Public status and limits

Of 157 distinct public URLs checked with redirects followed and query strings and fragments removed, 147 returned HTTP 200. The following ten local pages returned HTTP 404 on the public site during this review.

- `/research/market-intelligence`
- `/research/credit-monitor`
- `/research/trade-flows`
- `/research/index-lab`
- `/research/identifiers`
- `/research/document-compare`
- `/research/private-capital`
- `/research/reconciliation`
- `/research/offering-book`
- `/research/power-economics`

The sweeps checked initial rendering and page dimensions. Only the interaction suites exercised workflows. Protected pages were checked at their signed-out gate. Local static previews lack hosted market, research and assistant services. Testing did not include physical iPhones, live subscriptions, private production accounts, Google indexing or every input combination. The Funded proof ran against the matching archived version `dc83d0b3b30a40790b84e18f7fda52ac0495f62c`. The separately evolving Funded checkout returned a precondition error in the older scenario fixture. No Funded code changed.

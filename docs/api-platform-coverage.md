# FYNX API data coverage and release notes

## Which key to use

| Goal | Connection | What the user gets |
| --- | --- | --- |
| Run FYNX calculations and schedules | FYNX workspace or a scoped FYNX key | Risk, indicators, market hours, portfolio and rules engines. The gateway controls which additional products are enabled. Calculations use the inputs supplied by the caller. |
| Read euro rates and SEC filings | FYNX workspace or `markets:read` when enabled | Six daily ECB currency series, SEC company lookup, filing dates and links, annual financial metrics and quarterly revenue. |
| Request U.S. Treasury records | FYNX workspace or a FYNX key with `markets:read` once the backend is released | Federal debt, average interest rates, official reporting exchange rates and auction records from [Fiscal Data](https://fiscaldata.treasury.gov/api-documentation/). These are published records. Reporting rates are unsuitable for spot quotes. |
| Query OHLC market feeds | The [server SDK](../api/sdk/market-data.mjs) uses the developer's own `OHLC_API_KEY` | Historical and intraday bars, quotes, trades, fundamentals, filings, ownership, news, funds, options and more. Coverage, credits, exchange delays, history and available fields depend on the OHLC account. |
| Get bulk files or delayed updates | The same OHLC account and SDK | File downloads and exports via REST, plus a [WebSocket client](https://ohlc.io/docs/streaming) for snapshot subscriptions. MCP is a separate provider service. |

The [FYNX OpenAPI document](../api/openapi.json) describes 52 operations on 51 paths, including previews. The separate OHLC connector makes direct requests from the developer's server. A FYNX subscription grants no third-party credits. The optional explorer in the SDK section of the documentation builds an example locally from editable JSON. Keep bearer keys on the server and out of these examples. Check the [provider terms](https://ohlc.io/terms) before distributing data to other users.

## FYNX exchange rates and company records

Use the workspace Market data tab to load a request into the playground. The server must advertise the corresponding operation in `referenceRoutes` and the key must have the `markets:read` scope. See the [market data reference](../api/markets.html) for input limits. All five routes return a source URL, retrieval timestamp and rows.

| POST route | Example JSON body | Coverage |
| --- | --- | --- |
| `/v1/markets/fx` | `{"quote":"GBP","limit":20}` | Latest available [ECB reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) in USD, GBP, CHF, CAD, JPY or AUD per euro, oldest first. |
| `/v1/markets/companies` | `{"query":"AAPL"}` | Search the SEC ticker directory by symbol or name and get the numeric company identifier. |
| `/v1/markets/filings` | `{"cik":320193,"group":"annual"}` | Filter the recent [SEC EDGAR](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) submissions by filing group. |
| `/v1/markets/financials` | `{"cik":320193,"limit":3}` | Annual XBRL metrics available from the FYNX research service. |
| `/v1/markets/revenue` | `{"cik":320193,"limit":8}` | Quarterly revenue, including fourth-quarter values derived from the year and first nine months where available. |

The public chart opens with a dated ECB snapshot saved in `api/examples/ecb-rates.json` and refreshes from the [ECB Data Portal](https://data.ecb.europa.eu/). Chart controls, the request body and the CSV share the selected series. The gateway uses the ECB 90-day archive with a Data Portal fallback, caches validated results for 15 minutes and fails explicitly when neither source responds. Only the public chart uses the bundled historical snapshot.

## FYNX Treasury records

Send `POST /v1/markets/treasury` with a JSON body such as `{"dataset":"debt","limit":5}`. The dataset must be `debt`, `rates`, `fx` or `auctions`. Optional `from` and `to` are inclusive record dates in YYYY-MM-DD format. Page numbers start at 1 and go up to 10,000. A page contains up to 100 rows and defaults to 25.

Check `result.source_url`, `retrieved_at`, `cached` and each row's `record_date` before displaying a value. The service may reuse a result for 15 minutes. A provider failure returns HTTP 503 without a successful-call charge. The usual request rate limits still apply.

## OHLC operation map

Compared on December 13, 2026 with the [OHLC documentation](https://ohlc.io/docs) and [v2 OpenAPI specification](https://ohlc.io/specs/ohlc-v2-openapi.json). All 77 method and path combinations, named path and query fields, JSON body fields and required field lists were checked against this snapshot. Provider-side validation still governs field values and permitted combinations. Resource names below are relative to `/v2/`. Methods default to GET.

| Provider group | Operations | SDK resource names |
| --- | ---: | --- |
| Analytics | 3 | `indicators`, `indicators/definitions`, `POST screener` |
| Company data | 11 | `analyst-consensus`, `companies`, `companies/{id}`, `corporate-actions`, `dividends`, `estimates`, `filings`, `filings/{filing_id}/exhibits`, `filings/{filing_id}/sections`, `peers`, `splits` |
| Company events | 2 | `earnings`, `ipos` |
| Delivery | 9 | `datasets`, `datasets/{dataset}/coverage`, `POST exports`, `exports/{id}`, `exports/{id}/download`, `flat-files`, `flat-files/{dataset}/{date}`, `health`, `usage` |
| Economics | 4 | `economic/events`, `economic/observations`, `economic/series`, `economic/sovereign-ratings` |
| Financials | 6 | `financials/concepts`, `financials/facts`, `financials/metric-definitions`, `financials/metrics`, `financials/segments`, `financials/statements` |
| Funds and indices | 8 | `bonds`, `bonds/yields`, `funds`, `funds/returns`, `funds/{instrument_id}/allocations`, `funds/{instrument_id}/holdings`, `indices`, `indices/{instrument_id}/constituents` |
| Market prices | 6 | `bars`, `eod`, `movers`, `quotes`, `snapshot`, `trades` |
| News and sentiment | 3 | `news`, `news/sentiment`, `news/{id}` |
| Options | 4 | `options/bars`, `options/contracts`, `options/contracts/{id}`, `options/quotes` |
| Ownership and trading | 5 | `insider-transactions`, `ownership`, `share-statistics`, `short-interest`, `short-volume` |
| Reference data | 12 | `calendar`, `conditions`, `crypto/assets`, `exchanges`, `instruments`, `instruments/{id}`, `instruments/{instrument_id}/events`, `instruments/{instrument_id}/identifiers`, `instruments/{instrument_id}/symbols`, `market-status`, `ticker-types`, `tickers` |
| Specialist data | 4 | `analytics/risk`, `congressional-trades`, `ratings/esg`, `sanctions` |

### Run a request

Download the SDK from the API page. Set the environment variable `OHLC_API_KEY` in the server's secret manager. Save this example beside the SDK as `quotes.mjs` and run `node quotes.mjs` on Node 20 or later. Use Node 22 or later for the WebSocket helper. Files and CSV responses can be read from `response.body`.

```js
import { marketData } from './market-data.mjs'
const response = await marketData('eod', {symbols: 'XNAS:AAPL', limit: 5})
console.log(await response.json())
```

## Verification and release

- Run `npm run test:api` and `node --test backend/developer-*.test.cjs`. Provider tests exercise request construction, simulated responses, authorization isolation, downloads, throttling and stream frames. A paid OHLC account was not used.
- Against a local packaged preview, run `FYNX_TEST_URL=http://127.0.0.1:8787 node scripts/test-api-session-browser.cjs` with Playwright Core, Chrome and WebKit installed. Override browser binaries with `FYNX_CHROMIUM_PATH` and `FYNX_WEBKIT_PATH` if needed. The test fills local storage only in a disposable context and uses Firebase's public SDK with synthetic identity and workspace responses.
- The previous forced local storage mode reproduced error 22. The shared sign-in and workspace now let Firebase choose its persistence layer. On Chrome and WebKit, a full local storage area allowed sign-in, return to the requested API tab, refresh, sign-out and a second login with the new code.
- The local build reached Google's and Apple's real sign-in screens. With the Authentication emulator, both provider flows returned to the protected keys screen in Chrome and WebKit, survived reload and signed out. Complete callback, MFA and verification email delivery checks with authorized accounts on the release origin. Use isolated Stripe test customers to verify invoice, portal, checkout and webhook behavior before any paid smoke test.
- The [keyless API workflow](../.github/workflows/deploy-api-backend.yml) packages [developer-reference.cjs](../backend/developer-reference.cjs) and [developer-treasury.cjs](../backend/developer-treasury.cjs) through the gateway module dependency. Follow the existing inventory, source comparison and production approval checks for the separate backend release. The static publish excludes backend code. The dashboard offers the additional data presets only when the server advertises support and the appropriate scope.
- Local Firebase Authentication and Firestore emulators verified signup, email verification, password reset and key rotation. The local gateway returned records for all nine data requests using a locally issued test key. Recheck those routes with an authenticated FYNX test key after deployment. The OHLC client and data explorer require separate end-to-end checks with an eligible provider account.

## Finance API guide and regression checks

- The public guide lives at [/finance-api](https://www.fynxfinanceworld.com/finance-api). The private console stays at /api/workspace with noindex. The gateway URL and existing SDK integrations are unchanged.
- Run the full integration suite against isolated Firebase Authentication and Firestore emulators for project `demo-fynx-workspace`. Install both root and backend dependencies first. With the emulators running, set `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9241 FIRESTORE_EMULATOR_HOST=127.0.0.1:8241 node scripts/test-api-gateway-emulator.cjs`, adjusting the loopback ports as needed. The suite uses the real public data services for reference requests, a temporary local test user and the actual gateway handler. It checks all OpenAPI operations, every stateless playground preset, replay accounting and each scoped key’s first request. Discard the emulator dataset after testing.
- The sign-in browser test also exercises blocked IndexedDB with a nearly full local store and verifies reload, preservation of unsynced data and recovery after restoring session storage. Only public coverage caches can be reclaimed. When the browser permits only tab storage, closing the tab can end the session.
- The overview samples up to 25 loaded records for the request chart. The monthly total and cap come from the workspace service. History export includes only request metadata for the currently loaded matches.
- The server verifies price availability on billing summary and again at checkout. An additional open checkout for a different tier is blocked. A free summary, mocked provider tests and a test API key do not verify paid checkout, webhook delivery, renewal, invoice settlement or cancellation.

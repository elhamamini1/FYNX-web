# FYNX Data

FYNX Data is the central financial data layer for every FYNX product.

- **FYNX Data:** the foundation. It collects, checks licences for, caches and stores data.
- **FYNX Developer:** distribution through the existing Developer API, keys, plans and billing.
- **FYNX Intelligence:** analysis built on FYNX Data.
- **FYNX Enterprise:** institutional sales.

Phase 1 is in this pull request. It adds a layer on top of the current system and replaces nothing. The public website (www.fynxfinanceworld.com) works and looks exactly as before.

## What already existed (reused, not rebuilt)

| Area | Where | Used by FYNX Data |
|---|---|---|
| Developer API: keys, scopes, rate limits, monthly caps, Stripe metering, request log, OpenAPI, SDKs | `backend/developer-*.cjs`, `api/` | All external distribution goes through it |
| Public data routes: Treasury, ECB FX, SEC companies/filings/financials/revenue | `developer-treasury.cjs`, `developer-reference.cjs` | Now licence-checked, and each response carries a licence notice |
| Macro, news, analytics functions | `macro-data.js`, `market-feed.js`, `market-analytics.js`, `vix-data.cjs` | Registered sources |
| 9 scheduled refresh jobs that publish to the `terminal-data`, `world-data`, `macro-data` and `research-data` branches | `.github/workflows/refresh-*.yml`, `scripts/refresh-*.cjs` | Monitored for freshness |
| Quant/Edge providers (Twelve Data, Dukascopy, FRED, CFTC, Trading Economics) | `backend/quant`, `backend/edge` | Registered sources |
| Firebase project `fynx-c7a28`, Secret Manager, Cloud Monitoring | — | Hosting, secrets, alerts |
| FYNX MCP server at `https://fynx-c7a28-mcp.web.app/mcp` | Source is not in GitHub | Phase 2 (see `mcp-phase-2.md`) |

FYNX Wallet was not touched.

## Inventory: 40 providers

The full list is in `backend/data/sources.cjs`. For each provider it records the files that use it, its datasets, licence class and allowed channels. Summary:

| License class | Count | Meaning |
|---|---|---|
| open | 13 | Public domain or an open licence. May be redistributed with attribution. |
| conditional | 4 | Redistributed only under conditions FYNX Data enforces (ECB, BIS, NY Fed, Frankfurter). |
| display | 9 | Shown inside FYNX only, with attribution. |
| restricted | 9 | No commercial licence on current terms. Website use is unchanged, but these are blocked externally and have a replacement plan. |
| review | 3 | Terms not confirmed (Bank of England, GDACS, Dukascopy). Blocked externally. |
| private | 2 | A customer's own account data (MetaApi, exchange accounts). |

## Duplicate requests found

| Upstream | Called from | Phase 1 effect |
|---|---|---|
| Yahoo Finance | 8 files (Vercel functions, backend, 5 refresh scripts) | Documented; replacement planned |
| Nasdaq.com | 4 files | Documented; replacement planned |
| FRED | 4 files (Edge, research, investor kit, sentiment) | Documented; public-domain series to be read from BLS and the Fed directly |
| Coinbase | 3 files | Documented |
| SEC EDGAR | research service plus Developer API | Already shared through `createResearchService` |
| Twelve Data | iOS app (one call per user device) and Quant backend | **Fixed:** the iOS app now calls `fynxDataFx`, which uses one cached call per pair per minute for all users |

Moving the website's own data paths onto the FYNX Data client would change how the website works. That is deliberately left for a later phase, where each move is tested side by side ("shadow mode") and needs your approval.

## What phase 1 adds

| Piece | File | Notes |
|---|---|---|
| Source and licence registry | `backend/data/sources.cjs` | 40 providers; terms checked on Dec 17, 2026 |
| Distribution guard | `backend/data/license.cjs` | Denies by default; FRED is checked per series |
| Dataset catalog | `backend/data/datasets.cjs` | 28 datasets in 8 categories; channels are computed from the licences |
| Core engine | `backend/data/core.cjs` | Cache, single-flight dedupe, failover, circuit breaker, rate limits, daily spending limit, stale fallback, per-source stats |
| Feed freshness monitor | `backend/data/feeds.cjs` | Checks all 17 published feeds against their schedules |
| FX for apps | `backend/data/fx.cjs` | Twelve Data with a server-side key, then an ECB cross-rate fallback |
| HTTP functions | `backend/data/service.cjs` | `fynxDataCatalog`, `fynxDataStatus`, `fynxDataFx` (all new) |
| Developer API guard | `backend/developer-api.cjs` | Additive: licence check plus a `license` notice on data responses |
| Deploy bundler fix | `.github/scripts/fynx-api-deploy.cjs` | Follows `require()` into subfolders (`data/`) |
| Website | `data-site/` | data.fynxfinanceworld.com; see `hosting-dns.md` |
| iOS | FYNX-app PR | `FXPriceService` calls `fynxDataFx`; no key in the app |
| Tests | `backend/fynx-data.test.cjs` | 26 tests; existing 708 backend and 22 API tests still pass |

## Real issues the status monitor found on launch day

- `research-data` **Edge Radar snapshot** and **research bars** are 7 days old (last generated Dec 11). The nightly job has stopped.
- The `terminal-data` feeds were 3 hours behind their 15-minute schedule when checked (last run 14:28 UTC).

## Deploying phase 1 (needs your approval; nothing has been deployed)

1. Merge the FYNX-web PR. No workflow deploys automatically.
2. Create the Twelve Data secret and deploy the three new functions (`twelve-data-key.md`).
3. Create the hosting site and deploy the website (`hosting-dns.md`), then add the DNS records in Cloudflare.
4. To include the API licence notice, run **Deploy FYNX API backend** with `mode=deploy`.
5. Release the iOS update; then rotate the Twelve Data key if a key was ever included in an app build.

## Next phases

| Phase | Work | Needs approval |
|---|---|---|
| 2 | Connect the MCP server to the catalog and licence guard; add App Check to `fynxDataFx` | MCP source access |
| 3 | Replace restricted sources with free official ones (calendar from BLS/BEA/Fed/ECB release schedules; GDELT for news discovery; ECB/Treasury in place of Yahoo for FX and yields), testing each side by side | Each cutover |
| 4 | New API datasets: Treasury yield curve, BLS, World Bank, NY Fed rates, CFTC COT, 13F, Forms 3/4/5 | API scope changes |
| 5 | Licensed vendors for quotes, indices, options and crypto redistribution | Purchases |
| 6 | FYNX scores built only from cleared inputs; Enterprise agreements | Product decisions |

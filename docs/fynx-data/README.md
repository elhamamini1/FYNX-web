# FYNX Data

FYNX Data is the central financial data layer for every FYNX product.

- **FYNX Data:** the foundation. It collects, checks licenses for, caches and stores data.
- **FYNX Developer:** distribution through the existing Developer API, keys, plans and billing.
- **FYNX Intelligence:** analysis built on FYNX Data.
- **FYNX Enterprise:** institutional sales.

On December 20, 2026, Firebase Hosting and the public fynxDataCatalog and fynxDataStatus functions went live. The [catalog](https://data.fynxfinanceworld.com/catalog) uses a generated snapshot. The [status page](https://data.fynxfinanceworld.com/status) reads the status service with a fallback to public snapshots. This release excludes paid FX.

## What already existed (reused, not rebuilt)

| Area | Where | Used by FYNX Data |
|---|---|---|
| Developer API: keys, scopes, rate limits, monthly caps, Stripe metering, request log, OpenAPI, SDKs | `backend/developer-*.cjs`, `api/` | All external distribution goes through it |
| Public data routes: Treasury, ECB FX, SEC companies/filings/financials/revenue | `developer-treasury.cjs`, `developer-reference.cjs` | Now license-checked, and each response carries a license notice |
| Macro, news, analytics functions | `macro-data.js`, `market-feed.js`, `market-analytics.js`, `vix-data.cjs` | Registered sources |
| 9 scheduled refresh jobs that publish to the `terminal-data`, `world-data`, `macro-data` and `research-data` branches | `.github/workflows/refresh-*.yml`, `scripts/refresh-*.cjs` | Monitored for freshness |
| Quant/Edge providers (Twelve Data, Dukascopy, FRED, CFTC, Trading Economics) | `backend/quant`, `backend/edge` | Registered sources |
| Firebase project `fynx-c7a28`, Secret Manager, Cloud Monitoring | — | Hosting, secrets, alerts |
| FYNX MCP server at `https://fynx-c7a28-mcp.web.app/mcp` | Source is not in GitHub | Phase 2 (see `mcp-phase-2.md`) |

FYNX Wallet was not touched.

## Inventory: 40 providers

The full list is in `backend/data/sources.cjs`. For each provider it records the files that use it, its datasets, license class and allowed channels. Summary:

| License class | Count | Meaning |
|---|---|---|
| open | 13 | Public domain or an open license. May be redistributed with attribution. |
| conditional | 4 | Redistributed only under conditions FYNX Data enforces (ECB, BIS, NY Fed, Frankfurter). |
| display | 9 | Shown inside FYNX only, with attribution. |
| restricted | 9 | No commercial license on current terms. Website use is unchanged, but these are blocked externally and have a replacement plan. |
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
| Source and license registry | `backend/data/sources.cjs` | 40 providers; terms checked on Dec 17, 2026 |
| Distribution guard | `backend/data/license.cjs` | Denies by default; FRED is checked per series |
| Dataset catalog | `backend/data/datasets.cjs` | 28 datasets in 8 categories; channels are computed from the licenses |
| Core engine | `backend/data/core.cjs` | Cache, single-flight dedupe, failover, circuit breaker, rate limits, daily spending limit, stale fallback, per-source stats |
| Feed freshness monitor | `backend/data/feeds.cjs` | Checks all 17 published feeds against their schedules |
| FX for apps | `backend/data/fx.cjs` | Twelve Data with a server-side key, then an ECB cross-rate fallback |
| HTTP functions | `backend/data/service.cjs` | `fynxDataCatalog`, `fynxDataStatus`, `fynxDataFx` (all new) |
| Developer API guard | `backend/developer-api.cjs` | Additive: license check plus a `license` notice on data responses |
| Deploy bundler fix | `.github/scripts/fynx-api-deploy.cjs` | Follows `require()` into subfolders (`data/`) |
| Website | `data-site/` | data.fynxfinanceworld.com; see `hosting-dns.md` |
| iOS | FYNX-app PR | `FXPriceService` calls `fynxDataFx`; no key in the app |
| Tests | `backend/fynx-data.test.cjs` | 26 tests; existing 708 backend and 22 API tests still pass |

## Real issues the status monitor found on launch day

- **Research bars and Edge Radar snapshot are 7 days old.** The `Refresh public research` job has failed on every run since about Dec 11. Its log says `EURUSD: provider access denied`: Dukascopy now returns HTTP 403 to GitHub's servers. By design the job refuses to switch to a price source with a different basis. Fixing it means choosing a new primary source for research bars, which is an owner decision (Dukascopy's license is also still "in review").
- **Terminal feeds run about every 6–7 hours, not every 15 minutes.** The job itself succeeds, but GitHub runs heavily scheduled cron jobs much less often than asked. A reliable 15-minute cadence needs an external trigger (for example Cloud Scheduler calling `workflow_dispatch`), which needs your approval.

## Deploy blocker: Google Cloud rejects GitHub Actions (found Dec 17)

A read-only run of **Deploy FYNX API backend** (`mode=inventory`) failed at login:
`The given credential is rejected by the attribute condition` (pool `github-actions`, provider `github`).
The same workflow, actor, branch and repo worked on Dec 5. The repository used to be `EA-LA/FYNX-web`, so the provider's attribute condition most likely still names the old owner or repository.

**Fix (Google Cloud console → IAM → Workload Identity Federation → github-actions → github → Edit):** update the attribute condition to the current repository, for example
`assertion.repository == 'elhamamini1/FYNX-web'`
Then check that the `github-deploy@fynx-c7a28.iam.gserviceaccount.com` binding (`principalSet://…/attribute.repository/…`) uses the same name. Until this is fixed, **no** keyless deploy can run, including the existing API deploy.

## Deploying phase 1 (after the blocker is fixed)

1. **Website and catalog/status functions:** Actions → **Deploy FYNX Data** → `mode=check` (read-only). It lists any missing Google Cloud permissions and the roles to grant. Then run `mode=deploy`, `target=all`.
2. **Twelve Data proxy:** create the secret yourself (`firebase functions:secrets:set TWELVEDATA_API_KEY --project fynx-c7a28`), then run **Deploy FYNX Data** with `target=functions`, `include_fx=true`.
3. **DNS:** add the two Cloudflare records in `hosting-dns.md`.
4. **License notice on the Developer API:** run **Deploy FYNX API backend** with `mode=deploy`. That workflow requires you to confirm the PayPal secret rotation.
5. **iOS:** build FYNX-app PR #137 in Xcode, test, merge and release. Rotate the Twelve Data key if one was ever bundled.

## Next phases

| Phase | Work | Needs approval |
|---|---|---|
| 2 | Connect the MCP server to the catalog and license guard; add App Check to `fynxDataFx` | MCP source access |
| 3 | Replace restricted sources with free official ones (calendar from BLS/BEA/Fed/ECB release schedules; GDELT for news discovery; ECB/Treasury in place of Yahoo for FX and yields), testing each side by side | Each cutover |
| 4 | New API datasets: Treasury yield curve, BLS, World Bank, NY Fed rates, CFTC COT, 13F, Forms 3/4/5 | API scope changes |
| 5 | Licensed vendors for quotes, indices, options and crypto redistribution | Purchases |
| 6 | FYNX scores built only from cleared inputs; Enterprise agreements | Product decisions |

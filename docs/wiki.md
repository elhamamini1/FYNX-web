# FYNX Wiki | The Financial Encyclopedia

## Audit and release boundary

Baseline on 31 December 2026 UTC, `elhamamini1/FYNX-web` at `233058c1571840d4caee6c8849b65aab86236348` on `main`. A signed-out browser reached Finance Map, its private equity topic, Learn, Trading Glossary, Explainers and Calculator with 200 responses. The former `/wiki` returned the branded 404. No earlier encyclopedia generator was found. [Baseline Finance Map](wiki-evidence/baseline-map.webp) · [Release desktop](wiki-evidence/desktop.webp) · [Release mobile](wiki-evidence/mobile.webp)

The apex `fynxfinanceworld.com/finance-map` returned 301 to `https://fynxnews.com/finance-map`. The latter host is the public English canonical for these routes. CNAME, the static HTML and the pre-edge sitemap still use `www.fynxfinanceworld.com`. Keep the origin identity required by the package audit. The domain Workers transform it on the way out and separately retain certain business routes. See `cloudflare/domains/{worker,domain-move,sections,prepare}.mjs`. Avoid independently registering duplicate Wiki pages on the business host.

The Pages workflow builds and packages Node-generated static HTML, applies language editions and membership controls, then audits `dist`. Vercel's build uses the same package scripts. Firebase provides existing account and service functions. This change adds no database, credentials, service, billing rule or backend endpoint. The repository has GitHub Pages enabled. The actual Vercel project's preview settings and production credentials were not inspected.

## What ships

| Area | Release behavior |
| --- | --- |
| `/wiki` | Search, handpicked topics, discipline links, level-based pathways. Recently updated articles appear only when available. |
| `/wiki/a-z` | Native letter links to sorted titles. Missing letters are inert. |
| `/wiki/categories` and `/wiki/category/{id}` | Sixteen disciplines with original Map branches and glossary subgroups. |
| `/wiki/search` | Local suggestions and results, 24 at a time. Noindex. English is the only supplied edition. Level filters apply to graded articles. |
| `/wiki/{slug}` | Only signed releases. The same concept can retain its short Map page and glossary links. |
| `/wiki/compare/{first}-vs-{second}` | Three curated pairs, available when both records are released. Noindex, since the summaries also appear in the articles. |
| `/wiki/editorial-policy` and `/wiki/suggest` | Public standards, email composition and copy fallback for the existing corrections desk. No anonymous write access. The form is noindex. |

The initial package has **22 Wiki pages, 20 indexable, 800 existing references, zero approved and zero published articles**. See [source inventory and prioritized research backlog](wiki-inventory.md). The 691 Map pages, 58 Trading Glossary entries and 72 Learn entries yield 821 inputs. The adapter reconciles 21 overlapping entries while preserving every source route. No rows or URLs migrated or deleted. The initial review build enriches five entries and adds seven concepts for 807 results, 12 unpublished articles and three comparisons across 37 noindex Wiki pages. Curation and original copy remain subject to independent review.

The drafts cover private equity, venture capital, leveraged buyouts, IRR, MOIC, enterprise value, EBITDA, compounding, inflation and three meanings of margin. Across 51 sections they include 96 section citations to 19 distinct source URLs and worked example tables. The article files credit the drafting software. Source access and independent arithmetic checks do not constitute a signed editorial decision. Because GitHub source is public, do not put confidential drafts, reports or keys in it.

## Setup and maintenance

Use Node 22 or later and a clean feature checkout. Site presentation passes rewrite many generated files, so use a disposable worktree for builds. Do not commit generated package output.

```sh
npm ci --no-audit --no-fund
npm run test:wiki
node scripts/wiki-editorial.cjs status
npm run vercel-build
node scripts/test-wiki-release.cjs
npm run test:edge-publication
npm run preview:wiki
# In another terminal
FYNX_CHROMIUM_PATH=/usr/bin/chromium node scripts/test-wiki-browser.cjs
```

The local draft server uses `http://127.0.0.1:8788/wiki` and a separate `output/wiki-preview` directory. Keep it on loopback. The release can also be checked with `npm run preview:site` on port 8787. `node scripts/preview-wiki.cjs --release` serves only the finished `dist` on all interfaces on port 3000 for a controlled Cloud preview. Do not put drafts in dist. Set `BROWSERS=chromium,firefox,webkit` with matching Playwright binaries to expand the browser run.

1. Check the existing records and aliases with `node scripts/wiki-inventory.cjs --json`. Reuse a matching concept. Define any equivalence that needs a different spelling in `lib/wiki/articles.cjs`. Retain distinct ambiguous meanings. Search for CMA and margin before changing alias handling.
2. Add one JSON file in `content/wiki`. Use a stable unique ID, descriptive nonreserved slug, real writer, UTC timestamps, jurisdiction, level, categories, plain text sections, optional tabular data, citations by one-based source number, source metadata and typed related slugs. The strict schema, relation checks and uniqueness checks live in `lib/wiki/articles.cjs`. The renderer escapes text and accepts HTTPS source links. Treat user-supplied URLs as untrusted and check the publisher manually.
3. Link a supported calculator via `content/topic-products.cjs` or a checked supplemental route in `lib/wiki/reference.cjs`. Add numerical tests. The first batch uses the private fund returns, LBO, startup funding, investment appraisal, company valuation, company financials, compound growth and economic indicator tools and the futures margin lesson. No new calculators were needed. Existing Terminal, Pro, Money, AI and course entitlements remain intact.
4. Follow the [signing, correction and rollback runbook](wiki-editorial.md). Run `node scripts/wiki-editorial.cjs audit "$(git rev-parse origin/main)"` against a fresh trusted base. Require this check in protected CI before first publication. Release and withdrawal are explicit, separate actions. Do not edit the signed release on main while its replacement is in review.
5. Check both signed and unsigned views. `scripts/package-static.cjs` starts a clean artifact and runs `scripts/build-wiki.cjs` after the existing page generation passes. Only the resulting eligible records feed pages, backlinks, the sitemap and `assets/resource-index.json`. A packaging guard rejects accidental root Wiki HTML. A content fingerprint changes search data and script URLs on revisions. Purge prior HTML and obsolete data objects during release or withdrawal. For rollback of the feature, revert its PR and redeploy the previous package and matching Worker route inventory. No schema rollback is required.

The branded reader uses the shared theme initializer, Inter Tight, consent controls and FYNX amber. Its compact masthead returns to FYNX News. The existing responsive More menu and Learn, Glossary and Map pages provide entry points. Original decorative illustrations were generated for this feature and encoded as WebP. All substantive information is available in text. No copied publication imagery, video or fabricated ratings.

## Discovery and operations

- The existing header uses the resource index for tool and reference results. Wiki records carry a distinct content type. Ticker and news matching remain unchanged. Search terms stay in the browser while typing. A submitted query uses the same-origin URL. Do not export query strings, identifiers or corrections to analytics or AI. The static index loads on focus or on the results page. Avoid a simultaneous multithousand-page import. Shard by language and vocabulary prefix and paginate long category and letter groups before scaling past the current English catalog. The current build fully regenerates Wiki output.
- After approval and Pages rollout, generate the Worker inventory from that exact artifact with `node cloudflare/domains/prepare.mjs` and have the authorized edge operator review and deploy the matching domain configuration. Verify the public host, legacy host redirect, `.html` and trailing slash 308s, genuine missing-page 404s, social metadata and index exclusions. There are no article slug migrations in this change. For future renames keep the ID, require an approved one-hop mapping in the existing redirect handlers, update references and test old URLs before changing the slug.
- In the verified Search Console property for `fynxnews.com`, open **Indexing → Sitemaps**, submit `https://fynxnews.com/sitemap.xml` once, then inspect `https://fynxnews.com/wiki` and each newly published batch. Compare Google's selected canonical to the declared URL, monitor Page indexing exclusions, and filter Performance by page prefix `https://fynxnews.com/wiki` for impressions, clicks and landing pages. Do not submit the preview. Search Console ownership and production access were unavailable.
- No new tracking was enabled. For future consented measurement, use the existing first-party pipeline with an event name and only allowlisted fields. Suggested events are `wiki_search` (zero, one or many results), `wiki_read` (released ID and 25/50/75/100 percent depth), `wiki_tool` (released ID and catalog tool ID) and `wiki_conversion` (aggregate referral surface). Honor DNT, GPC and consent withdrawal. Track correction turnaround privately in the restricted inbox. Do not put reader input into event fields.
- AI answers, native iOS integration, new translations, saved articles and an external knowledge API remain out of this release. These require separate approval or verified product-specific data. Use the canonical web URLs in clients. No separate search provider or premium gate was added.

## Verification on the feature branch

Checks used clean copies of the main snapshot plus the candidate files. The initial unbuilt tree had four SEO failures due to missing generated pages and social assets. The normal build-first baseline and feature branch both passed all 150 SEO tests.

| Check | Result |
| --- | --- |
| `npm run build`, `npm run build:site`, `npm run vercel-build` | Passed. Packaging and localization rerun after release safeguards. |
| `npm test`, `npm run test:desk`, `npm run test:tools`, `npm run test:discovery` | 226, 319 and 663 reported Node tests plus standalone checks and discovery passed. Existing jsdom CSS parser diagnostics and a breakeven calculator observer warning are visible in logs. |
| `npm run lint:edge`, `lint:accounts`, `typecheck:edge`, `typecheck:accounts` | Passed in their existing scopes. |
| `npm run test:wiki`, editorial audit, `node scripts/test-wiki-release.cjs` | 32 tests and source inventory passed. All 22 release routes, 44 redirects and 13 intentional 404s checked. 19 source URLs returned 200 after redirects. |
| Publication and domain audits | 2,581 pages, 148,216 local references, 2,164 canonical sitemap targets and zero errors. Two unrelated warnings on account-settings and Terminal. 33 release, Worker and security tests passed. |
| Existing browser and HTTP checks | 2,492 legacy routes and 30 social crawler previews passed. 34 signed-out desktop/mobile page checks, saved portfolio, bookmarks and auth links passed. |
| Wiki browser and accessibility checks | Chromium 156, Firefox 153 and WebKit 26.5 on Linux. Desktop, tablet, 390px and 320px layouts, keyboard, theme persistence, search disambiguation, filters, retry, article anchors, report validation and navigation. Ten axe-core scans covering light and dark home and eight page types had zero automated WCAG A/AA violations. |
| Local measurements | Chromium review home LCP 924 ms initially and 1,720 ms on repeat, CLS about 0.0009 on both local lab loads. Gzip measurements of release home HTML about 3.3 KB, two Wiki scripts about 5.5 KB combined, CSS about 4.7 KB and deferred search index about 191 KB. No field Core Web Vitals or real-device claims. |

No production deploy, merge, DNS change, actual payment, account mutation, mail delivery, screen reader session, native device run, Search Console submission or expert sign-off occurred. Confirm real assistive technology, mobile hardware and production CDN behavior before rollout.

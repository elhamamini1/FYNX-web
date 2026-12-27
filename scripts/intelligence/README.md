# Checking and correcting Intelligence

Use a disposable checkout for publication work. A check date on the hub means a feed and market snapshot were processed. It does not imply a new article. Compare the newest brief with the source links, original reporting times and each instrument’s observation time.

## Diagnose an empty run

1. Inspect the Publish FYNX Intelligence job summary and feed success count. The summary separates successful checks without new briefs from failures. Counts reset if the GitHub Actions cache expires. An event can trigger several screening flags. Input exclusions, such as repeated URLs, occur before grouping.
2. Compare latest input and market snapshot times, grouping count, redirects remaining unresolved, stale observations, rejected reasons, review holds, and publication limit. Do not relax evidence thresholds to fill the feed.
3. Use a permitted offline fixture directory containing feeds.json and markets.json. Optional redirects.json maps exact safe feed URLs to confirmed publisher URLs. Run `node scripts/build-intelligence.cjs --offline <directory>` in the disposable checkout, then run the two checks below. Never commit a fixture publication.
4. Inspect the original article and its dated sources. The reporting count estimates distinct evidence and cannot prove independent reporting. A delayed quote may predate publication. Session changes cannot measure an isolated effect of a report.

## Review, correct and republish

* The rolling queue in intelligence/data/review.json records the decision, reason, time and feed article IDs. Resolve those IDs against the permitted feed in an authorized environment. Never copy unpublished material into a public issue. A held item remains available through the source reader. An uncertain link requires evidence for the instrument before a comparison can be published.
* For an existing brief, preserve the slug, original publication, previous source IDs, attribution and prior correction history. Verify the reported figures, license and observation window against original sources. Correct the record in a review branch. Add a dated explanation and retain the previous revision in Git. Use the approved review ledger in content/intelligence-reviews.json. No reviewer should approve a revision without checking every source and the original contribution.
* Each ledger entry binds to the exact content digest shown by `node scripts/intelligence/editorial.cjs`. Append entries in time order with status, digest, at, reason and reviewer. A genuine approval needs checkedSources containing each original URL and originalContributionChecked set to true. Only an approved event can supply a correction statement. Any content change requires a fresh decision. Mechanical adjustments have separate evidence and must never be described as human approval.
* Run `node --test tests/intelligence/*.test.cjs` and `node scripts/intelligence/editorial.cjs`. In an isolated preview run `node scripts/build-news-seo.cjs` before the standard website package steps. Check the protected preview for correction history, exact links, dates, archive, map and sitemaps. Verify that review.json and the full archive payload are absent from the public package.
* Use the normal owner-approved release process. A rollback restores the prior generator and presentation code. Preserve articles, original URLs and the append-only decisions. If an editorial correction must be reversed, append a new verified correction instead of erasing the history.

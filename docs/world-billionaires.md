# World Billionaires

The directory lives at `/billionaires/`. The existing news desk remains at `/news/billionaires`. Both link to each other. The public domain worker serves the directory and canonical URLs on `fynxnews.com` using the existing publication pipeline.

## Data and timing

The [RTB archive](https://github.com/komed3/rtb-api) maintained by Paul Köhler compiles estimates from Forbes. Its [license](https://github.com/komed3/rtb-api/blob/main/LICENSE) is included with the data. Upstream coverage, timeliness, and estimates can change. A one-week check can find the same edition. Confirm the source and portrait terms for the intended publication and monitor upstream schema changes.

The Monday 13:37 UTC workflow reads the archive’s latest date, retrieves the dated list, and checks up to eight preceding weekly dates. It validates coverage, dates, unique IDs, rank order, units, and totals. Publication requires a complete valid current list. Entries below US$1 billion are excluded before rounding. Input values are in millions of US dollars and indexed values are in billions. The API timestamp represents a UTC calendar date, with no intraday price claim.

The checked-in snapshot stays in place if the current list fails validation, is over a week old, or moves backwards. An unavailable prior observation produces a missing comparison. Dates on the chart are spaced by elapsed time and dotted lines mark gaps. The weekly change uses the same ID and name seven days earlier. The top-ten change compares each date’s ten highest estimates, so constituents can change. A family entry belongs to the combined wealth estimate. Age filters only include reported ages.

The scheduled job needs to run on the default branch with permission to write the validated JSON. A successful job triggers the normal Pages build via workflow_run. Source code on a review branch does not activate the schedule. After release, check the first scheduled run, public feed date, profile canonicals and sitemap. Google controls crawling, indexing and placement.

## Editing and verification

- Edit the original company and biography notes in `content/billionaire-profiles.cjs`. Use the archive slug and exact name. Recheck each profile's cited background source before changing editorial text.
- Place appropriately licensed images in `assets/images/billionaires/`. Credit the author, source page, license and license URL in `content/billionaire-photos.json`. Missing portraits use initials. The refresh never copies upstream image or biography fields.
- Run `npm run refresh:billionaires` to update the numeric observations, reported business facts, and editorial joins in `assets/data/billionaires.json`. Review changes before publication. Editorial writing and portrait rights remain manual.
- Run `npm run build:billionaires` and `npm run test:billionaires` for the feature alone. For site QA run `npm run build:site`, `npm run test:seo`, `node scripts/package-static.cjs`, `npm run test:site-http`, `node scripts/build-i18n-pages.cjs`, and `npm run test:edge-publication` in order.
- The generated HTML includes the leading 25 rows, original profile pages, structured data, links and photo credits. The client searches and filters the complete snapshot. Each basic detail view has a shareable query URL that canonicalizes to the directory. Only fully written profiles get separate sitemap entries.
- The generated lightweight name and company index serves site search. The native iOS reader uses the full same-origin public JSON. Its separately bundled offline selection is refreshed with the app's existing platform exporter.

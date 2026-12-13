# Finance World public news

## Build and review

Run the release build in a clean checkout. It regenerates presentation HTML and cache versions throughout the public site. Review source edits separately from that generated output.

```sh
npm ci --ignore-scripts
node --test scripts/test-news-world.cjs
npm run vercel-build
npm run test:seo
node scripts/test-i18n-release.cjs dist
node scripts/test-site-http.cjs
npm run preview:site
```

Open [News](http://127.0.0.1:8787/news), [Sports](http://127.0.0.1:8787/news/sports), [Weather](http://127.0.0.1:8787/weather) and [Property](http://127.0.0.1:8787/news/real-estate#calculators). The static server handles page URLs. Weather and scores require the public Vercel function or a local test proxy. Test a deployment preview with both hosts available before publishing.

## What owns each feature

- `assets/js/public-sections.js` supplies menu paths, public section metadata and routes for `scripts/build-sections.cjs`. Reuse an existing route by specifying its absolute path. A bare slug creates a section under `/news/`. Keep group labels, translations and topic rules in sync.
- `public-menu.js` shares desktop and compact navigation. Public visitors use the existing account and sign-in destinations. Keep product-specific headers, plan checks, protected account data and broker code outside this feature.
- `coverage.js` loads a dated index, checks publisher metadata and deduplicates results. The original newsroom and magazine renderers append articles without discarding visible rows. A final batch may contain fewer than ten stories. Check repeated clicks, a failed request, missing images, a saved story, reloading the reader, and browser Back.
- The internal reader resolves a section and a URL digest against its archive. A digest identifies a URL, not the accuracy of a claim. Headline-only records show available source information. Only use images, summaries, facts and related media with suitable evidence and reuse rights. Aged-out or removed items can lose their full brief. An original publisher may require a subscription.
- `world-features.js` handles sports, property calculations, print, Earth video, a word puzzle and browser-local briefings. No email is sent. Rates and house price history open the [Freddie Mac series](https://fred.stlouisfed.org/series/MORTGAGE30US) and [FHFA series](https://fred.stlouisfed.org/series/USSTHPI) on FRED. The calculators use USD and reader inputs.
- `world-weather.js` uses MapLibre, [OpenFreeMap](https://openfreemap.org/), [MET Norway](https://api.met.no/doc/TermsOfService) forecasts and sun times, and US [NWS](https://www.weather.gov/documentation/services-web-api) alerts. Browser permission controls geolocation. Forecast requests send rounded coordinates. Check local times, unit conversion, city selection, location refusal, WebGL failure, and unavailable alerts. No alert feed does not imply a safe forecast.
- `fn/world.js` restricts provider requests to known services. [OpenLigaDB](https://www.openligadb.de/) supplies German soccer fixtures, results and standings. It is community-maintained and can lag. Verify availability before advertising live coverage. NASA videos stream on request. Check [NASA media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/) and each item's credits before adding media.
- Spanish and French strings, localized URLs and metadata use the existing international build. Check both the standard and language sitemaps, canonical links and hreflang. Published translations and source-language coverage vary. Preserve original labels where translation is unavailable.

## Reproduce and refresh data

The [GDELT Project](https://www.gdeltproject.org/) provides public GKG metadata. Keep the attribution visible. The collector accepts publisher page timestamps and HTTPS source links. It stores headlines and attribution metadata only. Topic rules are heuristic and need editorial review. Check representative headlines whenever changing them.

```sh
python3 scripts/collect-news.py /tmp/fynx-refresh --previous dist/assets/world/news
python3 scripts/collect-news.py /tmp/fynx-review --source /path/to/gkg-archives --seed --limit 45
python3 scripts/build-news-cities.py /path/to/cities5000.zip /tmp/fynx-cities.json
```

The first command uses HTTPS and curl. The second processes local GKG CSV zip files, including translation archives, and creates a candidate fallback. Inspect its languages, counts, dates and topics before replacing `scripts/news-seed.json`. The build splits it into section files. The third command creates a reduced index from the [GeoNames cities5000 export](https://download.geonames.org/export/dump/). Retain attribution under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) when updating `assets/world/cities.json`.

## Release dependencies

Publish static Pages and the Vercel functions `fn/world.js` and `fn/search.js` together. Verify the existing World data job publishes `news-*.json` on the data branch, including the search index. Scheduled refreshes use independent English and translation manifests, rotate a historical sample, and merge the prior archive. The maximum is 400 reports per language per desk within 366 days. Search covers up to 6,000 recent records over seven days. Unavailable downloads must preserve prior reporting. Check timestamps and affected categories after outages.

The public connectors add no paid key. Additional sports rights, worldwide alert feeds, commercial editorial imagery, publisher text, email delivery and full translations need separate provider or editorial arrangements. No production account, billing, or trading changes are part of this rollout.

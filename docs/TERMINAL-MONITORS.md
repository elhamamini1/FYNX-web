# Professional Terminal monitors

Find both groups in **Functions**, or use the command bar. Open a panel for sorting, source links and CSV export. Browser Back returns to the prior filters. Fields with a dash are unavailable.

| Command | Workflow |
| --- | --- |
| `SECW` | See six filing panels together. Choose 1, 3, 5 or 10 available filing days and optionally a capitalization limit. Unknown caps remain visible unless you clear the checkbox. |
| `SECW MARA` | Filter the wires and show issuer history in panel six. Alternatively enter a symbol or CIK in the filter and press Enter. Issuer history covers a separate period from the filing wires. |
| `OFFR` · `TOXF` | Review prospectuses, registrations, current reports and financing language. Open the original EDGAR document to check matched terms. |
| `EFCT` · `DLST` | Inspect registrations, effectiveness and withdrawal notices, listing notices and Form 25. |
| `13DG` · `F144` | Look up beneficial ownership by reporting person and proposed sales by lot. Multiple reporting persons may report the same shares. |
| `SHLF MARA` | Choose a file number to see amendments and prospectuses. Read the opening terms, review SEC search hits and enter verified figures in a temporary worksheet. |
| `SITR ALL` | See six world panels together. Select a region in the top row and use Open for the full monitor. |
| `SITR Taiwan` | Filter regional observations and map layers. The US notice search is nationwide. Special-use reference areas are shown in the Caribbean where covered. |
| `GEOR Iran` | Inspect topic share, negative language, conflict terms, hourly activity, related instruments and source headlines. |
| `PRTS Singapore` · `CHOK Hormuz` | Inspect received ships, tanker and cargo counts, movement, anchorage and sample history. The default area has the most observations. |
| `MIL` | Filter sampled military aviation reports by region, class, callsign, registration or type. Select a matrix count to drill down. |
| `BMAP` | Use the existing WORLD desk. Enable Military aircraft in Intelligence layers to see recent positions. |

## Data and limits

- The [SEC filing search](https://www.sec.gov/edgar/search/) supplies metadata. The [SEC submissions service](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) supplies up to 1,000 recent filings per issuer. Shelf joins use both CIK and the complete 333 file number. A three-year review date only prompts further review. The display records events and makes no determination of remaining eligibility.
- The monitor excludes structured 424B2 filings from the scheduled search. The publisher fills details incrementally at up to 360 reads per run. The on-demand Read action checks the accession, form and CIK. The reader stops after the first document or 256 KiB. Terms use the first 40,000 normalized characters and amounts use the first 14,000. Mentions may refer to prior transactions. Prices use the Terminal scanner and only single-symbol, per-share offers qualify for price comparisons. A [Form 144](https://www.sec.gov/files/form144.pdf) entry describes a proposed transaction.
- The country feed supplies deduplicated, timestamped headlines. The GEOR score is a FYNX coverage measure. It equally weights headline share scaled to 5%, the ratio to the prior seven-day share scaled to 4×, and percentages of topic headlines with negative and conflict terms. Each component is capped at 100. It needs three matches, seven comparable daily samples and a positive mean. Topics overlap and keyword matches can miss context.
- The existing AISStream snapshot is a bounded receiver sample. Counts use the published positions, deduplicated by MMSI. Port boxes extend roughly 30 km from the reference site. Chokepoints use fixed rectangles. Still includes moored, anchored and slow vessels below 0.5 knots. Neither total traffic nor waiting time can be inferred from these samples. Public service uses reported [AIS vessel type codes](https://www.navcen.uscg.gov/ais-class-a-reports).
- [FAA flight restrictions](https://tfr.faa.gov/) are shown separately from [FAA special-use chart boundaries](https://www.arcgis.com/home/item.html?id=dd0d1b726e504137ab3c41b21835d05b). The latter use simplified chart polygons for two Caribbean views. Check the [official schedule](https://sua.faa.gov/sua/siteFrame.app) for activity. Bluesky opens a regional search. The monitors are unsuitable for navigation.
- Public [ADSB.lol observations](https://www.adsb.lol/docs/open-data/free-adsb-api) and their derived counts are a separate open database under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The MIL page links to this file. The publisher retains a current rounded sample and aggregate history. The globe suppresses failed or stale samples. Aircraft type labels are approximate. The comparison uses observations with numeric altitude within one hour of the same time on at least seven of the last fourteen days. Reception can change between samples.

## Release and verification

The existing Professional packaging step bundles the plugins. The research service adds read-only `capital` and `terms` actions to the Vercel endpoint and the shared Firebase handler. Release the research handler with the site. The signed-in flow still uses the existing membership check.

The SEC workflow writes only to `sec-wires-data`. It requests updates at 20-minute intervals during weekday collection windows, pauses on rate limiting and keeps prior results on failure. A declared `SEC_USER_AGENT` can be set for the publisher. The site can fall back to the daily market-discovery index without item codes or times. The WORLD workflow adds `situations.json` and `aviation.json` to its existing half-hourly job. Ship coverage depends on the existing AISStream connection. Scheduled runs may be delayed. Check the source dates and partial coverage labels in each panel.

Run the deterministic tests with Node 22 or newer. The browser test uses the existing Playwright harness with local samples and Chromium.

```sh
node --test scripts/test-sec-wires.cjs scripts/test-situations.cjs
node --test scripts/test-sec-wires-browser.cjs
node --test scripts/test-world-intel-card-focus.cjs scripts/test-terminal-world-ships.cjs
```

# Economic Data Explorer

The public page is `/markets/economic-data`. Select **Liquidity**, **Recession monitor**, **My indicators**, **World indicators** or **Open FRED CSV**. The existing Macro Desk links to the new views. The global map and rankings share a selected year. Choose a country to update the chart. The map omits areas absent from the bundled small-scale geography. The full ranking remains available.

## Data boundaries

The [FRED services agreement](https://fred.stlouisfed.org/legal/) includes additional prohibitions on API caching, archiving, software development and training. A free key alone does not establish reuse permission for a commercial economics database. [API application terms](https://fred.stlouisfed.org/docs/api/terms_of_use.html) and [key requirements](https://fred.stlouisfed.org/docs/api/api_key.html) apply separately. This collector uses original agencies. It never calls FRED, consumes FRED graph CSV files or reads the older Finance snapshots. Familiar codes in existing URLs identify equivalent US indicators. The legacy local CSV reader remains isolated from the brief, data publisher and AI.

| Coverage | Direct source and definition |
| --- | --- |
| Labor, payrolls, CPI | [BLS](https://www.bls.gov/developers/termsOfService.htm). Existing monthly price levels use seasonally adjusted series. The new 12-month headline and core rates use unadjusted indexes. The annual change option computes a separate transformation of the selected series. |
| Consumption and output | [BEA NIPA releases](https://www.bea.gov/data/gdp/gross-domestic-product) and [PCE](https://www.bea.gov/data/personal-consumption-expenditures-price-index). GDP growth is annualized quarterly growth. Current-dollar GDP and personal consumption spending are annual rates in billions. |
| Financial conditions | [Federal Reserve Board](https://www.federalreserve.gov/disclaimer.htm) H.4.1 Wednesday balances, H.6 money, H.8 commercial banks, H.15 rates and G.17 production. The reverse repo balance covers all counterparties. The short-term spread subtracts three-month bills from 90-day AA nonfinancial commercial paper. |
| Rates and debt | [Treasury yields](https://home.treasury.gov/resource-center/data-chart-center/interest-rates) and [Debt to the Penny](https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/about). [New York Fed](https://www.newyorkfed.org/privacy/termsofuse) EFFR and SOFR retain their separate attribution. Earlier Board history is identified separately. |
| Housing and retail | [Census economic datasets](https://www.census.gov/econ_datasets/) and [FHFA National Mortgage Database](https://www.fhfa.gov/data/nmdb). Outstanding-loan rates are original contract rates on active mortgages across terms. |
| Claims and energy | [Labor Department claims archive](https://oui.doleta.gov/unemploy/claims.asp) and [EIA first-purchase price](https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=F003048623&f=M). These archives can lag advance claims and spot-market publications. |
| International | The existing [World Bank WDI](https://databank.worldbank.org/source/world-development-indicators) catalog is filtered by the project's CC BY 4.0 allowlist. Country coverage depends on the indicator and year. |

## How to read the measures

- The Sahm-style estimate uses seasonally adjusted unemployment and the latest revised history. Each three-month mean requires all its months. Compare it to the lowest available three-month mean among the preceding twelve months. Require at least nine complete previous means and disclose the latest number used. A 0.50 percentage point gap signals labor weakness. For official US cycle dates see [NBER](https://www.nber.org/research/business-cycle-dating).
- Compare identical reporting frequencies on matching dates. Different frequencies and weekly series ending on different weekdays use the final observation in each shared month, or quarter if a quarterly series is selected. No interpolation is used. The CSV and JSON retain actual observation dates and source attribution. The first day labels a monthly or quarterly period. It does not identify the release day.
- A positive base is required for rebasing to 100. If different units prevent a level comparison and the base is nonpositive, use the standardized view. Each line subtracts its own mean and divides by the population standard deviation across the same displayed periods. Zero variance cannot be standardized.
- The 2007–10 and 2019–21 views show the available revised history. The revision log records up to 200 changed values per series observed between successful same-source snapshots. It does not reconstruct initial releases. New dates and extended coverage are excluded from revision counts.
- **My indicators** uses local browser storage. Open the page to check for changed readings, or keep it visible for 15-minute checks. The shared publisher runs three times per day. A check does not request a new release from the agency. The calendar has its own source, schedule and release reminder tools.
- The numbered brief is calculated from the displayed data. The optional Assistant uses the existing research service only on submission, for current direct-government data. Imported files, holdings, saved lists and calendar rows are excluded. Unsupported citations and ungrounded figures suppress the answer. AI availability depends on the existing backend configuration. Review source notes before relying on an interpretation.

## Publication and validation

The existing Refresh Market Discovery workflow publishes the expanded `economy.json` on its existing data branch. No new API key, subscription, database, service or deployment route is needed. The refresh runner uses Node 22 and the system unzip executable. Its data collection uses network and runner capacity. A new feature on the page can be unavailable while an older snapshot is still in circulation.

The schema adds optional description, earlier history, tracking date and revisions to existing series. For developer use, select **Download JSON** on a chart for per-observation records with their period, original date, transformed unit, value, provenance, retrieval time and freshness. For Excel see [Power Query](economics-excel.md). No paid API scope or account permission changes are included.

Run the offline suites with `npm run test:desk`, `npm run test:macro` and `node --test scripts/economics/*.test.cjs scripts/test-fynx-assistant.cjs scripts/test-release-assets.cjs scripts/test-fynx-calendar*.cjs scripts/test-calendar-tabs-accessibility.cjs`. The exported `economy(previous, Date.now())` in `scripts/refresh-market-discovery.cjs` exercises the US publisher independently of equities and filings. Respect the shared BLS request limit.

After an authorized release, verify the data branch contains the expanded series and the deployed page reads it. Check a WDI year change, a local file import, the first historical revision after an agency update, the stale-source warning, and the Assistant's availability. Keep any separate review of legacy FRED display rights independent of this collector.

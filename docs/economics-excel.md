# Refresh FYNX economic data in Excel

The [Power Query template](../assets/data/macro/economics-power-query.txt) loads U.S. unemployment and the Consumer Price Index into a single table by default. It reads one [public FYNX snapshot](https://raw.githubusercontent.com/elhamamini1/FYNX-web/market-discovery-data/economy.json) from GitHub. It needs no account or API key. The query sends no worksheet contents, series selections or portfolio information.

## Connect a workbook

1. In a desktop edition of Excel with Power Query web access, open **Data → Get Data → From Other Sources → Blank Query**. Mac users can choose **Get Data (Power Query) → Blank Query** where available.
2. Open **Home → Advanced Editor**, replace all the existing code with the text of the template, then choose **Done**. If prompted about the GitHub address, select **Anonymous**.
3. Check the preview for a row per period and series. Choose **Close & Load**. Use **Data → Refresh All** whenever you want to fetch the latest available snapshot.

Microsoft documents [creating a query](https://support.microsoft.com/en-us/excel/create-load-or-edit-a-query-in-excel-power-query) and [Power Query for Mac](https://support.microsoft.com/en-us/excel/import-and-shape-data-in-excel-for-mac-power-query). If your edition or network blocks web queries, use the economic chart’s CSV export for a static copy.

## Choose indicators

Change only the list on the line beginning with `Requested`. IDs are case-sensitive. For example, use `Requested = {"DGS10", "DGS2", "T10Y2Y"},` to compare two Treasury yields with their spread.

| ID | Measure | Unit |
| --- | --- | --- |
| `UNRATE` | Seasonally adjusted unemployment rate | Percent |
| `CPIAUCSL` | Seasonally adjusted all-items CPI | Index |
| `PAYEMS` | Total nonfarm payrolls | Thousand jobs |
| `DGS10`, `DGS2` | 10-year and 2-year Treasury yields | Percent |
| `T10Y2Y` | 10-year yield less 2-year yield | Percentage points |
| `cpi-yoy`, `pce-yoy` | Annual changes in consumer price indexes | Percent |
| `gdp-growth` | Annualized quarterly change in real GDP | Percent |
| `m2`, `fed-assets`, `reserves` | Money stock, Federal Reserve assets and reserve balances | Billions of U.S. dollars |

A missing ID stops the refresh. Check the published snapshot’s `series` keys to see which IDs are available. New series appear after the corresponding publisher update. Only the government sources listed in the query are supported. Preserve the source and retrieval columns when sharing results.

## Read the dates and status

- **ObservationDate** identifies the measurement period. Monthly and quarterly observations use the first day of the period. Periods without observations have no row. A value of 4 with a percent unit means 4%. Avoid applying Excel percentage formatting to that value.
- **LatestObservation** is the newest period for the selected indicator. **RetrievedUTC** is when FYNX retrieved the data. A workbook refresh never changes the underlying retrieval date.
- **Stale** flags a stored fallback, a retrieval older than 72 hours, or a latest observation older than 8 days for daily data, 24 for weekly, 95 for monthly or 200 for quarterly. It is evaluated at workbook refresh time. A failed refresh may leave the last table on your sheet. Check the Excel refresh status before using it.
- **EarlierHistory** marks older observations from a separate government source. Those rows precede the main series and retain their own attribution. Revisions may change previously reported values.

Retain **SourceNotice** for the Bureau of Labor Statistics disclaimer. See the [BLS API terms](https://www.bls.gov/developers/termsOfService.htm).

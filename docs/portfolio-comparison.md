# Portfolio comparison

Open **Portfolio Tracker → Fund overlap & proposals → Compare portfolios** on the web. On iOS, open **Portfolio → Reports → Fund overlap & proposals** and show balances. The existing manual portfolio remains the source of tracked positions. Linked broker accounts, other manual portfolios and strategy portfolios stay separate. Only the visible tracked book is available for automatic inclusion.

The comparison is an in-memory worksheet. It never edits or trades positions. Use account aliases, omit personal identifiers and check that a supplied snapshot does not duplicate the tracked book. A missing tracked mark blocks inclusion until refreshed. A complete independent USD snapshot can be analyzed by deselecting tracked positions. Unknown costs are irrelevant to the comparison.

## CSV inputs

Paste rows or use UTF-8 CSV files with these optional headers. Use ungrouped decimals with a period separator and up to eight decimal places. Use matching ticker symbols and a single return currency. Rows are long-only. Quoted commas, thousands separators, nested funds and automatic symbol matching are unsupported.

| Field | Columns | What to supply |
|---|---|---|
| Other accounts | `account,symbol,value_usd` | Positive current USD values. Aggregate lots per account and ticker. Up to 20 aliases plus the visible tracked book. |
| Fund constituents | `fund,symbol,weight_pct` | Positive percentage points from a dated fund disclosure. One level, up to 32 funds. Supply the fund ticker as a position in the account or model. Partial files are accepted. |
| Proposed models | `model,symbol,weight_pct` | Up to four alternatives totaling 100% each. Enter `USD.CASH` for cash in any book. |
| Monthly returns | `month,symbol,return_pct` | One completed YYYY-MM and signed percentage return per top-level security including cash, funds and benchmark components. Use a consistent return basis and consecutive dates. |
| Benchmark | `benchmark,symbol,weight_pct` | One optional weighted comparison totaling 100%. Supply monthly returns for all benchmark components. |

Use up to 512 KB per field, 1,000 rows per accounts, model or benchmark field and 10,000 rows each for fund holdings and returns. Historical comparisons support up to 360 completed months. The worksheet rejects duplicates and missing returns. Annual fee inputs are optional. Rate fields use percentage points and apply to a fixed starting balance for one year, with one common proposed rate. Record a source and date so the report preserves the reference.

## Reading results

A holding's mapped dollars equal direct dollars plus each fund value multiplied by the constituent weight. For recognized ETFs and supplied funds, undisclosed weights stay unmapped. Other symbols are treated as direct unless fund rows are supplied. A partial matrix can understate exposure. Pairwise overlap sums the smaller disclosed weight for each shared symbol. A partial disclosure makes that sum a lower bound.

History is a hypothetical fixed-weight comparison based on supplied monthly returns. Today's weights are reset at each month start. Actual investor returns may differ. No additional fee, tax, flow or transaction cost adjustments are applied. Growth begins at 100. Drawdown compares month-end wealth to the highest observed wealth including the initial balance. Annualized sample volatility uses monthly standard deviation times the square root of 12 once at least 12 months are supplied. Each contribution is the sum of weighted monthly return times wealth entering that month, relative to the original balance. Contributions add to cumulative return in percentage points, before rounding.

**Save printable report** downloads a private standalone HTML document on the web, including all accounts and models. The existing verified Pro check governs the native PDF summary, which includes the top 20 mapped holdings in each portfolio and the top five absolute return contributors per series. Export files contain private data. Draft inputs are not synced. Existing portfolio and account synchronization is unchanged.

## Coverage boundaries

The comparison extends existing portfolio analytics and report exports. The reference workflows are [Koyfin's holdings matrix](https://www.koyfin.com/help/model-portfolio-holdings-matrix/), [model portfolios](https://www.koyfin.com/features/model-portfolios/) and [client proposals](https://www.koyfin.com/features/proposals/). This local workflow does not import a licensed constituent database, maintain permanent client or household records, interpret unstructured brokerage PDFs, connect new custodians, infer missing prices, supply an investment recommendation or execute proposals. It has no nested or leveraged model support, historical allocation schedules or automatic changes to customer accounts.

## Checks

- Run `node --test scripts/test-research-exposures.cjs scripts/test-research-holding-undo.cjs scripts/test-research-portfolio-refresh.cjs scripts/test-research-focus.cjs` from the web repository.
- With the site running locally, run `FYNX_BASE_URL=http://127.0.0.1:47198 node scripts/test-browser-research-exposures.cjs`. The browser regression uses a new guest context and synthetic CSV inputs.
- Run `bash tools/portfolio-exposure-tests/run.sh` from the iOS repository to test the production Foundation calculations using the same synthetic cases.

## Optional web disclosure lookup

Choose **Find disclosed fund holdings from SEC filings** and enter a share-class ticker. Matching happens locally using the same dated files as the Funds page. Check the fund series, filing date, asset names and tickers. Explicit confirmation adds only unique, eligible reported tickers. Any remainder stays unmapped. Positions are never rescaled to 100%. Existing constituent rows block a second import for the same fund. A single top-ten list cannot establish the absence of other overlapping positions. When all imported rows remain present, the export includes the reporting date and SEC link.

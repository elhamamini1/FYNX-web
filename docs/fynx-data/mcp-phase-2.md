# FYNX MCP integration (phase 2 specification)

Existing server: `https://fynx-c7a28-mcp.web.app/mcp`. Its source is not in GitHub; Cloud Monitoring alerts exist for "FYNX MCP protocol initialization failure" and "FYNX MCP HTTPS health failure", with no notification channel attached. **Do not rebuild or replace it.** Phase 2 extends it once its source is available.

## Principle

The MCP server is another distribution channel (`mcp`). It must use the same catalog and license guard as the Developer API, and the same keys, metering and rate limits.

## Tools to add

| Tool | Input | Backed by | Notes |
|---|---|---|---|
| `fynx_data_catalog` | `category?`, `query?` | `datasets.catalog()` | Returns only datasets with `channels.mcp === true` |
| `fynx_fx_reference_rates` | `quote`, `limit?` | Developer API `/v1/markets/fx` | ECB |
| `fynx_treasury_records` | same as API | `/v1/markets/treasury` | |
| `fynx_company_search` | `query`, `limit?` | `/v1/markets/companies` | SEC |
| `fynx_company_filings` | `cik`, `group?`, `limit?` | `/v1/markets/filings` | SEC |
| `fynx_company_financials` | `cik`, `limit?` | `/v1/markets/financials` | SEC |
| `fynx_company_revenue` | `cik`, `limit?` | `/v1/markets/revenue` | SEC |
| `fynx_data_status` | — | `fynxDataStatus` | Feed freshness |

Calculation tools (risk, options, indicators) can map one-to-one to the existing stateless routes.

## Required behaviour

1. Call `license.assertDistributable(source, 'mcp')` before returning any data. Never expose display, restricted, review or private sources.
2. Include the response's `license` block in every tool result so assistants can attribute it.
3. Authenticate with a FYNX API key (`Authorization: Bearer fynx_…`), so usage is metered against the same plan.
4. Route data reads through the Developer API (`runOperation`) rather than calling providers directly, which avoids a second cache and a second bill.
5. Attach the existing "FYNX website operations" email channel to the two MCP alert policies.

## Acceptance tests

- Every tool listed by the server maps to a dataset where `channels.mcp === true`.
- A request for a restricted source returns a license error, not data.
- Calls are logged in the developer request log and count toward the plan's usage.

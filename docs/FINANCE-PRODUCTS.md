# Finance products

43 free pages in four groups that share one frame, one set of private records and one library of formulas. The status of all 691 Finance Map topics is in `FINANCE-COVERAGE.md`.

| Group | Pages | Script |
|---|---|---|
| Personal finance, `/personal-finance` | 15 | `money/pages.js`, `finance/personal.js` |
| Corporate finance, `/corporate-finance` | 10 | `finance/corporate.js` |
| Investing and specialized, `/tools/...` | 9 | `finance/markets.js` |
| Economy and financial system, `/public-finance`, `/financial-system` | 9 | `finance/economy.js` |

## Personal Finance, first part

| Page | What it does |
|---|---|
| `/personal-finance` | Dashboard: net worth, month, bills due, budget, goals, debts. Records, backup, delete, currency |
| `/personal-finance/budgeting` | Monthly and yearly limits by category, against real spending |
| `/personal-finance/income-and-expenses` | Entries, cash flow by month, bills and regular income, bank CSV import |
| `/personal-finance/net-worth` | Assets, debts, history |
| `/personal-finance/debt-planner` | Snowball, avalanche and current payments, debt-to-income ratio |
| `/personal-finance/savings-goals` | Emergency fund, goals, monthly amount needed |
| `/personal-finance/loan-calculator` | Payment, schedule, two offers, refinancing |
| `/personal-finance/deposit-calculator` | Fixed and recurring deposits, compare banks, maturity dates |
| `/personal-finance/insurance` | Policy list, life cover needs, income gap, health plan comparison |
| `/personal-finance/investment-allocation` | Allocation, rebalancing, cost of fees |

## What the audit found (December 24, 2026)

- **Reused, not rebuilt**: `/tools/retirement`, `/tools/debt-payoff` (one debt), `/tools/compound`, `/tools/portfolio-tracker`, the property calculators at `/news/real-estate#calculators` and the US tax calculators at `/news/taxes`. The new pages link to them.
- **Missing before this change**: budget, income and expenses, bills, net worth, several debts together, debt-to-income, refinancing, savings goals, deposits, insurance, allocation. There were also no corporate finance or public finance workspaces.
- **Search**: topic pages answer "what is"; product pages answer "calculate" or "track". Titles differ so the two do not compete. No existing address changed, so no redirects were needed.
- **Titles**: the site build puts "FYNX Finance World | " in front of every title, which uses 21 of the roughly 60 characters Google shows. Moving the brand to the end would help every page, but it is a sitewide change, so it was left alone.
- **Navigation**: topic pages had no link to a tool. 487 of them now have a button.
- **Paid tool**: `/tools/portfolio-stress-test` needs the Plus plan, and its topic button says so.

## Code

- `assets/js/money/core.js`: record rules and calculations. No storage, network or page code. Loan formulas come from `property-calc.js`.
- `assets/js/money/store.js`: saving, merging, backup, delete.
- `assets/js/money/ui.js`, `pages.js`: forms, lists, charts and the ten pages.
- `content/money-pages.cjs`: titles, text, sources. `content/topic-products.cjs`: which topic uses which product.
- `assets/js/finance/core.js`: all other formulas. `workspace.js`: inputs, results, saved scenarios, CSV and print for every calculator. A new calculator needs `fields`, `compute`, `view` and `summary`.
- `content/finance-pages.cjs`: titles, text and sources of the 33 newer pages. `content/country-data.cjs`: World Bank indicators. `content/institutions.cjs`: official sites.
- `npm run build:money` after a content change, then `npm run test:desk`.

## Records and privacy

- Without a choice, records stay in the browser under `fynx_money_v1`. Signing in uploads nothing.
- A signed-in reader can choose to keep them in the FYNX account. They then use the existing `fynxAccountSync` service, which only returns a person's own records. The copy in the browser is removed after the account confirms it.
- The sync server accepts a fixed list of domains, so records use `calculatorPresets` with ids that start with `money.`: one record for each kind and one for each month of entries. My workspace hides them from the presets list. **A dedicated `money` domain would be cleaner**, but the server must be deployed with it before the website uses it, or every sync would fail.
- **Check on the iPhone app**: the current app source was not available, so confirm that its presets screen ignores ids that start with `money.`.
- Two devices can edit at once. Each entry carries the time of its last edit, and the newer edit wins.
- Inputs are checked by the same rules in forms, imports and backups. Text is only ever set as text, and CSV cells that could run as formulas are neutralized.
- Reader controls: download a copy, restore, delete everything. Deleting a FYNX account also deletes these records.
- No bank connection, no bank password, no transactions, no prices. Every figure is typed by the reader or calculated from what they typed, and estimates are labeled.

## Data

- **Typed by the reader**: every calculator. Example numbers are marked as examples.
- **SEC EDGAR**: company valuation, only when a ticker is loaded, through the existing research service.
- **Yahoo Finance daily closes**: performance and fund comparison, only when the button is pressed, through the same service the Strategy Lab uses. US dollar prices only.
- **FRED and World Bank**: `scripts/refresh-finance-data.cjs`, twice a day, published to the `finance-data` branch. A series that fails keeps its last good copy and is marked. On a pull request the job only checks the sources and prints each FRED title next to our label.
- Yearly limits from the IRS are in `LIMITS` in `assets/js/finance/core.js`. **Update them each November.**

## Known limits

- Formulas are tested against published examples (Excel, textbook option values) and identities. No finance professional has reviewed the pages.
- Bond calculator: US 30/360 day count. Swaps: yearly payments and one curve. Options: constant volatility.
- Country figures are mostly central government, one to three years behind, and some countries report little. Germany, for example, last reported central government debt to this series in 1990.
- FYNX Legacy is not in this repository, so the estate page does not link to it.

## Needs the owner's decision

1. Bank connections (for example Plaid): paid, and needs a security and legal review.
2. Email or push reminders: need a server job. Reminders today are the 30-day list and a calendar file.
3. Fund holdings, hedge fund and ESG data: need a paid license.
4. Any Pro limits. Everything here is free, and no plan or entitlement changed.

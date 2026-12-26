# FYNX Institutional Research

Six research products, a dashboard, My Note and an assistant, all under `/research`.

| Product | Address | Time (New York) |
| --- | --- | --- |
| Morning Note | `/research/morning-note` | 6:00 AM, trading days |
| Midday Market Brief | `/research/midday-brief` | 12:00 PM, trading days |
| Closing Note | `/research/closing-note` | 4:30 PM, trading days (1:30 PM on short days) |
| Weekly Global Outlook | `/research/weekly-outlook` | 4:00 PM, Sundays |
| Monthly Global Strategy | `/research/monthly-strategy` | 8:00 AM, first trading day of the month |
| Special Research Reports | `/research/special-reports` | After an event that meets a written rule |

Each report has a permanent address: `/research/<product>/<date>`. The older Market studies page moved to `/research/studies`. Old links still open it.

## How a report is made

1. **Collect.** `publish-research.yml` reads the site's existing data branches and refreshes prices, yields and the calendar.
2. **Validate.** `facts.cjs` leaves out values that are missing, impossible or too old, and names each one in the report.
3. **Detect.** `signals.cjs` works out the regime, sector rotation, correlations, volatility, positioning, liquidity and event triggers.
4. **Analyze and write.** `compose.cjs` writes the text from rules. There is no language model in this step. Every number keeps its source, time and format.
5. **Fact-check.** `verify.cjs` traces each number in the text back to its value, compares index moves with a second series, and rejects promises, advice and repeated sessions.
6. **Publish.** A report that passes is committed to `main`, which releases the website. A report that fails is not published, and a GitHub issue opens.
7. **Monitor.** Each run compares published closes with the current record and adds a dated note when a source revised one.

The methods are explained for readers at `/research/methodology`.

## Go live

1. Merge the pull request. The pages go live with the website release.
2. GitHub, Actions, **Publish FYNX research**, Run workflow. The first run creates the `institutional-data` branch, which feeds the dashboard and My Note.
3. Deploy the clock and the alerts (below). Both are optional.

### Exact times

GitHub starts scheduled jobs late, often by hours. A late report shows its real time and says it is late. After its cut-off it is skipped. For exact times:

1. Create a fine-grained GitHub token for this repository only, with **Actions: Read and write**.
2. `firebase functions:secrets:set GITHUB_RESEARCH_TOKEN`, and paste the token there.
3. `bash ops/deploy-growth.sh clock`

The clock starts the job at about 5:40 AM, 11:45 AM and 4:20 PM.

### Alerts by email and browser

`bash ops/deploy-growth.sh research` deploys the alert functions. `webNotificationEnqueue` and `webNotificationDelivery` must be deployed again too, because they now know the research category. Until then readers can use on-site follow and the feed at `/research/feed.xml`. Each reader gets one alert per report.

### Portfolio Notebook release

The website and the three backend packages release separately. The website can still run a local scenario, check a quote on refresh and exchange review files without the new services. A successful website release alone does not enable shared reviews or delivery.

| Owner | What to release | How to check it |
| --- | --- | --- |
| Enterprise | Run the existing **Deploy FYNX Enterprise** check, then its deployment from reviewed main. The updated `enterpriseConsole` handles team reviews. | In an isolated organization, use a verified analyst to publish a preview. A viewer can read it, a billing user cannot, and a second organization cannot access it. Try editing an outdated reply. |
| Notifications | Run `node ops/prepare-notebook-notifications.cjs` with the locked backend dependencies installed. It prints a new temporary staging path. Use the existing queue release configuration and bindings for **only** `webNotificationEnqueue` and `webNotificationDelivery`. | Confirm the existing project, region, codebase, Firestore trigger, schedule and secret bindings match the deployed functions. The helper cannot select an environment or deploy. Avoid creating a second queue. Test opt-out and quiet hours with isolated accounts. |
| Research | After updating the queue, use the authenticated Firebase workflow `bash ops/deploy-growth.sh research` from reviewed main. The growth package includes `webResearchAlerts`, `researchAlertDelivery`, `researchAlertsForget` and `notebookAlertDelivery`. | Confirm the project is `fynx-c7a28`, scheduled functions are supported and private collections deny direct client access. Check scheduler health and aggregate failure counts. Use a controlled test account and a valid quote during a trading session to verify a single in-app notice and rule removal. Never enroll existing users automatically. |

The queue and scheduler use the existing account preferences. A rule requires opt-in, a USD stock or ETF, a price condition and a minimum absolute move from the previous close. Email and push are additional choices. The scheduler checks 25 accounts per batch, up to ten symbols per account, and rotates every five minutes. A specific account can wait longer. The shared exchange calendar covers dates through December 2028. Extend and test the calendar before expiry. Checks pause on holidays and outside the supported dates. Late quotes are eligible until 30 minutes beyond the close. External delivery skips observations older than one hour. No order is placed.

The team panel is at `/research/notebook#team-workspace`. A shared snapshot contains one ticker, written research, optional target and due date. The author should remove sensitive information from free text. The workspace retains up to 20 snapshots with a maximum of 50 reviewers each. A new response by the same member replaces their previous one. Local review files remain separate and names in those files are self-reported.

For rollback, pause the notebook scheduler first, keep the queue's consent checks in place for pending jobs, and restore the previous reviewed versions of the affected functions. Preserve saved rules and team records. Keep the read and removal controls available while delivery is paused.

## Owner controls

`/owner-research` shows publications, failures, data age, corrections, and subscription and visit totals.

`content/institutional/config.json`:

| Field | Meaning |
| --- | --- |
| `startDate` | No report is due before this date |
| `paused` | `true` stops all publishing |
| `blockedSources` | Source ids from `sources.json` to stop using, for example `["cboe"]` |
| `enabled` | Turns one product on or off |
| `mode` | `auto` publishes after the checks. `review` opens a pull request, and merging it publishes |
| `time`, `earlyCloseTime` | Publication time |
| `leadMinutes` | How long before that time writing may start |
| `until` | After this time the report is skipped |

- **Review mode** needs Settings, Actions, General, "Allow GitHub Actions to create and approve pull requests".
- **Correct or withdraw:** run the workflow with `correct` or `withdraw`, the report id and a note. The earlier edition is kept in `research/data/versions`.

## Free and Pro

- **Free:** the dashboard, headlines, executive summary, market snapshot, key dates, archive, methodology, and one full Closing Note as a sample.
- **Pro:** the remaining sections, My Note results and full reports as PDF. It uses the existing Professional membership and its live `unlock` action. No new price or backend deploy is needed.
- **Limit:** paid text is encrypted in the released website. This repository is public, so the text can be read in Git, as with Intelligence articles. Make the repository private to close that.

## Data rights

`content/institutional/sources.json` lists every source. US government, central bank, CFTC and SEC sources are marked `open`. These four are marked `review`, because they are public web endpoints without a redistribution license:

| Source | Used for |
| --- | --- |
| Yahoo Finance | Prices, futures, currencies, commodities |
| Nasdaq | Stock screener, earnings dates |
| Cboe | Delayed option totals |
| Forex Factory | Event dates and forecasts |

Get a license or a legal review before selling reports that use them. A source can be switched off with `blockedSources`. Without Yahoo Finance no report can be written.

## Not available

- Actual results for economic releases other than US consumer prices, jobs and job openings.
- Single-stock premarket prices, analyst ratings, and live institutional flow.
- Quarterly fund holdings (13F). Large-trader futures positions are shown with their report date.
- iPhone push. It needs a release of the iOS app.
- Unusual stock volume appears after 10 saved sessions. Earnings reactions start with the first run.

## Yearly upkeep

`scripts/institutional/calendar.cjs` holds exchange holidays through 2028. After that the publisher stops with an error until new dates are added.

## Checks

- `npm run test:institutional` runs on synthetic data and on every published page.
- `npm run research:render` rebuilds the pages from the saved reports.

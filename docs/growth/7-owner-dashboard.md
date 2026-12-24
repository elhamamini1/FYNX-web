# Owner growth dashboard

`/owner-growth`, linked from the owner workspace. The page holds no figures. A server function checks the signed-in account's own Firebase record on every request and answers only the verified owner. It returns totals, never a name or an address.

| Group | Source | Good to know |
| --- | --- | --- |
| Revenue, members, refunds, payment problems | Stripe | Web memberships only. API, Funded and App Store sales are left out |
| Accounts, activity, people who came back | Firebase Authentication | Includes the iPhone app. Activity is the last sign-in renewal, so it can lag by an hour |
| Visits, sources, countries, devices, steps, suggestions, page tests | Consented counts | A sample. Trust the rates, not the totals |
| Page views and requests | Cloudflare | Includes bots. Off until connected |

- Monthly revenue counts active members at the price they pay. A weekly plan is multiplied by 4.35. Trials and overdue members count as nothing.
- Loss and lifetime value stay empty until there are enough members to mean something.
- A source that fails says so. It never shows zero.
- Figures are saved once a day at 23:50 UTC, so history starts the day this is deployed. They can also be refreshed every ten minutes.

## Not measured

Customer acquisition cost: there is no advertising spend to divide by. Coupon performance: there are no coupons.

## Switch it on

1. `node ops/prepare-growth-functions.cjs`, then run the command it prints. It uses the existing `FYNX_CONSUMER_STRIPE_SECRET_KEY` secret and only reads. If the main backend sets `FYNX_OWNER_UIDS`, give the same value here.
2. Open `/owner-growth` with the owner account.
3. Optional, Cloudflare: create a token with **Zone > Analytics > Read** for both sites, save it with `firebase functions:secrets:set CLOUDFLARE_ANALYTICS_TOKEN`, and prepare with `FYNX_CLOUDFLARE_ZONES="zoneId1,zoneId2"`. The two IDs are on each site's overview page. Never put the token in this repository.

To stop: pause `growthReportDaily` in Cloud Scheduler, or delete both functions. Saved reports are in `fynxGrowthReports`.

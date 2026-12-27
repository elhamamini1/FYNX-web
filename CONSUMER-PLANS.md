# Consumer memberships

News, calendar, learning and standard calculators remain free without an account. Basic Journal is free and requires sign-in. The dashboard (`home.html`) and account pages require a free account (see `assets/js/auth-gate.js`). Authentication is also required for personal saves and memberships.

| Plan | Price in USD | Included tools | Saved workspace limit | Live Stripe price |
| --- | --- | --- | --- | --- |
| Essential | $2.99 each week | FYNX briefs and Intelligence, Journal intelligence, position risk planner, scenario comparison, trading process review, CSV Journal export, research watchlists | 25 | `price_1UmIRTKF1DV2t1wMy3XB06Gw` |
| Plus | $9.99 each month | Essential plus portfolio stress testing and Terminal Markets | 100 | `price_1UmIRUKF1DV2t1wMz83EX5oY` |
| Professional | $20.99 each month | Plus plus 500-path drawdown simulation and the full Terminal | 500 | `price_1UmIRVKF1DV2t1wMpmR9ay95` |

Source of truth: `backend/consumer-catalog.cjs`. Proposed monthly and yearly prices are prepared there and are not on sale: see `docs/growth/PRICING.md`. Members who joined at the earlier monthly prices ($5.99, $10.99, $30.99) keep them.

The calculators use customer-entered assumptions. Simulation is hypothetical, not a prediction. Analytics and export use up to 1,000 dated cloud Journal records. Watchlists contain research links and notes, not a proprietary price feed. Paid Journal CSV exports append a Currency column after Notes: recorded three-letter currency labels are normalized to uppercase, and missing or malformed labels remain blank. Realized P/L amounts are not converted; do not sum different currencies without conversion. Existing column order is preserved.

## Terminal and recurring costs

Free and Essential include the historical demo only at /terminal?demo=1. Guests enter an email which stays in the tab unless they choose to sign up. Plus includes four Markets panels for watchlist, charts, movers and headlines. Professional includes all desks. Older contracts with full access retain it. The verified server access reply determines which Terminal opens.

The comparison covers 52 weekly or 12 monthly payments, before tax. At current prices this comes to $155.48 for Essential, $119.88 for Plus and $251.88 for Professional. Weekly Essential limits the initial commitment to one week. For sustained use Plus costs $35.60 less across those payment counts. There is no annual prepayment. /pro#billing-help covers receipts, cancellation and separate Apple billing.

The active catalog feeds both the homepage and the generated /pro comparison. Verify changes with `node scripts/test-commerce.cjs`, `node scripts/build-landing-plans.cjs --check` and `node tests/journey/membership-lifecycle.test.cjs`. The lifecycle test runs local stand-ins for identity and Stripe and the real application handlers.

## Live checkout and delivery

`consumerLiveWorkspace` uses the dedicated Secret Manager secret `FYNX_CONSUMER_STRIPE_SECRET_KEY` in Firebase project `fynx-c7a28`, region `us-central1`. It accepts live server keys only. Checkout uses the fixed, verified live prices above, one item, quantity one, and card payments. Customer and subscription metadata bind purchases to the authenticated Firebase UID. Secrets are never sent to browsers.

Every premium request retrieves current Stripe subscription and expanded latest invoice state. Access requires the correct owner/customer, live mode, active subscription, exact tier/price/amount/currency/contract interval/quantity, and a paid live invoice. Browser flags, success URLs and stored status summaries cannot grant access. Stripe failure denies the request. Saved work is isolated under server-only `fynxConsumerLive/{uid}/saved`; limits are enforced transactionally.

Checkout uses a per-user lock, reuses same-tier open sessions, expires other consumer sessions and persists idempotency keys across ambiguous creation failures. Existing unsettled subscriptions block duplicate purchases. The billing portal supports invoice access, payment method updates and period-end cancellation. It remains available to customers without active tool access. Automatic upgrades/downgrades are not offered; contact support for plan changes.

`consumerLiveWebhook` receives checkout completion, invoice paid/payment failed, and subscription create/update/delete events at `https://us-central1-fynx-c7a28.cloudfunctions.net/consumerLiveWebhook`. It validates signatures with the separate `FYNX_CONSUMER_STRIPE_WEBHOOK_SECRET`, checks the customer-to-user binding, and retrieves current Stripe state. Event records deduplicate retries; dependency failures return 500 for Stripe to retry. Observed billing state is advisory: current server checks remain authoritative even if notification delivery is delayed.

The existing `consumerWorkspace`, its `STRIPE_SECRET_KEY`, and `fynxConsumerTest` data remain separate. No test subscription grants live access. API and Funded products are unchanged.

## Deployment

Create a deployment directory with the four `consumer-*.cjs` runtime modules (consumer-core and the three consumer-live modules), backend package files, and an index initializing firebase-admin and exporting only `consumerLiveWorkspace` and `consumerLiveWebhook`. Target these names explicitly:

```
firebase deploy --only functions:consumerLiveWorkspace,functions:consumerLiveWebhook --project fynx-c7a28 --non-interactive
```

`ops/configure-consumer-live.cjs` provisions the product-specific live webhook and stores its signing secret without printing it. It preserves other products' credentials. Requires an authenticated Firebase CLI and backend dependencies. `ops/live-smoke.cjs` uses a disposable account to check actual live checkout creation, repeat-click reuse, all three prices, billing portal, Firestore write denial, and signed webhook processing/replay; it expires open sessions and removes its own test customer/account/records. It never enters card details or completes a charge.

## Verification on 2026-09-27

- Stripe account reports charges and payouts enabled; all three live recurring USD prices match.
- 94 backend tests pass, including calculation, entitlement, checkout and real SDK signature tests.
- Four membership UI tests pass; website build and existing Journal checks pass.
- Deployed smoke checks pass for all three live checkout prices, customer binding, session reuse, unpaid-access denial, portal, Firestore forgery denial and signed webhook probe/replay. All disposable records were removed.
- A full live card purchase, actual Stripe-originated subscription lifecycle delivery and bank payout have not been exercised. Do not describe these as verified. Monitor the first real purchase and its invoice, webhook delivery, membership access and payout separately.

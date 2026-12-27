# Prices and the free trial: ready for approval

**Not on sale.** The website still sells Essential at $2.99 a week, Plus at $9.99 a month and Professional at $20.99 a month.

| Plan | Monthly | Yearly | Yearly saves | What it adds |
| --- | --- | --- | --- | --- |
| Free | $0 | $0 | | Headlines, calendar, lessons, calculators, Journal |
| Essential | $5.99 | $59.99 | $11.89 | FYNX briefs and Intelligence, six Pro tools, 25 saved workspaces |
| Plus | $9.99 | $99.99 | $19.89 | Terminal Markets desk, portfolio stress test, 100 saved workspaces |

**Existing members do not change.** Weekly Essential, monthly Plus and Professional, and the older $5.99, $10.99 and $30.99 plans keep renewing at their own price with the same access. Nothing in Stripe is edited; new prices are added beside the old ones.

## Monthly Essential option for owner review

The existing $5.99 monthly proposal totals $71.88 over 12 payments before taxes, $48 less than 12 monthly Plus renewals and $83.60 less than 52 weekly Essential renewals. These are comparison periods, not annual commitments. A full-period switch by 100 weekly members would reduce gross receipts by $8,360 before fees, taxes and changes in retention. There is no estimate of how many members would switch.

Keep current customer rights, price IDs, access and renewal terms unchanged. Offer a voluntary switch only after any existing paid period ends, with the new terms shown for explicit confirmation. Confirm support can explain any difference in pricing and access before activation. The prepared alternate catalog also contains yearly options. Approval for monthly Essential alone must not activate yearly offers or a trial. A monthly-only release would require its own reviewed catalog change and payment-provider test.

## Decide before approving

1. **Professional ($20.99 a month).** You did not list it. It stays on sale as a line under the three plans, because it is the only way to get the full Terminal. The alternative is to close it to new members.
2. **Is Plus different enough?** The real extras are the Terminal Markets desk, the stress test and four times the saved workspaces. If Professional closes, giving Plus the research labs with daily limits would make the clearest difference. That changes who can open what, so it is not done.
3. **Essential goes from about $13 a month to $5.99.** New members pay less than weekly members do today. Weekly members may ask to switch; they can cancel and rejoin.
4. **Trial dates.** 15 January to 15 April 2027 are placeholders.

## Put the prices on sale

1. Rehearse in Stripe test mode: `STRIPE_KEY=sk_test_… node ops/create-consumer-prices.cjs`
2. Create the live prices. This charges nobody: `STRIPE_KEY=sk_live_… node ops/create-consumer-prices.cjs --live`
3. `node ops/activate-consumer-catalog.cjs --approved-by-owner` followed by the three IDs from step 2. It updates the server, the plans page and every price on the site together.
4. Open a pull request. The customer journey test must pass.
5. Merge, then run **Deploy FYNX growth backend** with mode `membership` and price list `web-202701`. It refuses any other price list than the one you type. Between the two, buttons say "Refresh the plans page". Nobody can be charged a price they did not see.
6. Buy one plan yourself, check the receipt, access and Stripe, then cancel and refund it.

**Undo:** revert the pull request and deploy `membership` again. People who bought in between keep their plan only if the new price IDs stay in the list, so keep those lines in `backend/consumer-catalog.cjs`.

## Switch on the 7-day trial

1. In Stripe, Settings, Subscriptions and emails: turn on the reminder before a trial ends. Card networks require it.
2. In `backend/consumer-offers.cjs` set the dates and `approved: true`.
3. `node ops/activate-consumer-catalog.cjs --page-only`, then a pull request and the `membership` deploy with **Allow an approved trial or discount** ticked.
4. Add one line to the privacy page: a one-way code of the card and mailbox is kept to limit trials to one per person.

One trial per account, mailbox and card. A card is needed. A second trial on the same card is cancelled before any charge.

## Tested

The customer journey test buys, declines, renews, fails, repairs, cancels and rejoins on phone and desktop, with today's prices and with these. **Stripe is a stand-in there.** Real Stripe test mode has not been used, because no test key is available here.

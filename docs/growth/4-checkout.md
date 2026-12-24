# Checkout and payments

Audited in code and tests. No card was charged, and no price, plan or charge was changed.

| Requirement | Result |
| --- | --- |
| Correct price and plan | Fixed price IDs are checked against amount, currency and interval before Stripe opens |
| No duplicate charges | One checkout at a time, open sessions reused, existing subscriptions block a second one |
| Access checked on the server | Every paid request reads the live subscription and its paid invoice |
| Payment failure | **Fixed.** A member with a failed card saw "Free account" and plan buttons that could only fail. They now see what happened and a way to update the card |
| New visitors choosing a plan | **Fixed.** They were sent to the sign-in form. They now get sign-up, with a sign-in link |
| Return from Stripe | Uses fynxnews.com (phase 1) |
| Cancel, card changes, invoices | Stripe billing portal, cancels at the end of the paid period |
| Trials and discounts | Prepared in `backend/consumer-offers.cjs`. The list is empty, and a test fails if one is added without review |

`CONSUMER-PLANS.md` listed old prices. It now matches the live code: Essential $2.99 a week, Plus $9.99 a month, Professional $20.99 a month.

## Decisions for the owner

1. **Essential costs more than Plus.** $2.99 a week is about $12.96 a month, while Plus is $9.99 and includes everything in Essential. This may cost sales of both. Nothing was changed.
2. **Annual plans** need approved prices created in Stripe first, so they are not built.
3. **Refunds.** A refund alone does not end access. Cancel the subscription as well.

## Check in Stripe

- Settings, Customer emails: successful payments and refunds are on. Stripe sends the receipts.
- Settings, Subscriptions and emails: failed-payment emails and retries are on.
- Developers, Webhooks: `consumerLiveWebhook` shows recent successful deliveries.

Not verified: a real purchase from start to finish.

## Deployment and rollback

Website: merge. Backend: deploy `consumerLiveWorkspace` and `consumerLiveWebhook`. Either order is safe, since the message appears only when the backend reports a problem. Revert the commit to roll back.

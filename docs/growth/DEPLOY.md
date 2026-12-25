# Deploying the growth backend

Everything runs in Firebase project `fynx-c7a28`, region `us-central1`. The website deploys by itself after a merge.

## Step 1. Membership update (from GitHub, about 5 minutes)

Done on 25 December 2026, 02:48 UTC. Run it again after any change to the membership code.

GitHub, Actions, **Deploy FYNX growth backend**, Run workflow, mode **membership**. Or:

```
gh workflow run deploy-growth-backend.yml -R elhamamini1/FYNX-web --ref main -f mode=membership
```

- **What it does:** updates the code of `consumerLiveWorkspace` and `consumerLiveWebhook`. Settings, secrets and prices stay.
- **Safety:** stops if the live code is not in Git, a secret is missing, or prices or offers were not approved. Afterwards it compares every live file, calls both functions from outside, and rolls back by itself on failure or cancellation.
- **Check:** sign in at `/pro`, press Manage subscription, and return. The address should be `fynxnews.com/pro`.
- **Undo:** revert the change in Git and run `membership` again.

## Step 2. Stripe totals and nightly history in the dashboard

From GitHub, after the owner's grant: [OWNER-STEPS.md](OWNER-STEPS.md) step 2. Or from a computer, about 10 minutes:

```
git pull && firebase login && bash ops/deploy-growth.sh dashboard
```

- **Check:** open `/owner-growth` with the owner account and press Refresh. Compare members and revenue with Stripe.
- **Undo:** the script prints the exact command.

## Step 3. Later, when approved

| Part | Command | Then switch on in `FYNX_GROWTH` |
| --- | --- | --- |
| Invitations | `bash ops/deploy-growth.sh invites` | `invites: true` |
| Email | `FYNX_MAIL_POSTAL_ADDRESS="…" bash ops/deploy-growth.sh mail` | `mail: true` |
| Research alerts | `bash ops/deploy-growth.sh research` | See [INSTITUTIONAL-RESEARCH.md](../INSTITUTIONAL-RESEARCH.md) |
| Research clock | `bash ops/deploy-growth.sh clock` (needs `GITHUB_RESEARCH_TOKEN`) | Nothing |
| Prices and trial | See [PRICING.md](PRICING.md) | |
| Cloudflare totals | Create a token with Zone, Analytics, Read. `firebase functions:secrets:set CLOUDFLARE_ANALYTICS_TOKEN`, then step 2 with `FYNX_CLOUDFLARE_ZONES="id1,id2"` in front | |

## What each part uses

| Function | Runs | Secrets | Stores |
| --- | --- | --- | --- |
| `webGrowthEvent` | On each counted page | None | `fynxGrowthDaily` |
| `webOwnerGrowth` | When the owner opens the page | Stripe key after step 2 | `fynxGrowthReports` |
| `growthReportDaily` | 23:50 UTC | Stripe key | `fynxGrowthReports` |
| `webInvite`, `growthInviteReview`, `growthInviteForget` | On request, 06:20 UTC, on account deletion | None | `fynxInviters`, `fynxInviteCodes`, `fynxInvites` |
| `webMailConsent`, `webMailStop`, `growthMailDelivery`, `growthMailForget` | On request, 14:30 UTC, on account deletion | `MAILGUN_API_KEY` | `fynxGrowthContacts`, `fynxGrowthMailDays` |
| `consumerLiveWorkspace`, `consumerLiveWebhook` | On request, on Stripe events | `FYNX_CONSUMER_STRIPE_SECRET_KEY`, `FYNX_CONSUMER_STRIPE_WEBHOOK_SECRET`, and the existing content secrets | `fynxConsumerLive`, `fynxTrialUses` |

- **Settings:** `FYNX_OWNER_UIDS` (optional lock to one account), `FYNX_LIFECYCLE_MAIL`, `FYNX_MAIL_POSTAL_ADDRESS`, `FYNX_MAIL_DAILY_LIMIT`, `FYNX_MAIL_DOMAIN`, `FYNX_CLOUDFLARE_ZONES`. The scripts write them.
- **Database rules:** no change needed. These collections are for the server only, and the production check confirms the public cannot read them.
- **Stripe webhook:** no change needed. It must send `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, and `customer.subscription` created, updated and deleted.

## Check production at any time

Mode **probe** calls every public function from outside. It changes nothing.

## Domain Worker

The Cloudflare Worker is deployed by hand. It turns `/businessweek` into a permanent redirect. Until then the old page forwards at once by itself. Steps: `cloudflare/domains/README.md`.

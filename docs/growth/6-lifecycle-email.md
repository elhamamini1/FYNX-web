# Lifecycle email

Off until you switch it on. Nothing is sent without the reader's own yes, a confirmed address, and your postal address in the footer.

| Message | When |
| --- | --- |
| Welcome | Day 0 |
| Build a watchlist | Day 1 |
| Three free tools | Day 3 |
| What the paid plans add | Day 5, not to members |
| This week on FYNX | Mondays after the first week, if at least three recent stories exist |
| Checkout not finished | About a day after opening Stripe, once in 60 days, not to members |
| Workspace still here | After 21 quiet days, once in 120 days. After 90 quiet days, no more email |

At most one a day and four in seven days. A daily total limit protects your Mailgun quota (100 by default).

- The yes is an unticked box during set-up and a switch in Preferences.
- Every email has a link and a one-click header to stop. Neither needs signing in. Mail scanners that open the link cannot unsubscribe anyone.
- Addresses are read from the account at sending time and not stored again. Open and click tracking is off.
- If Mailgun's answer is lost, the reader misses one email rather than getting it twice.

## Sent by others, so not repeated here

Receipts, renewals, failed payments and trial endings: Stripe customer emails. Address checks: Firebase. An unfinished registration cannot be emailed, because there is no consent yet.

## Not built

- A **personal** weekly briefing with each reader's own watchlist. The weekly email has general FYNX stories.
- Announcements for new products. Send these by hand to people who said yes, when there is one.

## Switch it on

1. Decide the postal address to print (US law requires one in marketing email) and read the messages in `backend/growth-mail-core.cjs`.
2. Ideally verify `mail.fynxnews.com` in Mailgun and set `FYNX_MAIL_DOMAIN`. Until then the sender is the existing `mail.fynxfunded.com`.
3. `FYNX_LIFECYCLE_MAIL=on FYNX_MAIL_POSTAL_ADDRESS="…" node ops/prepare-growth-functions.cjs`, then run the command it prints. It uses the existing `MAILGUN_API_KEY` secret.
4. Set `mail` to `true` in `FYNX_GROWTH` in `assets/js/site-theme-init.js`, raise its version, and publish.

To stop: prepare without `FYNX_LIFECYCLE_MAIL=on` and deploy, or pause `growthMailDelivery` in Cloud Scheduler. Mailgun may charge above your plan's quota, so check it before raising the limit.

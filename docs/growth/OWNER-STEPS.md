# Steps only the owner can do

In order of value. What is live and what is still switched off: [README.md](README.md). Menu names were checked against each company's own help pages on 24 December 2026.

## 1. Check the owner page (phone, 2 minutes)

1. Open `https://fynxnews.com/owner-growth` and sign in with the owner account.
2. Accounts and visits should show. Any other account is refused.

## 2. Stripe totals in the owner page (phone or computer, 5 minutes)

The deploy account cannot use the Stripe secret today. That is deliberate, so only you can allow it.

1. In GitHub, open the repository's Settings, Secrets and variables, Actions, Variables. Copy the value of `GCP_DEPLOY_SERVICE_ACCOUNT`.
2. Open [Secret Manager](https://console.cloud.google.com/security/secret-manager?project=fynx-c7a28) for project `fynx-c7a28`.
3. Tick the box next to `FYNX_CONSUMER_STRIPE_SECRET_KEY`. Press **Show info panel** if the panel is closed.
4. Press **Add principal**. Paste the account. Choose the role **Secret Manager Viewer**. Save. This role shows that the secret exists, not its value.
5. In GitHub open Actions, **Deploy FYNX growth backend**, **Run workflow**. Mode `growth`, tick **Dashboard reads Stripe totals**, run.
6. Open `/owner-growth`, press **Refresh**, and compare members and monthly revenue with Stripe.

What this allows: the deploy account can connect that secret to functions it deploys. To take it back, remove the principal in the same panel.

From a computer instead, without the grant: `git pull && firebase login && bash ops/deploy-growth.sh dashboard`. This also adds the nightly snapshot.

## 3. Stripe

1. **Messages to FYNX.** Open [Webhooks](https://dashboard.stripe.com/webhooks). Open the destination whose address ends in `consumerLiveWebhook`. It must be enabled and send these six events: `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. In **Event deliveries**, recent ones should show 200.
2. **Failed payments.** Open [Retries](https://dashboard.stripe.com/revenue_recovery/retries) under Billing, Revenue recovery, and keep Smart Retries on. Open [Emails](https://dashboard.stripe.com/revenue_recovery/emails) and turn on **Send emails when card payments fail**.
3. **Renewal notices.** In [Subscriptions and emails](https://dashboard.stripe.com/settings/billing/automatic), under Email notifications and customer management, decide on **Send emails about upcoming renewals**.
4. **One real purchase.** This charges your own card, so only you can do it.
   1. Sign in at `/pro` with an account that has no membership. Choose Essential, $2.99 for one week.
   2. After payment you should return to `fynxnews.com/pro` with the membership active.
   3. Press **Manage subscription**. The Stripe page should bring you back to `fynxnews.com/pro`.
   4. Cancel there. The page should show access until the end of the paid week.
   5. In Stripe, Payments, open the payment and refund it.
5. **Failed payment without a real card.** Create a sandbox in Stripe and give the developer a sandbox key as a GitHub secret. The journey test can then run against Stripe itself. Do not send any key in chat.

## 4. Google Search Console

Use the same Google account for both domains and be an owner of both.

1. Open [Search Console](https://search.google.com/search-console). Add a **Domain** property for `fynxnews.com`. Copy the TXT record into Cloudflare, DNS, for that domain, then press Verify.
2. Do the same for `fynxfinanceworld.com` if it is not there.
3. In `fynxnews.com`, open **Sitemaps**. Add `https://fynxnews.com/sitemap.xml` and `https://fynxnews.com/intelligence/sitemap.xml`.
4. Switch to the old domain. Open **Settings**, **Change of address**, choose `fynxnews.com`, run the checks and confirm.
   - The API and Enterprise pages still live on the old domain. If a check warns about them, leave them. If a critical check fails, stop and send a screenshot.
   - The tool does not move other subdomains. `www` needs its own property and move if Google lists it as separate.
5. In `fynxnews.com`, paste `https://fynxnews.com/` and `https://fynxnews.com/pro` into the top search box and press **Request indexing**.
6. Keep the redirects for at least 180 days and the old domain registered for at least a year.

## 5. Cloudflare

1. **People or bots.** Open the domain, **Security**, **Analytics**, **Bot analysis**. Set the last 7 days. Write down Likely human, Likely automated and Automated. Do it for both domains. Not every plan shows this split. If yours does not, the counted visits on `/owner-growth` are the better measure of people.
2. **Domain Worker.** From a computer in the repository: `git pull && npx wrangler login && npx wrangler deploy --config cloudflare/wrangler.jsonc`. It makes `/businessweek` a permanent redirect. The website already forwards visitors.
   - To undo: `npx wrangler rollback --config cloudflare/wrangler.jsonc`.
3. **Cloudflare totals in the owner page (optional).** My Profile, API Tokens, Create Token, custom token: Zone, Analytics, Read, for the two domains only. Each zone ID is on the domain's Overview page, near the bottom, under API. Then from a computer:
   ```
   firebase functions:secrets:set CLOUDFLARE_ANALYTICS_TOKEN --project fynx-c7a28
   FYNX_CLOUDFLARE_ZONES="id1,id2" bash ops/deploy-growth.sh dashboard
   ```

## 6. One real registration (phone, 5 minutes)

1. Open `https://fynxnews.com/auth/signup` in a private window. Accept visit counting.
2. Register with a second email address of yours, confirm it from the email, and finish the welcome steps.
3. Sign out. Sign in once with Google and once with Apple.
4. The next day, `/owner-growth` should show the visit and the new accounts.

## 7. Decisions

- **Prices and trial:** [PRICING.md](PRICING.md).
- **Email:** a business mailing address you approve for the footer.
- **Invitations:** whether to switch them on, without any reward.

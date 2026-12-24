# Domain move to fynxnews.com

`https://fynxnews.com` is the primary public domain. The API, Enterprise, linked accounts and account security stay on `https://www.fynxfinanceworld.com` (see `cloudflare/domains/README.md`). Both registrations stay active.

## What this change does

- `scripts/check-live-domains.mjs` requests 16 old and alternate addresses, seven pages, three sitemaps, `robots.txt` and the list of sign-in domains. It fails on a temporary redirect, an extra hop, a wrong canonical, `noindex`, or a missing sign-in domain.
- `live-domain-check.yml` runs it every day and on request (Actions, Live domain and redirect check, Run workflow).
- A test sends the same addresses through the Worker source in this repository. All get one permanent redirect.
- Checkout returns and reminder emails use the new domain. A checkout begun before this change keeps its first addresses, because Stripe rejects a changed retry.

## If the live check reports 302

The Worker source never sends a 302 for these addresses. A live 302 comes from something in front of it, or from an older deployment. In Cloudflare, zone `fynxfinanceworld.com`:

1. **Rules, Redirect Rules** and **Bulk Redirects**: delete any rule that sends the site to fynxnews.com, or set it to 301. The Worker keeps query strings, private paths and business pages right; a zone-wide rule does not.
2. **Rules, Page Rules**: the same for any "Forwarding URL".
3. **Workers Routes**: `www.fynxfinanceworld.com/*` and `fynxfinanceworld.com/*` must point to `fynx-legacy-address`.
4. Redeploy with the commands in `cloudflare/domains/README.md`, then run the workflow again.

## Deployment

The website part needs nothing. The backend links change when `consumerLiveWorkspace` and `webReminderDelivery` are next deployed. Until then the old address keeps forwarding.

## Rollback

Revert the commit. No stored data changes.

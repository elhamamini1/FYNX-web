# FYNX public domains

The primary publication is https://fynxnews.com. The iPhone tour is served at https://fynxnews.com/iphone/ from its static origin. Both site subdomains redirect public documents into that path, including existing .html deep links. The business site, API, Enterprise, Wallet, linked accounts, security and existing sign-in sessions continue to use https://www.fynxfinanceworld.com. Data stays at https://data.fynxfinanceworld.com. Both registrations, the existing mail records and the GitHub Pages CNAME must remain active.

## How requests are routed

* The public Worker serves the main site, app site, Journal and Roadmap from their existing publishing systems. Origin reads are GET or HEAD only. They carry no visitor cookies, bearer tokens or private query data. The public file header allows a read through the legacy Worker. It confers no privileges.
* The Finance World Worker issues permanent redirects for public documents that moved. It keeps the business routes and associated assets on the original origin. Authentication callbacks, association files, requests that write data and service endpoints remain independent.
* Public links to the Data, API and Enterprise sites retain their Finance World origins. Keep the domain split when generating future links. Finance World is also the origin for Enterprise inquiries and connected-account cookies.
* Keep `/wallet/` and its assets on `www.fynxfinanceworld.com`. The Wallet waitlist has its own Firebase origin restrictions. When returning a product to its original domain, enable the destination first and verify it serves the pinned files before forwarding visitors from the other site. This order prevents a redirect loop.
* The public sitemap and retained business sitemap are complementary subsets of the Pages publication. The Finance World property also serves /sitemap-data.xml for its verified Data subdomain. Both domains remain in Search Console. A whole-site address change would affect retained product paths.
* The four Firebase functions for the public waitlist, shared profiles, operational events and trading research allow the new site. Preserve the original allowed origins. Deploy each changed function from its own codebase.

## Deployment and checks

Use the repository's production Pages build to prepare dist with the full route inventory. From the repository root, with dependencies installed, run the following commands.

```sh
node cloudflare/domains/prepare.mjs
node --test cloudflare/domains/test.mjs
npx wrangler deploy --dry-run --config cloudflare/domains/wrangler.jsonc
npx wrangler deploy --dry-run --config cloudflare/domains/legacy.jsonc
```

When publishing an approved change, deploy the new domain configuration first. Confirm the homepage, /news and /terminal respond over HTTPS. Deploy legacy.jsonc second and check the final URLs, redirects, metadata, sitemap counts and unauthenticated account screens. The older cloudflare/wrangler.jsonc configuration predates the split and competes for the same routes. Keep it out of subsequent deployments.

Use Cloudflare Worker version history to restore a previously tested version if a release fails. When disabling all forwarding, restore the earlier routes on the old host before taking the new Worker offline. Preserve the underlying Pages origins, mail, DNS verification and Firebase authorized domains. A Worker rollback by itself does not restore the prior route assignments.

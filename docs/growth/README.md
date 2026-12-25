# Customer conversion: where each part stands

24 December 2026, evening. Five words, each with one meaning:

- **Implemented:** the code exists.
- **Tested:** automated tests or the customer journey test pass. Stripe is a stand-in and sign-in is an emulator there.
- **Deployed:** it runs in production.
- **Verified:** it was checked on the live site after deployment.
- **Blocked:** it waits for the named person or access.

| Part | Implemented | Tested | Deployed | Verified in production |
| --- | --- | --- | --- | --- |
| Permanent redirects, canonical addresses, sitemaps | Yes | Yes | Yes | Yes, by the daily live check |
| Clear titles, calculator examples | Yes | Yes | Yes | Yes |
| Registration, email check, onboarding, kept work | Yes | Yes | Yes | No. Needs one real sign-up |
| Google and Apple sign-in | Yes | No | Yes | Only that both can start. Needs one real sign-in each |
| Plans page with comparison table | Yes | Yes | Yes | Yes |
| Upgrade suggestions | Yes | Yes | Yes | No |
| Failed-payment messages, return to fynxnews.com | Yes | Yes | Yes, 25 December 02:48 UTC | Only that it answers and refuses false requests. Needs a real purchase |
| Purchase, renewal, cancellation | Yes | Yes | Yes | No. Needs one real purchase by the owner |
| Visit counting, after a visitor says yes | Yes | Yes | Yes | Refuses bad calls. First counted visits still to be seen |
| Owner page: accounts and visits | Yes | Yes | Yes | Refuses everyone else. The owner has not opened it yet |
| Owner page: Stripe totals and 90 days of past revenue | Yes | Yes | No | **Blocked: owner.** [OWNER-STEPS.md](OWNER-STEPS.md) step 2 |
| Private collections closed to the public | Yes | Yes | Yes | Yes |
| New monthly and yearly prices, 7-day trial | Yes | Yes | No | **Blocked: approval.** [PRICING.md](PRICING.md) |
| Invitations | Yes | Yes | No | **Blocked: approval** |
| Lifecycle email | Yes | Yes | No | **Blocked: business mailing address** |
| Dashboard briefing, product film | Yes | Yes | Yes | Film and comparison table: yes. Briefing: no |
| Six still ads | Yes | | Not published | |
| FYNX Business Review | Yes | Yes | Yes | Yes. The permanent redirect needs the Cloudflare Worker deployed |

## Traffic

- **Redirects, canonical addresses and sitemaps** are correct on the live site.
- **Search indexing is not verified.** It needs Google Search Console for both domains. Add `fynxnews.com`, submit its sitemap, and use Change of address from the old domain.
- **Human traffic is not verified.** Cloudflare's 256,850 page views and 228,240 visits include automated requests. Its Security and Analytics pages split bots from people; compare both domains together, since the move on 21 December split the count.
- **Registration conversion is not known yet.** Divide new accounts by counted visits on `/owner-growth` after about two weeks. Before that the numbers are too small.

## Not done

- Testimonials: none that can be verified.
- A briefing by email from each reader's own watchlist. The dashboard has one.
- A switch between paid plans without cancelling first.
- Payment tests in Stripe's own test mode: no test key is available to the tests.

## Details

What only the owner can do: [OWNER-STEPS.md](OWNER-STEPS.md).

[1 Domains](1-domain-migration.md), [2 Visit counts](2-conversion-analytics.md), [3 Registration](3-registration-onboarding.md), [4 Checkout](4-checkout.md), [5 Upgrades](5-upgrades.md), [6 Email](6-lifecycle-email.md), [7 Owner page](7-owner-dashboard.md), [8 Invitations](8-invites.md), [9 Search](9-search.md), [Deploying](DEPLOY.md)

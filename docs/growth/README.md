# Growth plan: where each part stands

24 December 2026. **Done** means built and tested. **Off** means it needs a deploy, a switch or a decision from the owner. Nothing here changed a price or added a charge.

| Part of the brief | State | Notes |
| --- | --- | --- |
| Domain move and redirects | Done | [1](1-domain-migration.md). A daily check runs in GitHub Actions |
| Visit counts and conversion steps | Off | [2](2-conversion-analytics.md). Only visitors who agree |
| Registration and sign-in | Done | [3](3-registration-onboarding.md). Google and Apple sign-in and real email delivery not tested |
| Onboarding | Done | Topics, first watchlist, next steps |
| Work kept through sign-up | Done | Typed entries return after registration |
| Plans page and comparison | Done | [5](5-upgrades.md). Compared with the server's own access rules |
| Contextual upgrades and internal promotions | Done | Once a day at most, never for members |
| Product videos | Not done | No approved footage. Page previews are used instead |
| Testimonials | Not done | None that can be verified |
| Checkout and payment problems | Done | [4](4-checkout.md). No real purchase was made |
| Trials, introductory offers | Off | Prepared, empty list. Needs approval |
| Annual plans | Blocked | Needs approved Stripe prices |
| Lifecycle email | Off | [6](6-lifecycle-email.md). Needs a postal address |
| Personal briefing by email | Not done | The weekly email has general stories |
| Owner dashboard | Off | [7](7-owner-dashboard.md). Not yet run against real Stripe data |
| Cost to win a customer | Blocked | No advertising spend data |
| Invitations | Off | [8](8-invites.md) |
| Invitation and loyalty rewards | Blocked | They cost money, so they need approval |
| Page tests (A/B) | Off | Built into the visit counts. No test is running |
| Search | Done | [9](9-search.md) |
| Cloudflare traffic drop | Blocked | Needs Cloudflare access. Likely cause: the move to a new domain on 21 December, because each domain is counted separately. Add both together |

## Order

1. Merge the pull requests from first to last. Each contains the ones before it. The website deploys by itself.
2. Deploy the server parts once: `node ops/prepare-growth-functions.cjs`, then the command it prints. The checkout changes are in the main backend and need its usual deploy.
3. Open `/owner-growth`. Then switch on visit counts, email and invitations one at a time in `FYNX_GROWTH` (`assets/js/site-theme-init.js`).

## Decisions for the owner

- **Essential costs more than Plus.** $2.99 a week is about $13 a month. Plus is $9.99 a month and includes everything in Essential.
- Annual prices, trials, and rewards for invitations.
- The postal address for marketing email.
- Which wording to use for the "Businessweek" section. Bloomberg uses that name for its magazine, so ask a lawyer about it.

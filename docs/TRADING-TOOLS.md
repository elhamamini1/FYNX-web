# FYNX Trading Tools release notes

## Public links and access

The publication uses `https://fynxnews.com`. The public Worker rewrites the shared Pages origin in HTML, social metadata, structured data and sitemaps. The origin build still uses Finance World URLs because it also serves the business site. Inspect the Worker response when checking canonical links.

Publish the public Worker first. Confirm that `/iphone/`, `/iphone/support.html` and `/iphone/assets/styles.css` work at the new address before publishing the legacy redirects. Check that both site subdomains preserve the path and query on public documents. Keep the service routes in `cloudflare/domains/sections.mjs` on their configured origins. See [public domains](../cloudflare/domains/README.md) for the complete routing and rollback checks.

The historical Terminal demo is free. Guest access asks for an email. Plus opens four Markets panels. Professional opens every desk and the course. Weekly Essential includes Journal analytics and the process review but only the demo for Terminal. The public reports at `/tools/journal-analytics#sample-report` and `/tools/trading-process-review#sample-report` are calculated from fictional inputs in `content/journal-preview.cjs`. No customer records or payment credentials are required.

## Daily Brief

The signup uses the existing verified account. Daily consent is stored separately from the optional lifecycle and weekly list. There is no migration of prior opt-ins. A signed-out visitor can follow the login link back to the Daily Brief section of Briefings. A signed-in visitor can join or leave and see whether delivery has started.

1. Publish the updated Firebase functions `webMailConsent`, `webMailStop` and `growthMailDelivery` before the signup UI. Keep the existing account deletion cleanup enabled.
2. With delivery off, check a verified test account, an unverified account, a switch between accounts and a withdrawal. Confirm that the other subscription does not change.
3. Verify the Mailgun sender and secret, the configured send limit and an approved `FYNX_MAIL_POSTAL_ADDRESS`. Only enable `FYNX_DAILY_BRIEF=on` for a separately approved mailing launch. Ensure the consent and delivery functions read the same configuration. The existing lifecycle flag is independent.
4. The scheduled job runs at 14:30 UTC. It skips delivery without recent published Intelligence stories. For a controlled delivery check, use an isolated environment with approved test recipients. Check the destination links, reply address and one-click unsubscribe before enabling production delivery.

## Review and test

Use a disposable build directory for `npm run build:site`. The generators update page metadata and versioned assets throughout the site. From the generated tree, run the focused tests below. The domain tests require the generated URL map as described in the public domains guide.

```sh
node scripts/build-landing-plans.cjs --check
node --test scripts/test-trading-tools.cjs scripts/test-landing-trust.cjs scripts/test-landing-quote-recovery.cjs scripts/test-cloud-learning.cjs scripts/test-quiz-missed-practice.cjs scripts/test-quiz-accessibility.cjs scripts/test-fynx-plan-upgrade-ui.cjs cloudflare/domains/test.mjs backend/growth-mail.test.cjs
```

Use the clean URL preview server for the browser suites. Check the homepage with an open market, a closed market and a missing feed. Try a beginner path, open the lesson and calculator, submit a quiz and follow one missed answer back to its lesson. Verify that retrying only missed answers leaves the full assessment history intact.

The quiz illustrations use hypothetical amounts. Background references include [CME Group on tick movements](https://www.cmegroup.com/education/courses/introduction-to-futures/tick-movements-understanding-how-they-work), [TreasuryDirect on inflation protection](https://treasurydirect.gov/marketable-securities/tips/), [the Options Industry Council on option sensitivities](https://www.optionseducation.org/advancedconcepts/understanding-options-greeks) and [the SEC investor bulletin on ETFs](https://www.investor.gov/sites/default/files/etfs.pdf).

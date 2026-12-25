# Conversion analytics

First-party daily totals, collected only after a visitor turns on analytics ([cookie banner and settings](../privacy-choices.md)). No outside provider and no new cost beyond normal Firebase usage.

| Step | Counter |
| --- | --- |
| Visit, with source, device and country | `visit` |
| Browser seen that day | `day` |
| Stayed 10 seconds and did something | `engaged` |
| Page or tool opened | `page` |
| Sign-up opened, account created | `signup_open`, `signup_done` |
| Onboarding finished or skipped | `onboarding_done`, `onboarding_skip` |
| Plans page, upgrade click, Stripe opened | `pro_view`, `upgrade_click`, `checkout_start` |
| Returned from Stripe | `checkout_return`, `checkout_cancel` |
| FYNX promotion shown, clicked, closed | `promo_view`, `promo_click`, `promo_close` |

`checkout_return` is not a payment. Payments, subscriptions and total accounts come from Stripe and Firebase Authentication, not from the browser.

## Limits to keep in mind

- These are people who said yes. They are a sample, never the total. Compare rates, not volumes, with Cloudflare.
- Declared bots and automated browsers are left out. A bot that pretends to be a person can still appear, though `engaged` filters most of them.
- `day` counts browsers. One person on two devices counts twice.

## Switch it on

1. `node ops/prepare-growth-functions.cjs` and run the command it prints. It deploys a separate `growth` codebase, so existing functions are not touched.
2. Read the new wording in `cookie-policy.html` and `privacy.html`. Both are accurate whether counting is on or off.
3. Set `visits` to `true` in `FYNX_GROWTH` in `assets/js/site-theme-init.js`, raise its version in `scripts/release-asset-overrides/design-polish-20261211.json`, and publish.

Until step 3 no visitor is asked and nothing is sent.

## Tests of page versions

Add an approved test to `TESTS` in `assets/js/growth.js`, for example `{'signup-line': ['a', 'b']}`, and read it with `FynxGrowth.variant('signup-line')`. People who have not said yes always see the first version. `compareRates` in `backend/growth-core.cjs` reports nothing until each version has 1,000 visits and 10 results. No test is active.

## Rollback

Set `visits` to `false` and publish. Collection stops at once for new page loads. Totals are in `fynxGrowthDaily` and hold no personal data.

# Cookie banner and settings

One file decides about optional storage: `assets/js/consent.js`. Nothing else asks or remembers.

| Category | Default | What it covers |
| --- | --- | --- |
| Essential | Always on | Sign-in, security, checkout, chosen settings, saved work, and the cookie choice |
| Personalization | Off | Recent pages, videos, searches, reading history without an account, and FYNX suggestions |
| Analytics | Off | Visit counts (`growth.js`, not even loaded before a yes) |

There is no advertising category because FYNX uses no advertising cookies. Add one before ads are switched on.

## Rules

- Reject, close, ignore, scroll: all mean no. Accept and Reject look the same.
- The answer is kept in this browser for 12 months under `fynx.consent.v1`. After that the banner asks again.
- Global Privacy Control and Do Not Track: analytics stays off and no banner appears.
- Turning a category off removes what it stored. Recent pages and stories in a member's account are not deleted.
- Answers to the earlier visit question are kept: yes becomes analytics only, no becomes no to everything.
- No banner on sign-in, set-up, checkout return, owner, cookie and privacy pages, or in embedded frames.
- `fynxnews.com` and `www.fynxfinanceworld.com` are separate to browsers, so each remembers its own answer.

- On a computer the notice is one bar across the bottom with **Manage preferences**, **Reject** and **Accept**. On phones it is a small card.

## Use it

- Ask before optional storage: `window.FynxConsent?.allows('personalization')`. Listen for `fynx:consent`.
- Open the settings from any link to `#cookie-settings`. Every footer gets one.
- New optional use: change the wording here, in `cookie-policy.html` and `assets/consent-text.json`, and raise `v` so people are asked again.
- The 14 translations were written with the feature and have not been checked by native speakers or a lawyer.

## Test

`node --test scripts/test-consent.cjs scripts/test-growth.cjs`, and `DIST=dist node tests/consent/browser.cjs` after a build.

## Undo

Revert the pull request. The earlier question returns and earlier answers are not carried back, so people are asked once more.

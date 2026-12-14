# Terminal access release

## Membership

The old checkout refused any account assigned a private plan. The new flow checks for a verified subscription before applying complimentary access. Existing live subscriptions keep the subscription management path. The Apple bridge still requires its existing configuration and fresh verified evidence.

Release the updated consumerLiveWorkspace and account sync membership functions together with the site. A complimentary account sees the paid upgrade only when the server advertises complimentaryCheckout. Older servers offer the support link. The account must confirm the amount and interval, then pay through the existing Stripe Checkout. A return URL grants no access. No private account list, catalog price, owner grant or live key changes are needed.

Check a free account, a complimentary Plus seat and a verified Professional subscription separately. Confirm that a canceled conversion leaves the seat intact, that a paid Professional subscription opens the full Terminal, and that another checkout cannot start for a subscribed account. If a subscription expires and the private seat remains configured, its complimentary access still applies.

## Safari provider sign-in

The popup requires writable session storage. On a blocked store, the form offers email sign-in before opening a popup. The first-party Firebase helper is opt-in. Keep the current Firebase domain until both providers accept the new callback.

1. Keep existing Firebase callbacks registered. Confirm www.fynxfinanceworld.com in Firebase authorized domains, register [the canonical callback](https://www.fynxfinanceworld.com/__/auth/handler) for the Google OAuth client and add the same return URL and domain to the Apple Services ID.
2. Deploy the updated clean URL Worker with FYNX_AUTH_HELPER set to enabled after registration. Exclude the reserved auth URLs and /auth/firebase.js from any cache rules. The Worker proxies the Firebase helper files and the Apple form POST, and serves the matching authDomain on the canonical host. No callback payloads should be logged.
3. Verify the deployed JavaScript configuration and helper responses. Test Google and Apple separately in Safari using a fresh tab, including cancellation, MFA when enabled, and the return to the selected plan. Also test email sign-in and the API workspace. Keep the prior callbacks for cached clients.
4. For rollback, unset FYNX_AUTH_HELPER and restore the original Worker behavior. Refresh the login tab to start a new sign-in.

See [Firebase redirect guidance](https://firebase.google.com/docs/auth/web/redirect-best-practices) for the reverse proxy and provider registration steps.

## Screenshot refresh

The cover and plans use browser captures of the actual Plus desk from December 14, 2026. The quotes and SPY adjusted prices came from the public FYNX research service. To refresh, use an isolated local browser account without personal pins. Wait for all eight prices and the default 63 trading days. Capture the .plus-board element at 1524 CSS pixels and .plus-chart at 390 CSS pixels in both themes at double density. Keep account details and browser chrome outside the capture. Update the versioned asset names, dates and release check together. No saved quote files or account sessions belong in the release.

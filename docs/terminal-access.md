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

## Terminal releases

The current Free and Essential accounts see a dated screenshot and plan selector. The Plus release contains the Terminal header, quote and headline strips, function keys, and the shared market panel code. It mounts MKTS, GP, MOV and TOP. The three Professional tiles use static product images. Commands and direct links can show an upgrade prompt but cannot load the Professional router. The full release includes the complete application and its plugins. The verified owner retains full access. Existing grandfathered prices outside the current catalog keep their original entitlements.

Run the encrypted browser test on a disposable packaged site. It seals the build with temporary keys, tests all four tiers, and checks that a cached plan cannot grant access. The deployed service must use the key matching the release public key.

## Screenshot refresh

The cover and plans use the supplied December 14, 2026 Professional Commodities screenshot, limited to the Terminal viewport. The separate Plus thumbnail comes from the packaged Markets desk at 1440 × 900 CSS pixels and double density. Use an isolated account with no private pins and wait for the actual quotes, daily history and attributed headlines. Keep the native desk colors in both site themes. Keep browser chrome, any private account information and saved sessions out of the release. Update the versioned filenames, dates and release check together.

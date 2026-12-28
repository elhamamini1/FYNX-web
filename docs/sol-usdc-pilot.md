# SOL to USDC calculator pilot

This independent, read-only estimate lives in the Trading Cost Calculator. The default Worker setting is disabled. The legacy Finance World bookmark keeps redirecting to the clean FYNX News page. No sign-in, execution, referral, customer data or paid API credential is involved.

## Local review

Use Node 22 or newer in a clean checkout. The build updates generated files.

```sh
npm ci --no-audit --no-fund
npm run build:site
node scripts/package-static.cjs
node cloudflare/domains/prepare.mjs
node --test scripts/test-live-domain-check.mjs cloudflare/domains/test.mjs
node scripts/preview-sol-usdc.mjs
```

Open [the loopback preview](http://127.0.0.1:8796/tools/trading-costs#sol-usdc). Press **Get estimate** once for 1 SOL and again for 0.01 SOL. The preview runs the production quote handler with process-local storage for budget timestamps. The Node tests are offline. The preview sends actual public quote requests on explicit submission. The surrounding site has its own existing market ticker. Stop the preview with Control-C.

Compare each display to its own response in the browser network panel. Divide `outAmount` and `minOut` by one million. The interface fee is already included. Show a verified fee in its own mint with the returned side and rate. A missing fee, network cost or possible account rent is unknown. The minimum is a price threshold. It never changes the existing broker, order or two-sided crypto calculations. A missing observation timestamp remains unavailable even when there is a response timestamp.

## Routing and limits

The public domain Worker serves the page. It adds the calculator marker only on the English trading costs document when the pilot flag and binding are both present. The only new route is same-origin `POST /fn/sol-usdc-quote`. Static Pages and the separate Vercel market handler need no new routes. The Worker rejects the wrong origin, body, method, amount, mint pair or tolerance. It accepts four JSON fields and reconstructs the upstream request from the validated integer amount and fixed pair at 50 bps. Redirects are rejected. No visitor headers are copied to Bitpont.

One named Cloudflare Durable Object handles the budget across edge locations. Recent client IPs are used in memory for a rolling minute. The persistent store contains only outbound request timestamps, a ring position and provider cooldown. Each visitor is limited to 30 requests a minute, with 300 shared. Outbound calls are further capped at 30 a minute across the pilot and 10,000 per rolling 24 hours. The provider may impose lower limits. Respect `Retry-After` and quota exhaustion. Share concurrent identical requests only. The provider sends `no-store`, so no estimate is reused. The 30-second display limit is a conservative FYNX safeguard, independent of upstream validity. Changing the amount, reopening a scenario or leaving the page clears the result.

## Release control

Keep `SOL_USDC_PILOT` disabled pending a separate release decision. The Worker configuration includes a new SQLite Durable Object migration. Review the account's [Cloudflare usage and limits](https://developers.cloudflare.com/durable-objects/platform/pricing/) before any rollout. An approved release would require the matching static assets and domain Worker. Verify both amounts on that environment before opening access. To disable the pilot, restore the disabled flag in the domain Worker and apply that version. This closes the route even for a previously open tab. Keep the binding and migration history when disabling. No wallet or referral setup is needed.

## Source

[Bitpont public access](https://www.bitpont.com/developers/free-access/) · [API reference](https://www.bitpont.com/developers/api-reference/) · [Fees](https://www.bitpont.com/fees/) · [Public integration materials license](https://www.bitpont.com/terms/#developer-license)

FYNX independently implemented the UI and relay. The public quote example is restricted to SOL to USDC with fixed slippage, validation, response filtering, budget controls and regression tests. No third-party SDK, widget or logo is bundled.

Public integration materials license

Copyright © 2026 Bitpont. These permissions apply only to the first-party SDK, declarations, examples and API documentation expressly published through Bitpont’s public downloads.

You may use, copy, modify and distribute those integration materials as needed to develop, operate and distribute integrations with the Bitpont API, including commercial applications, without an additional copyright-license fee. Retain this notice with substantial copies and identify material modifications. API access, usage limits and separately agreed commercial charges still apply; this is not a promise of free or uninterrupted API service.

You retain rights in your independently created code. This license does not require you to publish it or transfer it to LIMIT SRL. It grants no rights to Bitpont’s proprietary backend, a white-label copy of the application, or its branding as your own. Third-party licenses and mandatory rights remain unaffected.

To the extent permitted by law, these integration materials are supplied as-is, without a warranty of fitness or continuous availability. Nothing excludes liability or remedies that cannot lawfully be excluded.

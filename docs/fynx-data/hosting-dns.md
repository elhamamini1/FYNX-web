# data.fynxfinanceworld.com: hosting and DNS

The site is static (`data-site/public`) and is served by Firebase Hosting in project `fynx-c7a28`, site `fynx-data`. On December 20, 2026, the existing Cloudflare records below were connected to Firebase Hosting. Both https://data.fynxfinanceworld.com/ and https://fynx-data.web.app/ serve the same release. This deployment runs independently of the main site.

## 1. Build and deploy

Preferred: Actions → **Deploy FYNX Data** (`target=hosting`). Manual alternative from a machine signed in to Firebase:

```
node scripts/build-data-site.cjs          # regenerates data/*.json from the registry
cd data-site && firebase deploy --only hosting:fynx-data --project fynx-c7a28
```

Preview URL after deploy: `https://fynx-data.web.app`.

## 2. Restore the binding only if it is missing

Firebase console → Hosting → `fynx-data` → **Add custom domain** → `data.fynxfinanceworld.com` → Quick setup.

## 3. Cloudflare DNS records (zone fynxfinanceworld.com)

| Type | Name | Content | Proxy status |
|---|---|---|---|
| TXT | `data` | `hosting-site=fynx-data` (copy the exact value the Firebase wizard shows) | — |
| A | `data` | `199.36.158.100` (confirm against the wizard) | **DNS only** (grey cloud) |

- Keep the proxy **off** so Firebase can issue and renew the SSL certificate. Keep the TXT record permanently.
- The existing Cloudflare Worker route only matches `www.fynxfinanceworld.com/*` and `fynxfinanceworld.com/*`, so it does not affect `data.`.
- Certificate issuance usually takes minutes to a few hours, and up to 24 hours.

## Updating the site

Edit `backend/data/*.cjs` or `data-site/public/*`, run `node scripts/build-data-site.cjs`, commit, and deploy as in step 1. `backend/fynx-data.test.cjs` runs `--check` and fails if the generated files are out of date.

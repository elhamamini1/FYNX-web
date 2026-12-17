# data.fynxfinanceworld.com: hosting and DNS

The site is static (`data-site/public`) and is served by Firebase Hosting in project `fynx-c7a28`, site `fynx-data`. It shares no code path with the Vercel website.

## 1. Build and deploy

Preferred: Actions → **Deploy FYNX Data** (`target=hosting`). Manual alternative from a machine signed in to Firebase:

```
node scripts/build-data-site.cjs          # regenerates data/*.json from the registry
firebase hosting:sites:create fynx-data --project fynx-c7a28
cd data-site && firebase deploy --only hosting:fynx-data --project fynx-c7a28
```

Preview URL after deploy: `https://fynx-data.web.app`.

## 2. Connect the domain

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

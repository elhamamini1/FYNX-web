# Twelve Data key: move to Secret Manager and rotate

## Finding

`FYNX-app/FYNX/FXPriceService.swift` read `TWELVEDATA_API_KEY` from the app's Info.plist and called Twelve Data directly from the device. The committed Info.plist has **no** key, so builds made from the repository use the free open.er-api.com fallback. If any App Store or TestFlight build was made with a locally added key, that key can be extracted from the app and must be rotated.

## Fix (phase 1)

- The server-side function `fynxDataFx` holds the key in Secret Manager (`TWELVEDATA_API_KEY`). It caches each pair for 60 seconds, limits Twelve Data to 8 calls a minute and 700 a day per instance (`FYNX_DATA_TD_DAILY_BUDGET`), falls back to ECB cross rates, and allows 60 requests a minute per IP.
- The iOS app calls `fynxDataFx`. If FYNX Data is unreachable it falls back to open.er-api.com, as before. The app no longer reads any key.

## Steps without downtime (owner)

1. `firebase functions:secrets:set TWELVEDATA_API_KEY --project fynx-c7a28` and paste the current key.
2. `firebase deploy --only functions:fynxDataCatalog,functions:fynxDataStatus,functions:fynxDataFx --project fynx-c7a28` from the functions source, with `exports` added as described in `backend/data/service.cjs`.
3. Check: `curl "https://us-central1-fynx-c7a28.cloudfunctions.net/fynxDataFx?pair=EUR/USD"` returns `{"price": …}`.
4. Build the iOS PR in Xcode, test the live price screens, and release.
5. If a key was ever bundled: create a new key in the Twelve Data dashboard, run step 1 again with it, then revoke the old key. The website, the backend and the new app are unaffected. Older app versions fall back to open.er-api.com.

The Quant backend reads Twelve Data from `QUANT_QUOTES_API_KEY`. If it uses the same key, update that secret in step 5 too.

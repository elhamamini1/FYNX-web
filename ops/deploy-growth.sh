#!/usr/bin/env bash
# Deploys the parts of the growth backend that need the owner's Firebase login (secrets or daily jobs).
#   bash ops/deploy-growth.sh dashboard   owner page with Stripe totals, and the nightly snapshot
#   bash ops/deploy-growth.sh invites     invitation links (the website switch stays off)
#   FYNX_MAIL_POSTAL_ADDRESS="…" bash ops/deploy-growth.sh mail   lifecycle email (the website switch stays off)
# Only functions in the "growth" codebase are touched. Nothing is deleted.
set -euo pipefail
: "${FYNX_MAIL_POSTAL_ADDRESS:=}"
cd "$(dirname "$0")/.."
case "${1:-}" in
  dashboard) export FYNX_GROWTH_PARTS=dashboard,history FYNX_DASHBOARD_BILLING=on ;;
  invites)   export FYNX_GROWTH_PARTS=invites ;;
  mail)      export FYNX_GROWTH_PARTS=mail FYNX_LIFECYCLE_MAIL=on; [ "${#FYNX_MAIL_POSTAL_ADDRESS}" -ge 10 ] || { echo "Set FYNX_MAIL_POSTAL_ADDRESS to your business mailing address first."; exit 1; } ;;
  *) echo "Usage: bash ops/deploy-growth.sh dashboard|invites|mail"; exit 1 ;;
esac
command -v firebase >/dev/null || { echo "Install the Firebase CLI first: npm install -g firebase-tools"; exit 1; }
firebase projects:list 2>/dev/null | grep -q fynx-c7a28 || { echo "Sign in first with: firebase login"; exit 1; }
[ -d backend/node_modules ] || npm ci --prefix backend --no-audit --no-fund
node --test backend/growth*.test.cjs
node .github/scripts/fynx-growth-deploy.cjs prepare
npm install --prefix .deploy-growth/functions --omit=dev --no-audit --no-fund
NAMES=$(grep -o "^exports\.[A-Za-z]*" .deploy-growth/functions/index.js | sed 's/exports\./functions:growth:/' | paste -sd, -)
echo "About to deploy: $NAMES"
(cd .deploy-growth && firebase deploy --only "$NAMES" --project fynx-c7a28)
node .github/scripts/fynx-growth-deploy.cjs probe
rm -rf .deploy-growth
echo "Done. To undo: firebase functions:delete $(echo "$NAMES" | sed 's/functions:growth://g; s/,/ /g') --project fynx-c7a28"

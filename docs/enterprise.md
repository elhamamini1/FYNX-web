# FYNX Enterprise

Public page: `/enterprise/` · Organization console: `/enterprise/console` (noindex, signed in).

## What it does

| Capability | Where | Enforced by |
|---|---|---|
| Organization accounts (name, type, website, billing contact, allowed email domains) | Console → Settings | `enterprise-service.cjs` `createOrg`, `updateOrg` |
| Team permissions: Owner, Administrator, Billing manager, Developer, Analyst, Viewer | Console → Members | `enterprise-core.cjs` `can()`, `assignableRoles()`, `canManage()` |
| Administrative controls: invite (7-day expiry), revoke, change role, remove, leave, transfer ownership, close | Console → Members / Settings | service actions |
| Custom API quotas: contracted monthly calls split between members; total can never exceed the agreement | Console → API quotas | `allocate`, `core.allocation()` |
| Enterprise dashboard: seats, allocations, each member's live API calls this month | Console → Overview / API quotas | `usage` (reads `fynxDevelopers/{uid}/environments/live/usage/{YYYY-MM}`) |
| Audit log: every change, 400-day retention | Console → Audit log | `core.auditEntry()` |
| White-label settings: brand, colors, logo, support email, custom domain | Console → White label | `saveWhiteLabel`; live only when the agreement includes white label and is active |
| Enterprise contact | `/enterprise/#contact` | `enterpriseInquiry` HTTPS function → plain-text email |
| FYNX owner administration: list organizations, set agreement (status, seats, monthly calls, rps, white label, reference) | Console → FYNX administration | `adminList`, `adminContract`; `owner-access.cjs` verified owner only |

Commercial rules built in:

- A new organization is `pending`: 5 seats, 0 API calls to allocate, white label off. Nothing is billed and no Stripe object is created.
- Only the verified FYNX owner account can activate or change an agreement. Members never see prices.
- No customers or partners are named anywhere. The hero console is labelled as an illustration with sample values.
- Planned items (SAML SSO, SCIM, automatic custom-domain DNS verification) are listed as *Planned — not yet available*.

## Files

- `backend/enterprise-core.cjs` — pure rules (roles, validation, quotas, white label, audit entries, inquiry email text).
- `backend/enterprise-service.cjs` — organization actions over Firestore (injectable `db`, so tests use the in-memory fake).
- `backend/enterprise-api.cjs` — Cloud Functions `enterpriseConsole` (callable) and `enterpriseInquiry` (HTTPS).
- `backend/enterprise.test.cjs` — 17 tests: permissions, invitations, seats, expiry, domains, quotas vs. agreement, white label, audit pagination, closing, throttling, email format.
- `enterprise/index.html`, `enterprise.css`, `enterprise.js` — public page.
- `enterprise/console.html`, `console.css`, `console.js`, `console-api.js` — console.
- `scripts/test-enterprise-pages.cjs` — page checks (role table matches server rules, no unverifiable claims, console only calls known actions, no HTML injection). Runs in `npm run test:api`.

## Firestore

Collections (clients have no direct access; the existing catch-all rule allows admins only):

```
fynxOrganizations/{orgId}
fynxOrganizations/{orgId}/members/{uid}
fynxOrganizations/{orgId}/audit/{id}          expireAt (TTL)
fynxOrgInvites/{inviteId}
fynxUserOrgs/{uid}
fynxOrgRate/{uid}
fynxEnterpriseInquiryRate/{ipHash}           expireAt (TTL)
fynxEnterpriseInquiries/{reference}          expireAt (TTL) — only written if the email fails
```

Queries use equality filters and single-field ordering only, so no composite index is required.

TTL policies to enable (Firestore console → TTL): collection group `audit` field `expireAt` (the developer API already uses the same group and field, so this may already be on), `fynxEnterpriseInquiryRate.expireAt`, `fynxEnterpriseInquiries.expireAt`.

## Deployment (owner approval required — nothing here has been deployed)

1. Add to the Firebase functions entry point in the existing functions project:
   ```js
   Object.assign(exports, (({enterpriseConsole, enterpriseInquiry}) => ({enterpriseConsole, enterpriseInquiry}))(require('./enterprise-api.cjs')));
   ```
   and copy `enterprise-core.cjs`, `enterprise-service.cjs`, `enterprise-api.cjs` and `owner-access.cjs` next to it.
2. Optional environment variable `FYNX_ENTERPRISE_INQUIRY_TO` (defaults to `support@fynxfunded.com`). `MAILGUN_API_KEY` is the existing Secret Manager secret.
3. Deploy only the two new functions:
   ```
   firebase deploy --only functions:enterpriseConsole,functions:enterpriseInquiry --project fynx-c7a28
   ```
4. Enable the TTL policies above.
5. Test with a throwaway account: create an organization, invite a second verified account, accept, change role, check the audit log, then close the organization. Send one inquiry with `FYNX_ENTERPRISE_INQUIRY_TESTMODE=yes` to confirm Mailgun accepts it.

Until step 3, the public page works and the inquiry form falls back to a pre-filled email; the console shows "The organization service is not available right now."

## API gateway enforcement

`developer-api.cjs` reads the caller's organization (`fynxUserOrgs/{uid}` → organization → member) inside the same transaction that meters the call. For an **active** agreement with a positive allocation, `developer-core.entitlement()` returns Enterprise limits for **live** keys: monthly ceiling = the member's allocation, per-second rate = the agreement's rate, no overage billing. A lower saved request cap still applies. Test keys, pending or suspended agreements, closed organizations, zero allocations and members who left all fall back to the personal plan. The FYNX owner account keeps its owner limits. Tests: `backend/developer-enterprise.test.cjs`.

This changes `developerGateway` and `developerWorkspace`, which deploy through the existing **Deploy FYNX API backend (keyless)** workflow (`mode=deploy`). The workflow's bundle follows `require()`, so `enterprise-core.cjs` is included automatically.

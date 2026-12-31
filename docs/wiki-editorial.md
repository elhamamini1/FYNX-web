# Operating FYNX Wiki

## Release boundary

The public site is static. Content lives in `content/wiki/<slug>.json` and decision logs in `content/wiki-reviews/<id>.jsonl`. Publication requires three distinct Ed25519 signing keys registered by role in `config/wiki-reviewers.json`. The build verifies signatures and the complete parsed record in Node. The client has no write authority. Existing sign-in, Firebase permissions, payments and news publishing are unchanged.

The initial trust file is empty. All unsigned submissions remain drafts. A draft in a public Git repository is still **publicly readable at source**. Keep personal details, sensitive stories, private reviewer notes, restricted texts and signing keys out of this repository. A local noindex preview is for editorial inspection only. Never publish the preview directory.

## Before first release

1. The repository administrator should confirm authorized people, disclosures, public credit, key fingerprints and separation of duties. Enroll one distinct identity for each role. An editor verifies sources and calculations, a reviewer independently approves or rejects, and a publisher releases or withdraws the revision.
2. Protect the target branch and release job. Require independent review of the signer registry, workflow code, release packaging and history. Disallow unreviewed direct pushes, force pushes and bypasses. Run the audit below against the trusted target commit from CI, using trusted tooling and no signing secrets. No GitHub settings or external permissions are changed by this implementation.
3. On a trusted machine, each signer creates their own key outside the checkout on an access-controlled encrypted volume. For example, using OpenSSL in a protected directory with a new filename, run the following commands.

```sh
umask 077
openssl genpkey -algorithm ED25519 -out wiki-signing.private.pem
openssl pkey -in wiki-signing.private.pem -pubout -out wiki-signing.public.pem
```

The CLI reads unencrypted local PEM. Never store the private file in Git, browser storage, build logs, CI or shared folders. Send only the public key for enrollment. Add an entry to the trust object keyed by a unique lowercase signer ID (letters, digits or hyphens). Each value has `name` (real public credit), `role` (`editor`, `reviewer` or `publisher`) and `publicKey` (SPKI public PEM string, preserving newlines). Use a separate administrative PR. Independently verify the fingerprint before merging. Renaming or removing an identity can change attribution or invalidate historical decisions. Keep historical records, freeze releases on compromise and re-establish affected decisions under independently reviewed new keys before resuming.

## Review one revision

Use an isolated branch. Only run signing code from a trusted, audited checkout. Inspect every change first, especially scripts and imported modules. The commands below illustrate the order for one concept. Substitute the actual enrolled identity, private file path and truthful reason on each signer's own machine. Each step appends a public decision with the current UTC time. Commit the new log line before handing off the revision.

```sh
node scripts/wiki-editorial.cjs status
node scripts/wiki-editorial.cjs status private-equity
git diff origin/main -- content/wiki/private-equity.json content/wiki-reviews/
node scripts/wiki-editorial.cjs verify private-equity "$EDITOR_ID" "$KEY" "$REASON"
node scripts/wiki-editorial.cjs approve private-equity "$REVIEWER_ID" "$KEY" "$REASON"
node scripts/wiki-editorial.cjs publish private-equity "$PUBLISHER_ID" "$KEY" "$REASON" 90
node scripts/wiki-editorial.cjs audit "$(git rev-parse origin/main)"
node --test tests/wiki/*.test.cjs
```

- **Draft.** Preserve the concept ID across renames. Increment the integer revision after any signed version, update the substantive edit timestamp in UTC and record the actual author. Credit any machine assistance. Never imply professional review from a role alone.
- **Source verification.** Check first-party links, dates, pinpoint citations, jurisdiction, licensing, related tools and conflicts. Recalculate every example independently, including ranges and units. Record the actual source check day. A changed record needs fresh signatures. Even changing JSON key order changes its digest.
- **Editorial review.** Verify factual scope, plain-language definitions, limitations, contextual links, nonpromotional presentation, disclosure and accessibility. The reviewer must be independent of the author. Use `reject` in place of `approve` to return a verified or approved revision. Make a new revision for any resubmission.
- **Publication.** Use a short public reason that describes the change. The final argument sets a review interval of 1–365 days (default 90). Use 30 days or less for dynamic rules, taxes and other high-impact material. A publish decision authorizes inclusion in the next production build. Its timestamp records editorial release, separate from deployment. Verify the release artifact, canonical URL, article, links, related cards, search and sitemap before rollout. An approval alone remains unpublished.
- **Monitoring.** Run `status` weekly and after material source changes. Assign due items to editors. Review dates are reminders, without automatic renewals. Track response time and outstanding corrections privately. A scheduled review needs new source checks and an independently signed revision.

The audit checks append-only history against a supplied base, signatures, orphan logs and accidental replacement of a live article by a draft. Run it on a clean committed candidate against a freshly fetched target SHA. Protect the audit itself through repository review. A writer able to change the trust registry, rewrite build code or replace deployed files can bypass in-repo controls.

## Corrections, removal and rollback

`/wiki/suggest` uses the existing [FYNX corrections inbox](https://fynxnews.com/originals#corrections). The reader sends from their mail client. No Wiki mailbox, anonymous write endpoint or new personal-data store is provisioned. Keep moderation in the existing restricted inbox. Triage by topic, date, disputed statement, jurisdiction, supporting source and severity. Reject spam and unverifiable requests, consolidate duplicates and independently confirm claims. Never copy contact details or unsolicited attachments into Git. Record a sanitized issue summary in the decision reason. Explain material changes publicly and reply privately where appropriate.

Use `withdraw` with the publisher role on the exact live record to remove a harmful or retired article. Keep its source and decision history. Rebuild, purge affected page and index caches, and verify search, inbound links, sitemap exclusion and the intended redirect or 404. Never silently redirect to a different concept.

For a correction or rollback, compare approved revisions with `git log -p -- content/wiki/<slug>.json` and recover the content of the last sound version from Git on a new branch. Preserve the ID and entire decision log, increment the revision, use the actual update and verification dates, explain the correction and repeat all review steps. Keep the live revision on the deployment branch until a replacement is ready unless explicitly withdrawn. Do not truncate logs to reinstate prior approvals.

# Registration and dashboard set-up

## Tested, on phone and desktop sizes

The published pages ran in Chrome against Google's Firebase sign-in emulator. No production account was created.

Passed: sign-up opens over the page, bad email and mismatched passwords explained, account created, one verification email, automatic return to the tool after verifying, still signed in on a second tab, existing email explained, wrong password explained, sign-in returns to the page, reset email sent, no page errors.

Found and fixed:
- Numbers typed into a tool were lost after creating an account. They now come back, once, in the same tab. They are never put in an address, and passwords, codes, emails and files are never kept.
- The "Create a free account" line (pull request 1445) still showed on tool pages for signed-in readers.

Not tested: Google and Apple sign-in, and real email delivery. Both need a person with a real account.

## Dashboard set-up

Signed-in readers see two optional questions on `/home`. The answers choose news topics, a first watchlist and up to four free pages to open next. They can skip, hide, or change them, and `/home?setup=1` opens the questions again. A changed watchlist or topic list is never replaced. The answers sync with the reader's other settings.

## Rollback

Revert the commit. Saved answers are ignored by older code.

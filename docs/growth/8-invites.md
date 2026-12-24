# Invitations and coming back

## Invitations

Off until you switch them on. A signed-in reader gets a link at `/invite` (`https://fynxnews.com/?invite=…`). It counts when a **new** account confirms its email, and is confirmed when that person is back at least three days after joining, checked from day seven.

Not counted: your own link, another spelling of your own mailbox, accounts older than seven days, two accounts inviting each other, a second claim, and more than 20 people a day per link. The inviter sees two numbers and never a name. Deleting an account removes its code and its link to others.

**No reward is given**, and the page says so. Rewards that cost money (a free month, a discount, credit) need your decision first. Before turning one on: pay only for confirmed invitations of a paying member, cap it per person, publish terms, and count it in Stripe. People with many mailboxes can still fake sign-ups, so do not reward sign-ups alone.

### Switch them on

1. `node ops/prepare-growth-functions.cjs`, then run the command it prints.
2. Set `invites` to `true` in `FYNX_GROWTH` in `assets/js/site-theme-init.js`, raise its version, and publish.

To stop: set it back to `false`. Codes keep working if you turn it on again.

## Coming back: what FYNX already has

| Reason to return | Where |
| --- | --- |
| Watchlist, today's releases, streak and trading rules | Dashboard `/home` |
| News on the topics you follow | Dashboard and `/news` |
| Price, news and calendar alerts | `/notifications` |
| Next steps for a new reader | Dashboard (phase 3) |
| Weekly summary and a note after 21 quiet days | Email (phase 6, off) |

## Not built

- A personal briefing by email from each reader's watchlist.
- Loyalty rewards. They have a money value, so they need your approval.
- Push campaigns. Push is used only for alerts a reader sets.

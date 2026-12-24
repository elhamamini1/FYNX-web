# Product suggestions and plan comparison

`assets/js/promotions.js` shows at most one FYNX product suggestion, near the end of a page, chosen by the page's subject. It uses a real product picture and names the plan.

| Limit | Value |
| --- | --- |
| Per page and per day | One |
| First page someone opens | None |
| After closing it | Not that one again for 60 days |
| After opening it | Not that one again for 21 days |
| Shown four times without a click | Rests for 60 days |
| Members who already have the plan, unknown membership, failed payment | None |
| Translated pages, sign-in, account, plans and legal pages | None |

To change or retire a suggestion, edit its line in `LIST`. A test checks that the page and picture exist and that the named plan is the lowest one that includes it.

The plans page has a comparison table. A test compares it with the plan rules the server uses.

Not done:
- **Demonstration videos.** These should show the real Terminal with live data, recorded from a member account. The still pictures and interactive previews already on the site are used instead.
- **Testimonials.** None are shown, because no verified ones were supplied.

Rollback: revert the commit. One browser key, `fynx.promotions.v1`, is left unused.

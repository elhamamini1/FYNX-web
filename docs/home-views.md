# My Home: optional personalization of the FYNX Home page

Global is the original Home and stays the default. A reader can also choose For You, My Interests or a timeline of their own.

## Release and rollback

The feature is off. `home.html` carries `<meta name="fynx-my-home" content="off">`.

- Review: open `/home?myhome=1`. That browser keeps it on until `/home?myhome=0`.
- Release: change the tag to `on`.
- Roll back: change it to `off`. Home runs its original code path again. Saved choices stay in the account, unused, and come back if the feature is turned on again.
- Remove: also delete the one line in `home.html`, `assets/js/home-views-*.js`, `assets/css/home-views.css` and `assets/data/home-topics.json`. No other file depends on them.

## Files

| File | Purpose |
| --- | --- |
| `assets/js/home-views-boot.js` | Reads the switch. The only file loaded while the feature is off |
| `assets/js/home-views-core.js` | Preference format, matching, ranking and wording. No page or network code |
| `assets/js/home-views-store.js` | Saving to the account or, for guests, this browser |
| `assets/js/home-views-page.js` | View control, personal sections, story menu and "Happening near you" |
| `assets/js/home-views-panel.js` | Customize Home |
| `scripts/release-asset-overrides/my-home.json` | Cache version of these files. Change it together with `V` in the boot file |
| `assets/data/home-topics.json` | Topics and headline rules, built from `scripts/news-topics.txt` by `npm run build:home-topics` |
| `tests/home-views/rules.json` | Rule examples that the web and iOS apps should both pass |

## Preference format, version 1

Signed in: account sync domain `preferences`, record `default`, field `homeViews`. Guests: `localStorage["fynx.homeViews.v1"]`, written only after an explicit choice. `newsInterests`, `newsWatchlists`, `notificationPreferences` and the watchlist on Home are never written.

```json
{
  "v": 1,
  "view": "global | for-you | interests | timeline:<id>",
  "startup": "null, or a view",
  "follows": {"p.country-afghanistan_tc.banking": {"rule": {"place": "country-afghanistan", "topic": "banking"}, "at": 0, "order": 0, "pinned": false}},
  "timelines": {"<id>": {"name": "Boise Real Estate", "rules": {"<rule id>": {}}, "types": {"news": true, "video": true, "calendar": true, "markets": true, "learning": true}, "pinned": true, "order": 0, "at": 0}},
  "sections": {"<section id>": {"hidden": false, "order": null}},
  "instruments": {"BTC-USD": 0},
  "sources": {"example~com": true},
  "feedback": {"<article id>": {"dir": -1, "at": 0, "topics": [], "source": "", "title": ""}},
  "useHistory": false,
  "askContext": true
}
```

Rules a second client must keep:

1. Every part of a rule must match: `place`, `town`, `topic`, `phrase`, `symbol`. Separate rules are alternatives.
2. If a client cannot read one part of a rule, it must ignore the whole rule. Dropping the part would widen it.
3. Send only what changed. Lists are maps, because the account merges objects and replaces arrays. A removed item is `null`. `homeViews: null` is a reset.
4. Rule ids come from the rule (`ruleId`), so the same follow made on two devices is one follow.
5. A dot in a publisher name is stored as `~`.
6. On a conflict, apply the local change to the account's current record. Never overwrite it.

## What each section does

| Section | Global | For You | My Interests and timelines |
| --- | --- | --- | --- |
| Ticker | Original | Chosen instruments; original if none are chosen | Same as For You |
| Good places to start / set-up, search, section links, quick access, recent | Original | Original | Original |
| Your briefing | Original | Matching reports, chosen instruments, next relevant release | Matches only |
| Lead, Latest, More reporting | Original | Follows first, labelled world coverage and up to two labelled suggestions | Matches only |
| Market movers, market snapshot, SPY chart, watchlist news | Original | Original | Hidden |
| Markets | Original | Chosen instruments | Chosen or followed instruments |
| Trading sessions, journal, streaks, discipline, coach, costs, watchlist, risk plan, checklist, position size | Original | Original | Original |
| Mood index, community vote, 60-second lesson, market views, Market pulse | Original | Original | Hidden |
| FYNX TV and podcasts | Original | Matches only | Matches only; no "more episodes" list |
| Economic calendar | Edition's calendar | Followed economies, labelled national | Same as For You |
| Across the newsroom | Original | One block per follow | One block per follow |
| Lessons and tools | Original | Matching lessons; original if none | Matches only |
| Terminal product band | Original | Original | Hidden |
| Ask FYNX | Original | Optional prompts; only the tapped question is sent | Same as For You |
| Happening near you | Guests only, from a place the guest picks | Not shown | Not shown |

A personal view hides the shared stories and draws its own beside them. The original scripts keep running and cannot place a story in a personal view.

## Coverage limits

- Stories come from FYNX's existing published feeds. A combined rule is judged on the headline. A publisher summary can supply one missing part.
- Towns and countries without a FYNX desk, and the reader's own words, are matched in the browser against the last seven days of headlines (about 6,000, mostly English). The words are not sent to a server.
- Videos and podcasts are the ones already on FYNX TV. There is no search per follow, because that would put a reader's follow in a shared web address.
- The calendar covers the economies in the published weekly file. It has nothing for a state, a city or a smaller economy.
- Home has no geographic map, so there is no place highlighting. Place blocks link to the place's own page.

## Alerts and server checks (not deployed)

`backend/home-alerts.cjs` prepares digests; `assets/js/home-views-alerts.js` adds the controls to Customize Home. Both are off.

- An alert is saved in `notificationPreferences.homeAlerts`, apart from follows: `{"<follow id or timeline-<id>>": {"every": "day | hours", "email": true, "push": false, "at": 0}}`. `null` is off.
- Unfollowing, deleting a timeline or turning a channel off stops the alert at the next check. The existing delivery code checks the channel again before sending.
- To release: package `assets/js/home-views-core.js`, the place files and `home-topics.json` with the function, register a scheduled function that loads the published desks and calls `run` for readers with a saved alert, deploy it, test with one account, then set `<meta name="fynx-my-home-alerts" content="on">`.
- `backend/account-sync-core.cjs` now also checks the size and shape of `homeViews`. This takes effect when the account sync functions are next deployed.

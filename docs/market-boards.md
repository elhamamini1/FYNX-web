# Market boards, sections, company pages and header search (2026-12-25)

| Part | Edit | Then run |
| --- | --- | --- |
| Market data pages | `scripts/build-market-boards.cjs` (text), `assets/js/desk/board-core.js` (instruments) | `node scripts/build-market-boards.cjs` |
| Help, tips, events, press, careers and the other company pages | `content/company-pages.cjs` | `node scripts/build-company-pages.cjs` |
| News sections | `assets/js/public-sections.js` (menu), `scripts/news-topics.txt` (collector), `assets/js/content-relevance.js` (what belongs), `content/topic-sections.cjs` or `content/market-sections.cjs` (guide, terms, sources, tools) | `npm run build:site` |
| Header menus | `mountTopics` in `assets/js/terminal-header.js` | |
| Search suggestions | `assets/js/header-search.js` | |

Raise the versions in `scripts/release-asset-overrides/` after changing a script or style.

## Data

`scripts/refresh-terminal-markets.cjs` writes `boards.json` to the `terminal-data` branch with the other snapshots, every 15 minutes. It holds the quotes of `markets.json` without the long history. The pages fall back to `markets.json`. Zero is treated as "not published". Yields change in basis points.

A new topic section is filled once from stories already published on other sections, on the first run of `refresh-world-data` after the release.

## Keep it true

- Events: list an event only when it exists. The page says that no Q&A or members' event is planned.
- Careers: says there are no open positions. Change it when a role opens.
- Press: no phone number, office or company social account is listed, because none is published.
- The tip form opens the reader's email app. It sends nothing itself.

## Test

`node --test tests/desk/market-boards.test.cjs`, `node --test scripts/test-consent.cjs`, and `node scripts/test-public-links.cjs` after a build.

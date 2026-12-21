# Sports data: sources, licensing and how to switch to a licensed feed

Checked 2026-12-21.

## What the site uses today

| Data | Source | Key | Licence status |
| --- | --- | --- | --- |
| Scores, schedules, athlete search (`assets/js/sports.js`) | ESPN `site.web.api.espn.com` | None | Undocumented API with no published terms for third-party use. Replace before relying on it commercially. |
| Bundesliga fixtures | OpenLigaDB | None | Open community API |
| Team profiles (NBA, NFL, MLB, NHL) | Wikidata via `scripts/refresh-desk-data.cjs` (`teams.json`, weekly) | None | CC0; community-maintained, so details can lag |
| Sports headlines | GDELT index, checked by `assets/js/content-relevance.js` | None | Headlines link to publishers |

FYNX never fills a missing score with zero or invents a statistic: when a source has no value, the page shows none.

## Licensed options (prices as published on the vendors' pages on 2026-12-21)

| Provider | Coverage | Published price | Notes |
| --- | --- | --- | --- |
| API-SPORTS (api-football, api-basketball, api-nba, api-american-football…) | Fixtures, live scores, standings, teams, players, statistics | Free plan 100 requests/day; paid monthly plans per sport (API-Football Pro about $19/month for 7,500 requests/day) — see [api-football.com/pricing](https://www.api-football.com/pricing) and the [RapidAPI plan pages](https://rapidapi.com/api-sports/api/api-football/pricing) | Self-serve; one key per sport product |
| Sportmonks | Football (2,200+ leagues), cricket, F1 | Football Starter €29/month (any 5 leagues), Growth €99 (30), Pro €249 (120), 14-day trial — [sportmonks.com/football-api/plans-pricing](https://www.sportmonks.com/football-api/plans-pricing) | Self-serve; pick leagues |
| SportsDataIO | NFL, NBA, MLB, NHL, soccer, more; scores, stats, images | Quoted per client by leagues, feeds and use case — [sportsdata.io/help/data-rights-and-licensing-questions](https://sportsdata.io/help/data-rights-and-licensing-questions); free last-season data in [Discovery Lab](https://discoverylab.sportsdata.io/) | Sales contact; commercial licence |
| Sportradar | Official data partner of major leagues | Not published | Enterprise contract |

## Credentials and where they go

1. Buy a plan and get an API key. Do not put the key in client JavaScript, the repository, logs or a public response.
2. Store it as a server-side secret: a Vercel environment variable (for a function under `fn/`) or a GitHub Actions secret (for a collector that writes to the `world-data` branch).
3. Recommended shape: a collector in the hourly world-data job that calls the provider with the secret and publishes normalized `sports-*.json` files, which `sports.js` reads the same way it reads `boxing.json` today. This keeps the key off the client and keeps request volume to one call per league per run.
4. Switch `sports.js` from the ESPN endpoints to those files league by league; keep the current "a missing score is never a zero" rule.

No paid service has been activated. Choosing a provider and paying for it is the owner's decision.

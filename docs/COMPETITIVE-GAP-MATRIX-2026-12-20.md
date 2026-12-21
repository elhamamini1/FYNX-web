# FYNX competitive gap matrix: WPTF, Motley Fool, CEO Economy

Prepared 2026-12-20 from `EA-LA/FYNX-web` at `a7e24c1`. Status reflects the repository, not a live-site crawl.
**Verified** = the code was read during this audit. **Surface** = found by search and file inspection only; confirm the details before building on it.

Status key: **Implemented** (skip) · **Partial** (complete it) · **Missing** (build it) · **Blocked** (reason given) · **Done in PR 1** (built and tested in this change).

Competitor notes:
- WPTF is a talk-radio station. Its site has Listen Live, apps, a program schedule, shows, the VIP Email Club newsletter, news and community events, with no podcasts or memberships on the homepage.
- CEO Economy is an English newsroom with 13 language editions. Each story has desk bylines, read time and listed public sources. It has market wraps, special reports and book reviews, with no newsletter or membership.
- Motley Fool features are taken from the brief. The homepage was not fetched because permission was still pending.

## Phase 1: WPTF (broadcast and media)

| # | Feature | FYNX today (evidence) | Status | Missing / required change | Priority |
|---|---|---|---|---|---|
| 1 | Live audio briefings (pre-market, open, midday, close, central bank, data releases, weekly outlook) | `audio.html` + `assets/js/audio.js` list third-party podcasts from Apple Podcasts. FYNX produces no audio (Surface). | Missing | Needs a script source (the session-report data below) and narration. Browser speech synthesis has no cost. Hosted text-to-speech would be a **new recurring cost and needs owner approval**. Any AI narration must be labelled as such. | P2 |
| 1b | Persistent player across navigation, speed, volume, background playback, transcripts | No persistent player. The site is static multi-page HTML, so a player stops when the page changes (Verified). | Missing | Needs a mini-player that keeps its state in `sessionStorage` and resumes on the next page, or a partial-page navigation shell. Media Session API for lock-screen controls. Transcripts come with the scripts. | P2 |
| 2 | FYNX podcasts (archives, search, categories, progress, subscriptions) | `audio.html` has show filters, length filters and episode playback from Apple listings (Surface). | Partial | Add saved playback progress and show subscriptions through account sync, plus a transcript link where the publisher provides one. Original FYNX shows need licensed or produced audio, which is an owner decision. | P3 |
| 3 | Broadcast schedule in the user's time zone | Economic calendar (`calendar.html`, `fynx-calendar.js`) and market-hours tools show events in local time (Surface). | Partial | Add a schedule view that merges session reports, calendar events and episodes. Depends on #1 and #16. | P3 |
| 4 | Newsletters (morning, evening recap, weekly outlook, topics, breaking email, archive, preferences) | Breaking-news email alerts exist in `notifications.html`. Mailgun delivery and reminders exist (`webReminderDelivery`). `backend/news-notifications.js` is marked "Inactive prototype. Do not deploy" (Verified). | Partial | Build scheduled digests on the existing Mailgun and `fynxWebUsers` preferences, plus an archive page. **Activation needs owner approval**: it is a new scheduled Cloud Function and raises mail volume. | P1 |

## Phase 2: Motley Fool (long-term investing research)

| # | Feature | FYNX today (evidence) | Status | Missing / required change | Priority |
|---|---|---|---|---|---|
| 5 | Equity research reports | Terminal: `FA` (SEC statements), `VALUE` (DCF, reverse DCF, comps, football field), `COMMITTEE` (bull and bear memo), `RISKS`, `RIVALS`, `EARNINGS`, `FILINGS` (Verified). | Partial | Add a single shareable report page that assembles these sections, with publication date and sources, plus a public SEO URL. Build it on top of the ratings engine. | P1 |
| 6 | **Ratings engine (0–100, factors, methodology, freshness, history, reasons)** | `COMMITTEE` gives an in-browser −2…+2 score with no history (Verified). | **Done in PR 1** | `RATE <TICKER>`: 12 factors, published breakpoints, SEC links on every input, withheld when data is insufficient or stale, append-only history with reasons. Competitive position and governance are not scored until measurable inputs exist. | P0 |
| 7 | Discovery collections (growth, value, dividend, quality, sectors, distressed, improving) | `tools/company-screener.html` (SEC facts screen), Terminal scanner and sector heatmaps (Surface). | Partial | Build collections as documented filters over the ratings history (for example improving = overall up at least 5 over 90 days). This needs a wider universe than today's 20 rated stocks. ETFs and international stocks need a non-SEC data source. | P1 |
| 8 | AI exposure database | No such dataset (Verified by search). | Missing | Possible from 10-K text with FYNX keyword topics, in the same pattern as `RISKS`: counts only, no company text. Research and development spending can come from XBRL. AI revenue only where the company discloses it. | P2 |
| 9 | Model portfolios (hypothetical, benchmarked, fees, drawdown) | `PORT`, `IMPORT` real return against SPY, `MCVAR` risk, backtester (Surface). `comply.js` mentions model portfolios (Surface, unreviewed). | Partial | Add rule-based hypothetical portfolios built from the ratings, with forward tracking that starts on the publication date, labelled "Hypothetical, not invested capital". | P2 |
| 10 | Strategy matching (education) | Learn lessons and quizzes, `tools/` calculators (Surface). | Missing | An educational questionnaire that leads to strategy explainers only. No individual recommendation without compliance approval. | P3 |
| 11 | Retirement and personal finance tools | Compound, debt payoff and ETF-cost lessons, interest rates and position tools exist (Verified, `tools/` list). No retirement, 401(k), IRA, mortgage or emergency-fund calculator was found. | Partial | Build the missing calculators by reusing the `content/lesson-tools.cjs` pattern. | P2 |
| 12 | Research performance tracker | None. Intelligence keeps dated archives (Surface). | Missing | The ratings history from PR 1 is the base. Add forward returns from the recorded snapshot price against SPY. Entries cannot be deleted, so cherry-picking is impossible. | P1 |
| 13 | Investor community | No user-generated content system found. The opinion page links publisher commentary (Surface). | Missing | **Owner decision needed**: moderation staffing, legal and market-manipulation policy, and the storage and abuse cost of user posts. | P3 |

## Phase 3: CEO Economy (newsroom)

| # | Feature | FYNX today (evidence) | Status | Missing / required change | Priority |
|---|---|---|---|---|---|
| 14 | Automated newsroom pipeline | `publish-intelligence.yml` runs every 2 hours. `scripts/intelligence/` covers editorial, entities, source provenance and observation checks. It requires distinct named sources, holds sensitive items for review, applies a 36-hour developing-story recheck, and labels AI use. 750+ stories are published (Verified). | Implemented (largely) | Remaining gaps: claim-level corroboration and figure verification against FYNX Data. Licensed image selection still needs review. | P2 |
| 15 | Professional article layout | Stories carry source sections, observation times, linked instrument and data-brief or analysis labels (Surface). | Partial | Audit one template against the 15-element list. Likely gaps are key takeaways, FAQ, upcoming catalysts and visible correction history. | P2 |
| 16 | Market-session reports (Asia, Europe, US pre-market, open, midday, close, weekly, monthly) | Intelligence data briefs, Terminal market dashboards and the `refresh-terminal-markets` snapshots (Surface). | Partial | Add scheduled session reports generated from existing snapshots. These are also the scripts for #1. | P1 |
| 17 | Executive intelligence hub | `businessweek.html` (cover stories, deals). News categories include business and markets (Surface). | Partial | Add an executive section with topic feeds: M&A from 8-K Item 2.01, CEO changes from 8-K Item 5.02 (already labelled in `filings-core.cjs`), IPOs from S-1. | P2 |
| 18 | Multilingual newsroom (15 languages incl. fa, ko, vi, id) | `i18n/config.json` covers about 48 languages, including all 15 requested, with RTL. `build-i18n-pages.cjs` and hreflang tests exist (Verified). | **Blocked** | The translation engine stopped with `provider HTTP 402: payment required` (`i18n/status.json`, last run). Restarting it needs **owner approval for a paid provider or billing**. | — |
| 19 | Leadership and business education | Learn has 45+ lessons, mostly trading (Surface). | Missing | Add new lesson tracks (corporate finance, governance, M&A) in the existing lesson format. | P3 |
| 20 | Editorial standards and corrections | `intelligence/method.html` covers sources, AI use, authorship and an updates and corrections process (via contact) (Verified). | Partial | Add a public corrections log, a report-an-error form on each article, a sponsored-content policy and a conflicts-of-interest policy. Translations must follow corrections (depends on #18). | P1 |

## Phase 4–5: integration and quality
- PR 1 integration: `RATE` links into `FA`, `VALUE`, `COMMITTEE`, `RISKS`, `FILINGS` and `RIVALS`. It uses the Terminal's existing SEC loader (`T.loadFin`) and price loader (`loadCloses`). It is listed in `HELP` and the command bar.
- Not yet done: an Intelligence article → `RATE` link for tagged tickers, and watchlist score-change alerts. Both are listed as follow-ups.

## Testing results (PR 1)
- `scripts/test-ratings-core.cjs`: 8 tests covering scaling, full-data scoring, determinism, insufficient data, stale filings and prices, losses and negative equity, append-only history and the published methodology.
- `scripts/test-refresh-ratings.cjs`: 5 tests covering the recorder: unchanged reruns, weekly appends, per-company failure, total failure and the append-only guard.
- `scripts/test-terminal-ratings.cjs`: renders under jsdom in the scored, withheld, history, non-filer, outage and price-outage states.
- `npm test` and `npm run test:research` pass. `test-release-assets.cjs` test 5 fails identically on the untouched baseline (known, local-only).
- Chrome at 320, 390 and 1440 px: no horizontal overflow, no JS errors, all touch targets at least 44 px on touch screens.
- **Not verified live.** This workspace cannot reach SEC or Yahoo. After deploy, run `RATE AAPL`, `RATE JPM` (bank) and `RATE TSLA`, then trigger the "Record FYNX research scores" workflow once.

## Recommended PR order
1. **PR 1: Ratings engine** (this change)
2. Research performance tracker on the ratings history (#12)
3. Market-session reports (#16)
4. Public company report page and collections (#5, #7)
5. Corrections log and error reporting (#20)
6. Newsletters (#4, needs activation approval)
7. Audio built on the session reports (#1, needs a TTS decision)

# Free desk pages (December 2026)

Ten public pages plus word tooltips. Content lives in `content/desk-pages.cjs`, page code in `assets/js/desk/`, tests in `tests/desk/`.
To change copy or add a page: edit the content file, run `npm run build:desk`, then `npm run test:desk`. The normal deploy build adds metadata.

| Request | Already on the site | Added here |
|---|---|---|
| F1 Screener | `/tools/company-screener` (up to 30 chosen companies), Terminal scanner | `/screener`: every US stock and ETF, saved screens |
| F2 Company pages | `/tools/company-financials`, `/tools/research-score`, Terminal `RISKS` (10-K diff) | Nothing: improve those pages next |
| F3 Earnings | Terminal `EARNINGS` | `/earnings`: public calendar and SEC results lookup |
| F4 Insiders and funds | Terminal `FILINGS` (links only) | `/insiders`: Form 4 trades. Terminal `INSIDERS`: market-wide purchases, clusters, 13F and alerts (docs/INSIDER-TRACKER.md) |
| F5 World Monitor | Terminal world desk | `/world`: public country map |
| F7 Paper trading | None | `/paper-trading`: closed trades export to the Journal's CSV import |
| F8 Learn paths | Lessons, quizzes, glossaries | `/learn/paths`: six courses, quiz, certificate, large text |
| F9 Tooltips | Glossaries | Lessons and FYNX Intelligence stories |
| F10 Retirement | Compound calculator | `/tools/retirement` |
| F15 Prop firm tracker | Rule files used by Accounts | `/prop-index` |
| F16 Overnight desk | Market hours | `/markets/overnight` |
| Report R7 | None | `/tools/cme-professional-checker` |
| F17 My FYNX | `/workspace` | Menu link only |

## Data
- `scanner.json`, `movers.json`, `earnings.json`, `policy.json` (terminal-data) and `countries.json` (world-data) were already published. No new Yahoo Finance use.
- `fundamentals.json`: new, from SEC XBRL frames, once a day, on its own `fundamentals-data` branch (`refresh-fundamentals.yml`). The Screener hides those filters until it exists.
- `?action=insiders&cik=` on `fn/research.js`: SEC Form 4, paced and cached with the existing SEC client.
- Saved screens, the practice account and course progress stay in the visitor's browser. Account sync is not connected.

## Needs an owner decision (paid, or needs credentials)
F6 "Why is it moving", F11 email and push alerts, F12 cited AI answers, F13 MCP connector, F14 broker import and AI trade review, licensed quotes (including overnight prices).

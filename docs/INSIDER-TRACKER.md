# Insider tracker

Terminal page `INSIDERS` (`INSIDERS CLF`, `INSIDERS CLUSTERS`, `INSIDERS FUNDS`, `INSIDERS ALERTS`), a panel for any desk, a section on stock pages and alerts in the existing bell.

| Part | File |
|---|---|
| Data job | `scripts/insider_tracker/job.py`, tests beside it |
| Schedule, weekdays 7:00 New York | `.github/workflows/refresh-insiders.yml`, publishes to the `insider-data` branch |
| Page, settings, alerts | `assets/js/terminal/insiders.js`, `assets/css/terminal-insiders.css` |
| Browser tests | `scripts/test-terminal-insiders.cjs` |

## Rules
- Form 4 code P only. Grants, gifts and option exercises are dropped. The SEC uses P for open-market **and** private purchases; the form does not separate them.
- One line per buyer, stock and day: WHO, TICKER, $, PRICE, FILING. No link, no line.
- Cluster: 3 or more different insiders in one stock within 30 days. Purchases under $1,000 (automatic monthly plans) do not count.
- The SEC sometimes posts a daily index late (Dec 7 to 11, 2026 appeared on Dec 14), so each run looks at 60 days of indexes and reads any it has not seen.
- 13F: Berkshire, Citadel and Duquesne are checked each run and downloaded only when a new quarter is filed.
- Each member chooses stocks, smallest purchase, clusters only or not. Saved in `notificationPreferences.insiderAlerts`. Alerts are created when their Terminal is open, at most 8 lines and one summary a day.

## Before it goes live
1. Add the repository secret `SEC_USER_AGENT`: a name and a contact email. The job stops without it.
2. Run the workflow once by hand. The first run reads two months of filings and can take one to two hours at the SEC's speed limit.
3. House reports are **off** until the repository variable `HOUSE_TRADES` is `on`. 5 U.S.C. 13107 makes it unlawful to use these reports for a commercial purpose, except by news and communications media for dissemination to the general public. Have a lawyer confirm how that applies to FYNX first.

## Open source used
edgartools 6.7.0 (MIT) reads the Form 4 table and maps CUSIPs. Two bots from Carm1ne6/quant-strategies (MIT) are vendored in `scripts/insider_tracker/vendor`; nothing else from that repository is used.

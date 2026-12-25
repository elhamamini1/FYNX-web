# Quant library in FYNX Terminal

Open `/terminal#qlib` or select **QLIB** beside **Strategy**. Type `QLIB pairs` to search. The desk editor also offers a Quant library panel. It holds 119 strategy guides from two collections. Only opening the library loads its reader, models, stylesheet and one language pack.

## Comparison and coverage

The reference is [awesome-astra-trading at 081fcf4](https://github.com/maxdeg0/awesome-astra-trading/tree/081fcf4bf0979dd0bc5545ea2c28581e76f8d699). Its runnable components are research examples. Its discussion of agents and broker connectivity is instructional.

| Reference | Existing Terminal | QLIB integration |
| --- | --- | --- |
| 44 strategy guides, seven market groups | BTEST supports custom rules and presets. OPTIM and the factor tools cover some of the same ideas. | Filter by topic, difficulty or model availability. Read the rationale, test rules, required data, failure modes, source citations and related guides. |
| 13 Python examples | BTEST simulates individual trading rules. OPTIM tests portfolio allocations. | Thirteen browser models and standalone Python downloads. Fourteen guides link to models because industry momentum and cross-sectional momentum share an implementation. |
| 100 prompts, five commands, seven research steps | Ask FYNX, strategy tools and journal | Edit a prompt, copy it, explicitly ask FYNX, or open ChatGPT. Try `/explain`, `/learn`, `/quiz`, `/backtest` or `/critique` with a topic. The ordinary `BACKTEST` command still opens BTEST. |
| Learning map, 30 days, glossary and reading lists | Existing public learning resources and quantitative tools | 34 reference pages, including 91 glossary terms, interviews, data sources, APIs, mathematics, machine learning, on-chain topics and asset pricing. The content picker covers English, Japanese and Simplified Chinese. Navigation and simulation controls remain in English. |
| Validation and guardrails | BTEST trial log, slippage and holdout analysis, MCVAR, calculators and journal | Local checklist with 25 items, risk and sizing lessons, desk rules template and a hypothetical position check. User-entered caps cover order size, planned risk, daily loss and drawdown. The pause control blocks this check only. |
| Model-specific setup, plugins and external formulas | FYNX assistant and existing tools | Links to the original setup notes, diagrams, formula lessons and external directories. No connected brokerage, credentials, automatic prompt submission, unattended tasks or orders. |

## Simulation assumptions

- Daily mode uses the existing Terminal bars service, filters out the current UTC date and intersects shared session dates. Missing or invalid series produce an error. Match trading calendars when choosing assets. The calendar model assumes a complete historical session calendar and drops the last month. Historical symbol selection can introduce survivorship bias.
- Decisions at close t fill at close t+1. Existing positions earn that day's return before the rebalance. Target changes pay one-way costs on turnover relative to drifted holdings. The session decomposition separately compares close-to-open and open-to-close returns with round-trip costs.
- Reports show gross and net performance, the chronological split, a fee-free benchmark and turnover. The default benchmark equally weights the chosen universe each session. Dual momentum and betting against beta use the first market. Cash yield, borrowing, financing and taxes are excluded. A short or leveraged portfolio can exhaust its capital. Extreme losses stop the simulation.
- Market runs use the existing membership allowance for backtests. The explicit practice setting uses the same seeded noise for the same asset count and calendar, with no market request. CSV identifies the source. Progress uses per-browser storage scoped to the guest or signed-in identity. The position form and draft prompts are ephemeral.
- Python downloads adapt the reference CLI. They include the shared helper, attribution and license. The lag was corrected to match the stated fill convention. Crypto annualization and calendar, overnight costs and month-turn timing were adjusted. The Python examples retain their own sample universes, weighting and reporting choices. Browser and Python output can differ.

## Maintenance

The check-in contains generated JSON. The website build requires no Python or remote content fetch. To refresh from a reviewed local clone at the pinned commit, install `markdown-it-py==3.0.0` in an isolated environment and run the following commands.

```sh
python3 scripts/import-terminal-quant.py /path/to/awesome-astra-trading
node --test scripts/test-terminal-quant-library.cjs
node scripts/test-terminal-strategy-lab.cjs
```

The importer reads pinned Git blobs, strips badges and promotion, and converts reference prose to a small set of document elements. The reader creates DOM nodes with text and safe links. Templates and prompt text are inert. The optional Python download loads separately. Review the code, text, links, license and release pins before changing the upstream revision.

The upstream [license](../assets/data/terminal-quant/LICENSE.txt) credits [RitOnchain](https://github.com/RitOnchain/awesome-claude-trading). The fork credits @MAXdeg0. Written material is adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and source code under MIT.

## 101 Quant Strategies collection

Source: [101-Quant-Strategies at 9dea928](https://github.com/ruuOnChain/101-Quant-Strategies/tree/9dea928b75759a6ef97dc8b2dbb75900a7b5be1f) by @RuuOnChain, MIT ([license](../assets/data/terminal-quant/LICENSE-quant101.txt)).

QLIB adds 75 of the 101 as guides with rules, failure modes, the author's test results, Python code and an install command pinned to that commit. Choose **101 Quant set** in the level filter to see only these. They are in English in every reading language and have no browser backtest. If `quant101.json` cannot load, the original 44 guides still open.

The other 26 were skipped because the Terminal already covers the same rule. Some differ in lookback, universe or an extra filter.

| # | Skipped strategy | Already covered by |
| ---: | --- | --- |
| 1 | Volatility-scaled time-series momentum | Time-series momentum (trend following) |
| 6 | Ten-month moving-average allocation | Trend-filter asset allocation (10-month SMA) |
| 15 | Twelve-minus-one momentum | Cross-sectional momentum |
| 16 | Residual momentum | Residual momentum |
| 17 | Sector rotation with an absolute filter | Industry / sector momentum |
| 18 | Country momentum | Cross-sectional momentum |
| 19 | Distance to the 52-week high | 52-week-high momentum |
| 21 | Dual momentum | Dual momentum |
| 23 | Betting against beta | Betting against beta |
| 27 | Two-day RSI pullback | BTEST, RSI(2) dip buying preset |
| 28 | Weekly cross-sectional reversal | Short-term reversal |
| 41 | Cointegrated country pairs | PAIRS, cointegration test |
| 43 | Eigenportfolio residual reversion | Statistical arbitrage with PCA |
| 57 | Volatility-managed equity | Volatility-managed portfolios |
| 58 | VIX curve carry | VIX futures basis |
| 66 | Cash-secured put writing | Volatility risk premium (put writing) |
| 74 | Turn of the month | Turn-of-the-month effect |
| 75 | Winter equities, summer bonds | Halloween effect (“Sell in May”) |
| 77 | Overnight hold | Overnight vs intraday returns |
| 83 | Inverse volatility | Risk parity |
| 84 | Equal risk contribution | OPTIM, same allocation method |
| 85 | Minimum variance with a cap | OPTIM, same allocation method |
| 86 | Hierarchical risk parity | OPTIM, same allocation method |
| 87 | Maximum diversification | OPTIM, same allocation method |
| 93 | Bitcoin trend | Crypto trend following |
| 94 | Cross-sectional coin momentum | Crypto factors (size, momentum) |

Guides show a **Code check** note where the pinned code differs from the author's written rules. These notes and the one-line summaries are FYNX text in the importer. Review them when changing the commit. The importer reads Git blobs and never runs upstream code.

```sh
python3 -I scripts/import-terminal-quant101.py /path/to/101-Quant-Strategies
node --test scripts/test-terminal-quant-library.cjs
```

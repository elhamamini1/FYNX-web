# Quant library in FYNX Terminal

Open `/terminal#qlib` or select **QLIB** beside **Strategy**. Type `QLIB pairs` to search. The desk editor also offers a Quant library panel. Only opening the library loads its reader, models, stylesheet and one language pack.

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

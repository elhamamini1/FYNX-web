"""One-off data import for the 101 Quant Strategies set in QLIB. Standard library only.
Reads committed blobs at PIN from a local clone. Never imports or runs upstream code.

    python3 -I scripts/import-terminal-quant101.py /path/to/101-Quant-Strategies
"""
import ast
import json
import re
import subprocess
import sys
from pathlib import Path

PIN = "9dea928b75759a6ef97dc8b2dbb75900a7b5be1f"
REPO = "https://github.com/ruuOnChain/101-Quant-Strategies"
OUT = Path(__file__).resolve().parents[1] / "assets/data/terminal-quant"

# Already in the Terminal. Upstream number -> the guide or tool that covers the same rule.
OVERLAP = {
    1: "strategies/multi-asset/time-series-momentum.md",
    6: "strategies/multi-asset/trend-filter-asset-allocation.md",
    15: "strategies/equities/cross-sectional-momentum.md",
    16: "strategies/equities/residual-momentum.md",
    17: "strategies/equities/industry-momentum.md",
    18: "strategies/equities/cross-sectional-momentum.md",
    19: "strategies/equities/52-week-high.md",
    21: "strategies/multi-asset/dual-momentum.md",
    23: "strategies/equities/betting-against-beta.md",
    27: "BTEST",
    28: "strategies/equities/short-term-reversal.md",
    41: "PAIRS",
    43: "strategies/equities/pca-statistical-arbitrage.md",
    57: "strategies/multi-asset/volatility-targeting.md",
    58: "strategies/options-volatility/vix-futures-basis.md",
    66: "strategies/options-volatility/volatility-risk-premium.md",
    74: "strategies/equities/turn-of-the-month.md",
    75: "strategies/multi-asset/halloween-sell-in-may.md",
    77: "strategies/equities/overnight-vs-intraday.md",
    83: "strategies/multi-asset/risk-parity.md",
    84: "OPTIM",
    85: "OPTIM",
    86: "OPTIM",
    87: "OPTIM",
    93: "strategies/crypto/crypto-trend-following.md",
    94: "strategies/crypto/crypto-cross-sectional-factors.md",
}

# Upstream family -> (QLIB topic folder, related guides already in the library).
FAMILY = {
    "trend": ("trend", ["multi-asset/time-series-momentum", "multi-asset/trend-filter-asset-allocation"]),
    "momentum": ("momentum", ["equities/cross-sectional-momentum", "equities/residual-momentum"]),
    "reversion": ("reversion", ["equities/short-term-reversal", "equities/pairs-trading"]),
    "statarb": ("statarb", ["equities/pairs-trading", "equities/pca-statistical-arbitrage"]),
    "rates": ("rates", ["currencies/fx-carry", "commodities/commodity-term-structure"]),
    "volatility": ("options-volatility", ["multi-asset/volatility-targeting", "options-volatility/vix-futures-basis"]),
    "options": ("options-volatility", ["options-volatility/volatility-risk-premium", "options-volatility/vix-futures-basis"]),
    "seasonality": ("seasonality", ["equities/turn-of-the-month", "multi-asset/halloween-sell-in-may"]),
    "allocation": ("allocation", ["multi-asset/risk-parity", "multi-asset/dual-momentum"]),
    "crypto": ("crypto", ["crypto/crypto-trend-following", "crypto/funding-rate-basis"]),
    "learning": ("learning", ["multi-asset/time-series-momentum", "multi-asset/volatility-targeting"]),
}

# One plain-English line per new strategy, written for FYNX.
IDEA = {
    2: "Ask four different trend speeds and size the position by how many agree.",
    3: "Follow the trend, but ease off when the move becomes stretched.",
    4: "Trade breakouts from four channel lengths instead of betting on one.",
    5: "Follow trends that travel in a straight line and discount the choppy ones.",
    7: "Use a buffer around the 200-day average so small crossings do not trigger trades.",
    8: "Fit a line through price and trade only when the slope is clear of the noise.",
    9: "Enter on a 100-day breakout and trail a stop behind the best price.",
    10: "Step out of an asset in stages as its drawdown deepens, then step back in.",
    11: "Estimate the hidden slope of price and size by how certain it is.",
    12: "Hold a full position only when a trend is still speeding up.",
    13: "React faster in volatile markets and slower in calm ones.",
    14: "Trust trends more when many markets are trending at once.",
    20: "Prefer winners that climbed in many small steps over those that jumped.",
    22: "Run classic momentum, but cut the size when the book itself turns volatile.",
    24: "Rotate toward the investment styles that have been leading.",
    25: "Rank stocks on months 12 to 7 and ignore the most recent half-year.",
    26: "Favour stocks that rank well over every lookback, not just one.",
    29: "Buy stocks that fell more than their own sector, sell those that rose more.",
    30: "Wait for price to climb back inside the lower band before buying the dip.",
    31: "Buy after closes near the low of the day, sell after closes near the high.",
    32: "Buy an index after three straight falls, sell on the first up day.",
    33: "Fade the week's move hardest where overnight and daytime traders disagree.",
    34: "Buy sectors that lagged sharply over two weeks, sell those that ran ahead.",
    35: "Fade weekly moves that came without unusual volume.",
    36: "Avoid stocks that behave like lottery tickets and own the dull ones.",
    37: "Take the other side of an outsized three-day move for one week.",
    38: "Buy the country markets that lagged for years, sell the long-term winners.",
    39: "Trade gold against silver when their price ratio is stretched.",
    40: "Find the stocks that moved most alike last year and trade the gaps.",
    42: "Trade small caps against large caps with a hedge ratio that adapts.",
    44: "Trade front-month oil against a 12-month oil fund when the gap is stretched.",
    45: "Trade high-yield bonds when they drift from what stocks and Treasuries imply.",
    46: "Lean against whichever US index has strayed from the group.",
    47: "Buy gold when it looks cheap against inflation-linked and nominal bonds.",
    48: "Hold the part of the Treasury curve that pays the most carry per unit of risk.",
    49: "Apply a four-speed trend vote to bond funds.",
    50: "Own more long bonds when the curve is steep and yields are high.",
    51: "Hold high-yield bonds while they beat Treasuries, otherwise hold Treasuries.",
    52: "Follow the trend in inflation expectations using two bond funds.",
    53: "Trade short and long bonds against the middle of the curve.",
    54: "Buy the country funds with the highest dividend yields, sell the lowest.",
    55: "Buy bonds when they are cheap and the trend has turned up.",
    56: "Rank bond funds by income earned per unit of volatility.",
    59: "Buy stocks when the VIX spikes far above its recent average.",
    60: "Own more stocks when options look expensive next to actual volatility.",
    61: "Size positions by downside swings only, not by all volatility.",
    62: "Hold the calmest sectors.",
    63: "Trade the breakout that follows an unusually quiet spell.",
    64: "Collect volatility carry in calm markets and switch to protection in stress.",
    65: "Cut exposure when assets start moving together.",
    67: "Own the index and sell a call above it for income.",
    68: "Sell options on both sides and buy cheaper ones further out to cap the loss.",
    69: "Sell put spreads only when options look expensive.",
    70: "Sell a put and a call, then hedge direction every day.",
    71: "Protect an index holding with a put, paid for by selling a call.",
    72: "Buy one put and sell two further out to profit from a small decline.",
    73: "Sell a put to pay for a call.",
    76: "Hold stocks for the session before an exchange holiday.",
    78: "Hold stocks during monthly option-expiry week.",
    79: "Buy stocks that tended to do well in the coming calendar month.",
    80: "Lean against the month's winner before large funds rebalance.",
    81: "Buy on Tuesday after a weak Monday.",
    82: "Hold long Treasuries for the last five sessions of the month.",
    88: "Balance risk across assets, but move those in a downtrend to cash.",
    89: "Build the portfolio with the mildest worst days.",
    90: "Keep the stronger half of assets, then mix them for the lowest risk.",
    91: "Optimise a portfolio while mostly distrusting your return forecasts.",
    92: "Hold coins that are cheap to finance and short those with crowded longs.",
    95: "Trade ETH against BTC when their price ratio is stretched.",
    96: "Buy coins that were dumped harder than the rest, hedged with the whole list.",
    97: "Follow crypto trends, but step aside when leveraged longs pay too much.",
    98: "Let a small regression learn how to weigh eight simple stock signals.",
    99: "Shift weight each month toward the trading rules that have been working.",
    100: "Estimate whether the market is calm or stressed and hold stocks accordingly.",
    101: "Combine four different approaches that tend to fail at different times.",
}

# Places where the pinned code does something the upstream description does not say.
CODE_NOTE = {
    26: "The code also skips the latest 10 sessions in every lookback.",
    30: "The default band is 1.75 standard deviations in the code, not 2.",
    34: "The code uses equal position sizes and demeans them. It does not size by risk.",
    35: "The code multiplies by 1.25 minus the volume percentile, not 1 minus. It also subtracts the group average and scales by volatility.",
    40: "The code also abandons a pair when the gap exceeds 6 standard deviations.",
    44: "The code also exits beyond 5 standard deviations.",
    45: "The code also exits beyond 5 standard deviations.",
    50: "The code doubles the distance from 50% in both directions, so a score of 25% means no position.",
    53: "Volatility direction is only a quarter of the signal. The rest trades against stretched moves in the barbell-bullet spread, which the description leaves out.",
    55: "The code adds a further 25% tilt toward the value signal, including when value and trend disagree.",
    59: "The code buys as soon as the VIX z-score passes 1.5. It has no check for a lower close.",
    62: "The code ranks sectors by beta plus stock-specific volatility. It does not compare volatility with a beta-implied level.",
    69: "The code sells spreads on twice the capital in notional, which the description leaves out.",
    96: "The default trigger is 1.5 standard deviations in the code, not 2.",
}

MARKETS = {
    "multi_asset": "Multi-asset ETFs", "core": "Core asset-class ETFs", "spy": "S&P 500 ETF", "index": "US index ETFs",
    "stocks": "Large US stocks", "sectors": "US sector ETFs", "countries": "Country ETFs", "styles": "Style ETFs",
    "gold_silver": "Gold and silver ETFs", "gold_tips": "Gold and bond ETFs", "oil": "Oil ETFs",
    "credit": "Credit, stock and Treasury ETFs", "treasuries": "Treasury ETFs", "bonds": "Bond ETFs",
    "tlt": "Long Treasury ETF", "inflation": "Inflation-linked and Treasury ETFs", "vix_etp": "VIX products",
    "stock_bond": "Stock and bond ETFs", "spy_ief": "Stock and bond ETFs",
    "crypto": "Crypto perpetuals", "btc_eth": "BTC and ETH",
}
ORIGIN = {"classic": "Classic", "adapted": "Adapted", "original": "Original design"}


def git(*args):
    return subprocess.check_output(["git", "-C", sys.argv[1], *args]).decode()


def read(name):
    return git("show", PIN + ":" + name)


def plain(s):
    return re.sub(r"\s+", " ", s.replace("`", "")).strip()


def sections(md):
    """Split a family page into (number, title, prose fields, table rows)."""
    for block in re.split(r'^<a id="s\d+"></a>\s*$', md, flags=re.M)[1:]:
        number, name = re.search(r"^## (\d{3}) (.+)$", block, re.M).groups()
        prose = dict(re.findall(r"^\*\*(Why it might work|Rules|How it fails)\.\*\* (.+)$", block, re.M))
        rows = dict(re.findall(r"^\| ([^|]+?) \| (.+) \|$", block, re.M))
        assert len(prose) == 3, name
        yield int(number), name.strip(), prose, rows


def build():
    files = git("ls-tree", "-r", "--name-only", PIN).splitlines()
    docs, seen = {}, set()
    for family, (folder, related) in FAMILY.items():
        for n, name, prose, rows in sections(read(f"docs/strategies/{family}.md")):
            seen.add(n)
            if n in OVERLAP:
                continue
            path = next(f for f in files if re.match(rf"src/quant101/strategies/{family}/s{n:03d}_\w+\.py$", f))
            code = read(path)
            ast.parse(code)  # syntax only, never executed
            origin = re.search(r"^Source: (\w+) \|", code, re.M)[1]
            slug = re.search(r"s\d{3}_(\w+)\.py$", path)[1]
            market, symbols = plain(rows["Universe"]).split(":", 1)
            helpers = plain(rows.get("Helper series", ""))
            rules = [["p", plain(prose["Rules"]).replace("MODEL-PRICED.", "").strip()]]
            if n in CODE_NOTE:
                rules.append(["blockquote", ["p", ["strong", "Code check. "], CODE_NOTE[n]]])
            setup = [["li", f"{MARKETS[market]}: {symbols.strip()}"]]
            if helpers:
                setup.append(["li", "Also needs: " + helpers])
            if "Defaults" in rows:
                setup.append(["li", "Defaults: " + plain(rows["Defaults"])])
            if family == "options":
                setup.append(["li", "Option prices come from a model based on the VIX, not from traded quotes."])
            verdict = plain(rows["Lab verdict"])
            tests = [["tr", ["td", "Simulated market with the effect added"], ["td", plain(rows["Lab, effect planted"])]],
                     ["tr", ["td", "Same market without the effect"], ["td", plain(rows["Lab, placebo"])]],
                     ["tr", ["td", "Simulation verdict"], ["td", verdict[0].upper() + verdict[1:]]]]
            real = next((v for k, v in rows.items() if k.startswith("Six-ETF check")), None)
            tests.append(["tr", ["td", "Six real ETFs, after costs"],
                          ["td", plain(real).replace("grade", "Grade", 1) if real else "Not tested by the author"]])
            source = re.sub(r"^(Well-known idea, own implementation|Published idea, changed as described in the rules)\. ", "",
                            plain(rows["Origin"]))
            if source.startswith("Designed for this repository"):
                source = "The author's own design. No published study is cited."
            docs[f"strategies/{folder}/{slug.replace('_', '-')}.md"] = {
                "title": name, "set": "quant101", "number": n, "origin": ORIGIN[origin],
                "markets": MARKETS[market], "idea": IDEA[n],
                "source": f"{REPO}/blob/{PIN}/{path}",
                "content": [
                    ["h2", "Why might it work?"], ["p", plain(prose["Why it might work"])],
                    ["h2", "The rules"], *rules,
                    ["h2", "Setup"], ["ul", *setup],
                    ["h2", "How it fails (read this twice)"], ["p", plain(prose["How it fails"])],
                    ["h2", "Author's test results"], ["table", ["tbody", *tests]],
                    ["p", "Published by the author and not independently verified by FYNX. The simulated effects are "
                          "deliberately strong, so those Sharpe ratios are not forecasts. None of the 37 strategies "
                          "the author ran on real prices passed the check for luck."],
                    ["h2", "Research source"], ["p", source],
                    ["h2", "Related strategies"], ["ul", *[["li", ["page", f"strategies/{r}.md", TITLES[r]]] for r in related]],
                    ["h2", "Run it in Python"],
                    ["pre", f"pip install git+{REPO}@{PIN}\nquant101 show {slug}\nquant101 run {slug} --source csv:my_data"],
                    ["h2", "Strategy code"], ["pre", code.strip()],
                ]}
    assert seen == set(range(1, 102))
    assert set(IDEA) == seen - set(OVERLAP) and set(CODE_NOTE) <= set(IDEA)
    assert len(docs) == 101 - len(OVERLAP)
    return docs


core = json.loads((OUT / "en.json").read_text(encoding="utf-8"))["docs"]
for target in OVERLAP.values():
    assert target in core or target in ("BTEST", "OPTIM", "PAIRS"), target
TITLES = {r: core[f"strategies/{r}.md"]["title"] for _, rel in FAMILY.values() for r in rel}


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


entries = []
for key, item in sorted(build().items(), key=lambda kv: kv[1]["number"]):
    assert key not in core, key
    meta = {k: v for k, v in item.items() if k != "content"}
    entries.append(dump(key) + ":" + dump(meta)[:-1] + ',"content":[\n' + ",\n".join(map(dump, item["content"])) + "\n]}")
overlap = dump({str(k): v for k, v in OVERLAP.items()})
(OUT / "quant101.json").write_text('{"overlap":' + overlap + ',\n"docs":{\n' + ",\n".join(entries) + "\n}}\n", encoding="utf-8")
(OUT / "LICENSE-quant101.txt").write_text(read("LICENSE"), encoding="utf-8")
print(len(entries), "strategies imported,", len(OVERLAP), "already covered")

"""Build the public fund screen from downloaded SEC archives, without third-party libraries.

python3 scripts/prepare-mutual-funds.py 2026q3_nport.zip investment-company-series-class-2026.csv 2026-06-01
N-PORT: https://www.sec.gov/data-research/sec-markets-data/form-n-port-data-sets
Tickers: https://www.sec.gov/data-research/sec-markets-data/investment-company-series-class-information
Pass the date on the SEC directory page, not the local download date.
"""
from argparse import ArgumentParser
from collections import defaultdict
from csv import DictReader, QUOTE_NONE
from datetime import datetime, date
from decimal import Decimal
from io import TextIOWrapper
import json
import re
from pathlib import Path
from zipfile import ZipFile


def filed_date(value):
    return datetime.strptime(value, "%d-%b-%Y").date().isoformat()


def reported_returns(row):
    monthly = [row["MONTHLY_TOTAL_RETURN" + i] for i in "123"]
    if not all(monthly):
        return None
    factor = Decimal(1)
    for r in monthly:
        if Decimal(r) < -100:
            return None
        factor *= 1 + Decimal(r) / 100
    return float(round((factor - 1) * 100, 2))


def net_sales(row):
    sales = [row["SALES_FLOW_MON" + i] for i in "123"]
    redemptions = [row["REDEMPTION_FLOW_MON" + i] for i in "123"]
    if not all(sales + redemptions) or any(Decimal(x) < 0 for x in sales + redemptions):
        return None
    return round(sum(map(Decimal, sales)) - sum(map(Decimal, redemptions)))


def prepare(archive, directory):
    def read(name):
        with archive.open(name + ".tsv") as raw:
            yield from DictReader(TextIOWrapper(raw, encoding="utf-8-sig"), delimiter="\t", quoting=QUOTE_NONE)

    # Restrict the screen to open-end series with a conventional mutual fund ticker.
    symbols = defaultdict(dict)
    for r in DictReader(directory):
        ticker = r["Class Ticker"].strip()
        if r["Entity Org Type"] == "30" and re.fullmatch("[A-Z]{4}X", ticker):
            if not re.search(r"\bETF\b", r["Class Name"], re.I):
                symbols[r["Series ID"]][r["Class ID"]] = ticker

    periods = {r["ACCESSION_NUMBER"]: (filed_date(r["REPORT_DATE"]), filed_date(r["FILING_DATE"]))
               for r in read("SUBMISSION") if r["IS_LAST_FILING"] != "Y"}
    registrants = {r["ACCESSION_NUMBER"]: int(r["CIK"]) for r in read("REGISTRANT")}
    returns = {(r["ACCESSION_NUMBER"], r["CLASS_ID"]): reported_returns(r)
               for r in read("MONTHLY_TOTAL_RETURN") if r["CLASS_ID"]}
    latest = {}
    for r in read("FUND_REPORTED_INFO"):
        series, key = r["SERIES_ID"], r["ACCESSION_NUMBER"]
        if series not in symbols or key not in periods or key not in registrants:
            continue
        assets = round(Decimal(r["NET_ASSETS"]))
        if assets <= 0:
            continue
        when = (*periods[key], key)
        if series in latest and latest[series][0] >= when:
            continue
        classes = {ticker: returns.get((key, cid)) for cid, ticker in symbols[series].items()}
        latest[series] = (when, [r["SERIES_NAME"].strip(), assets, net_sales(r),
                                 periods[key][0], registrants[key], key, classes])
    return sorted([v[1] for v in latest.values()], key=lambda r: (-r[1], r[0]))


def prepare_positions(archive, directory, period, directory_date, output):
    """Stream filings once. No individual identifier is guessed from an issuer name."""
    from collections import Counter
    from heapq import heappush, heapreplace
    from math import isfinite

    def rows(name):
        with archive.open(name + ".tsv") as raw:
            yield from DictReader(TextIOWrapper(raw, encoding="utf-8-sig"), delimiter="\t", quoting=QUOTE_NONE)

    # Match the series and the registrant. ETFs are identified at lookup time by
    # intersection with the current Nasdaq ETF feed. Remove ambiguous tickers.
    symbols = defaultdict(dict)
    count = Counter()
    for r in DictReader(directory):
        ticker = r["Class Ticker"].strip()
        if r["Entity Org Type"] != "30" or not re.fullmatch(r"[A-Z]{1,5}", ticker):
            continue
        identity = int(r["CIK Number"]), r["Series ID"]
        symbols[identity][r["Class ID"]] = ticker
        count[ticker] += 1

    periods = {r["ACCESSION_NUMBER"]: (filed_date(r["REPORT_DATE"]), filed_date(r["FILING_DATE"]))
               for r in rows("SUBMISSION") if r["IS_LAST_FILING"] != "Y"}
    registrants = {r["ACCESSION_NUMBER"]: int(r["CIK"]) for r in rows("REGISTRANT")}
    latest = {}
    for r in rows("FUND_REPORTED_INFO"):
        key = r["ACCESSION_NUMBER"]
        identity = registrants.get(key), r["SERIES_ID"]
        if identity not in symbols or key not in periods or not r["SERIES_NAME"].strip():
            continue
        end, filed = periods[key]
        assets = round(Decimal(r["NET_ASSETS"]))
        if assets <= 0 or end > filed:
            continue
        when = (end, filed, key)
        if identity not in latest or latest[identity][0] < when:
            latest[identity] = (when, r["SERIES_NAME"].strip(), assets, net_sales(r))
    returns = {(r["ACCESSION_NUMBER"], r["CLASS_ID"]): reported_returns(r)
               for r in rows("MONTHLY_TOTAL_RETURN") if r["CLASS_ID"]}
    listings = {}
    for identity, ((end, filed, key), name, assets, flows) in latest.items():
        classes = {t: returns.get((key, cid)) for cid, t in symbols[identity].items() if count[t] == 1}
        if classes:
            listings[key] = [identity[0], identity[1], name, end, filed, assets, flows, classes]
    if len(listings) < 4000:
        raise ValueError("Too few SEC funds matched. Retain the previous release.")

    # Maintain just the ten largest positive long positions per report in memory.
    # Values and percentages are taken as filed, including funds with leverage.
    holdings = defaultdict(list)
    total = Counter()
    for r in rows("FUND_REPORTED_HOLDING"):
        key = r["ACCESSION_NUMBER"]
        if key not in listings or r["PAYOFF_PROFILE"] != "Long" or not r["PERCENTAGE"]:
            continue
        label = r["ISSUER_TITLE"].strip()
        if label in ("", "N/A"):
            label = r["ISSUER_NAME"].strip()
        if not label or label == "N/A":
            continue
        weight = float(r["PERCENTAGE"])
        if not isfinite(weight) or weight <= 0:
            continue
        total[key] += 1
        item = (weight, r["HOLDING_ID"], label[:120])
        heap = holdings[key]
        if len(heap) < 10:
            heappush(heap, item)
        elif item > heap[0]:
            heapreplace(heap, item)
    if len(holdings) < 4000:
        raise ValueError("Too few matched holdings. Retain the previous release.")

    keep = {item[1] for heap in holdings.values() for item in heap}
    tickers = defaultdict(set)
    for r in rows("IDENTIFIERS"):
        hid, ticker = r["HOLDING_ID"], r["IDENTIFIER_TICKER"].strip()
        if hid in keep and re.fullmatch(r"[A-Z][A-Z0-9.-]{0,9}", ticker):
            tickers[hid].add(ticker)

    groups = defaultdict(dict)
    for key, heap in holdings.items():
        positions = [[name, round(pct, 8), next(iter(tickers[hid])) if len(tickers[hid]) == 1 else None]
                     for pct, hid, name in sorted(heap, reverse=True) if round(pct, 8) > 0]
        groups[key[-1]][key] = [total[key], positions]
    output.mkdir(parents=True, exist_ok=True)
    def save(file, data):
        snapshot = {"period": period, "directory": directory_date, **data}
        (output / file).write_text(json.dumps(snapshot, separators=(",", ":"), sort_keys=True, allow_nan=False) + "\n", encoding="utf-8")
    save("index.json", {"fields": ["cik", "series", "name", "reportDate", "filed", "assetsUSD", "netFlowsUSD", "classReturnsPct"], "reports": listings})
    for part, records in groups.items():
        save(part + ".json", {"fields": ["longCount", "positions[name,weightPct,ticker]"], "reports": records})
    print(f"Built {len(listings):,} filings with {len(holdings):,} sets of long holdings.")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("nport", type=Path)
    parser.add_argument("series", type=Path)
    parser.add_argument("directory_date", type=date.fromisoformat)
    parser.add_argument("--positions", action="store_true", help="Also build holdings and fund class data for the ETF and mutual fund views.")
    args = parser.parse_args()
    match = re.fullmatch(r"(\d{4})q([1-4])_nport.zip", args.nport.name, re.I)
    if not match or not re.fullmatch(r"investment-company-series-class-\d{4}.csv", args.series.name):
        parser.error("Use the original SEC filenames.")
    with ZipFile(args.nport) as archive, args.series.open(encoding="utf-8-sig", newline="") as directory:
        rows = prepare(archive, directory)
    if len(rows) < 4000:
        raise ValueError("Fewer than 4,000 matched series. Check the source files before replacing the snapshot.")
    snapshot = {"period": f"Q{match[2]} {match[1]}", "directory": args.directory_date.isoformat(),
                "fields": ["name", "assetsUSD", "threeMonthNetSalesUSD", "reportDate", "cik",
                           "accession", "classThreeMonthReturnsPct"], "rows": rows}
    path = Path(__file__).resolve().parents[1] / "assets/data/mutual-funds.json"
    if args.positions:
        with ZipFile(args.nport) as archive, args.series.open(encoding="utf-8-sig", newline="") as directory:
            prepare_positions(archive, directory, snapshot["period"], snapshot["directory"], path.parent / "fund-positions")
    path.write_text(json.dumps(snapshot, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    print(f"Prepared {len(rows):,} portfolios for {snapshot['period']}")


if __name__ == "__main__":
    main()

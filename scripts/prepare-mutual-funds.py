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


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("nport", type=Path)
    parser.add_argument("series", type=Path)
    parser.add_argument("directory_date", type=date.fromisoformat)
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
    path.write_text(json.dumps(snapshot, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    print(f"Prepared {len(rows):,} portfolios for {snapshot['period']}")


if __name__ == "__main__":
    main()

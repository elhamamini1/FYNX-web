"""Refresh assets/data/trade-flows.json from Census country/end-use workbooks.
Run python3 scripts/prepare-trade-flows.py [folder containing imports.xlsx and exports.xlsx].
No third-party packages required. Keep separate end-use classifications by direction.
"""
from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import sys
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET
from zipfile import ZipFile

BASE = "https://www.census.gov/foreign-trade/statistics/product/enduse"
OUTPUT = Path(__file__).resolve().parents[1] / "assets/data/trade-flows.json"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def rows(data):
    with ZipFile(BytesIO(data)) as book:
        strings = [" ".join("".join(si.itertext()).split())
                   for si in ET.fromstring(book.read("xl/sharedStrings.xml"))]
        for _, row in ET.iterparse(book.open("xl/worksheets/sheet1.xml")):
            if row.tag != NS + "row":
                continue
            cells = []
            for cell in row:
                value = cell.findtext(NS + "v")
                cells.append(strings[int(value)] if cell.get("t") == "s" else value)
            yield cells
            row.clear()


def snapshot(direction):
    source = f"{BASE}/{direction}/enduse_{direction}.xlsx"
    if len(sys.argv) > 1:
        data = (Path(sys.argv[1]) / (direction + ".xlsx")).read_bytes()
    else:
        request = Request(source, headers={"User-Agent": "FYNX/1.0 (+https://fynxnews.com/research/trade-flows)"})
        with urlopen(request, timeout=60) as download:
            data = download.read()
    records = rows(data)
    header = next(records)
    if header[:4] != ["CTY_CODE", "CTY_DESC", "END_USE", "COMM_DESC"]:
        raise ValueError(header)
    years = [2000 + int(re.fullmatch(r"value_(\d\d)", h)[1]) for h in header[-2:]]
    if years[1] != years[0] + 1:
        raise ValueError(years)
    partners, products, seen = {}, {}, set()
    for cells in records:
        code, name, end, desc = cells[:4]
        if (len(cells) != len(header) or not re.fullmatch(r"\d{4}", code)
                or not re.fullmatch(r"\d{5}", end) or (code, end) in seen):
            raise ValueError(cells)
        seen.add((code, end))
        prior, current = map(int, cells[-2:])
        product = products.setdefault(end, {"name": desc, "rows": []})
        if min(prior, current) < 0 or product["name"] != desc:
            raise ValueError(cells)
        if code == "0000":
            product["world"] = [prior, current]
        elif prior or current:
            if partners.setdefault(code, name) != name:
                raise ValueError(cells)
            product["rows"].append([code, prior, current])
    for code, product in products.items():
        if product["world"] != [sum(r[i] for r in product["rows"]) for i in (1, 2)]:
            raise ValueError(f"Partner total mismatch for {direction} end-use {code}")
    print(direction, years, len(partners), "partners,", len(products), "end uses,",
          sum(len(p["rows"]) for p in products.values()), "country-product pairs")
    return {"source": source, "sha256": sha256(data).hexdigest(), "years": years,
            "partners": partners, "products": products}


if __name__ == "__main__":
    report = {"snapshot": datetime.now(timezone.utc).date().isoformat(),
              "currency": "USD", "row": ["Census country code", "prior USD", "current USD"],
              "imports": snapshot("imports"), "exports": snapshot("exports")}
    if report["imports"]["years"] != report["exports"]["years"]:
        raise ValueError("Census workbooks cover different years")
    OUTPUT.write_text(json.dumps(report, separators=(",", ":")) + "\n", encoding="utf-8")

#!/usr/bin/env python3
"""FYNX insider tracker: new Form 4 purchases, House trade reports and three funds' 13F filings.

  python scripts/insider_tracker/job.py <output-dir> [previous-dir]

Writes insiders.json, funds.json and state.json. Two open-source projects do the reading:
  edgartools (MIT)         parses the Form 4 transaction table and maps CUSIPs to tickers
  quant-strategies (MIT)   two data bots, vendored: EDGAR daily index + paced, retried downloads; 13F holdings and changes

Rules
  - Form 4 / 4/A, transaction code P with shares acquired. Grants, gifts and option exercises carry other codes and are dropped.
    The SEC defines P as an "open market or private purchase"; the form does not separate the two.
  - One line per buyer, stock and day. Several fills on a day become one line at the average price.
  - No link, no line. No price, no line (Form 4). No exchange ticker, no line.
  - Cluster: 3 or more different buyers of one stock within 30 days. Owners who file a form together count as one buyer.
    Lines under $1,000 (automatic monthly plans) do not count towards a cluster.
  - House reports give a dollar range and no price, so the price stays empty. Nothing is estimated.

SEC_USER_AGENT ("Name email@domain") is required by the SEC and by this job. HOUSE_TRADES=on turns the House reports on.
"""
import datetime as dt
import importlib.util
import io
import json
import os
import re
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from zoneinfo import ZoneInfo

from lxml import etree

HERE = Path(__file__).resolve().parent
BOTS = HERE / "vendor" / "quant_strategies" / "bots"

WINDOW = 30            # days shown, and the cluster window
KEEP = 65              # days of purchases kept, so a cluster that spans two months stays whole
CLUSTER = 3            # different buyers
CLUSTER_MIN_USD = 1000
UA_RE = re.compile(r"^(?=.{8,200}$)[^\r\n]*\S\s+\(?[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\)?$")
FUNDS = [("Berkshire Hathaway", 1067983, "BERKSHIRE HATHAWAY"), ("Citadel Advisors", 1423053, "CITADEL ADVISORS"),
         ("Duquesne Family Office", 1536411, "DUQUESNE FAMILY OFFICE")]
HOUSE = "https://disclosures-clerk.house.gov/public_disc"
ARCHIVE = "https://www.sec.gov/Archives/"


def log(*a):
    print("[insiders]", *a, flush=True)


def load_bot(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), BOTS / name / "bot.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# ---------------------------------------------------------------- small helpers
def num(v):
    try:
        f = float(str(v).replace(",", "").replace("$", ""))
        return f if f == f and abs(f) != float("inf") else None
    except (TypeError, ValueError):
        return None


def iso(s):
    s = str(s or "").strip()
    m = re.match(r"(\d{4})-(\d\d)-(\d\d)", s)
    if not m:
        m2 = re.match(r"(\d{1,2})/(\d{1,2})/(\d{4})$", s)
        if not m2:
            return None
        s = f"{m2[3]}-{int(m2[1]):02d}-{int(m2[2]):02d}"
    try:
        return dt.date.fromisoformat(s[:10]).isoformat()
    except ValueError:
        return None


def ticker(raw):
    """Exchange ticker, or None for private funds and companies with no listing."""
    t = re.sub(r"^.*?(NYSE|NASDAQ|AMEX|OTC\w*)\s*[:\-]\s*", "", str(raw or "").upper().strip("()[] \"'"))
    if t in {"N/A", "N/A."}:
        return None
    t = re.split(r"[,;/\s]", t.strip("()[] \"'"))[0].replace("-", ".")
    return t if re.fullmatch(r"[A-Z]{1,5}(\.[A-Z]{1,2})?", t) and t not in {"NONE", "NA", "N.A", "NULL", "TBD", "XXXX"} else None


ORG = re.compile(r"\b(INC|CORP|CO|LLC|L\.?L\.?C|LP|L\.?P|LLP|LTD|PLC|TRUST|FUND|FUNDS|PARTNERS|CAPITAL|HOLDINGS?|GROUP|MANAGEMENT|ADVISORS?|"
                 r"INVESTMENTS?|BANK|FOUNDATION|VENTURES?|GMBH|S\.?A|N\.?V|B\.?V|AG|SE|ASSOCIATES|COMPANY|INSURANCE|EQUITY|ENTERPRISES|SPA|AB|MASTER)\b", re.I)
SUFFIX = {"JR", "SR", "II", "III", "IV", "V", "MD", "PHD"}


def person(name):
    """EDGAR stores people as LAST FIRST MIDDLE. Organisations keep their name as filed."""
    n = re.sub(r"\s+", " ", str(name or "").replace(",", " ")).strip()
    if not n or ORG.search(n):
        return n
    parts = n.split(" ")
    tail = []
    while len(parts) > 2 and parts[-1].strip(".").upper() in SUFFIX:
        tail.insert(0, parts.pop())
    if len(parts) < 2:
        return n
    lead = 2 if parts[0].upper() in {"VAN", "DE", "DI", "DA", "DEL", "LA", "LE", "VON", "MC", "ST", "EL", "BEN"} and len(parts) > 2 else 1
    out = parts[lead:] + parts[:lead] + tail
    keep = {"II", "III", "IV", "V"}
    return " ".join(w if w.upper() in keep else w.title() if w.isupper() and len(w) > 1 else w for w in out)


# ---------------------------------------------------------------- Form 4
def form4_rows(text):
    """Forms 4 and 4/A in one company.YYYYMMDD.idx file: [(accession, path, amended)], each filing once."""
    seen, out = set(), []
    for ln in text.splitlines():
        if len(ln) < 100 or ln[62:74].strip() not in ("4", "4/A"):
            continue
        m = re.search(r"(edgar/data/\d+/(\d{10}-\d{2}-\d{6})\.txt)", ln)
        if m and m[2] not in seen:
            seen.add(m[2])
            out.append((m[2], m[1], ln[62:74].strip() == "4/A"))
    return out


def parse_form4(text, accession, filed, amended=False):
    """Code P purchases in one Form 4, one line per trade date and ownership type. edgartools reads the transaction table."""
    from edgar.ownership.table_containers import NonDerivativeTable
    from edgar.xmltools import child_text, find_all_elements, find_element, xml_parser
    m = re.search(r"<ownershipDocument>.*?</ownershipDocument>", text, re.S)
    if not m or not re.search(r"<transactionCode>\s*P\s*</transactionCode>", m[0]):
        return []
    root = etree.fromstring(m[0].encode("utf-8"), parser=xml_parser())
    issuer, table = find_element(root, "issuer"), find_element(root, "nonDerivativeTable")
    if issuer is None or table is None:
        return []
    cik = int(child_text(issuer, "issuerCik") or 0)
    sym = ticker(child_text(issuer, "issuerTradingSymbol"))
    owners = []
    for o in find_all_elements(root, "reportingOwner"):
        oid, rel = find_element(o, "reportingOwnerId"), find_element(o, "reportingOwnerRelationship")
        yes = lambda k: rel is not None and (child_text(rel, k) or "").strip().lower() in ("1", "true")
        title = (child_text(rel, "officerTitle") or "").strip() if rel is not None else ""
        roles = [title or "Officer"] if yes("isOfficer") else []
        if yes("isDirector"):
            roles.append("Director")
        if yes("isTenPercentOwner"):
            roles.append("10% owner")
        owners.append((str(int(child_text(oid, "rptOwnerCik") or 0)), person(child_text(oid, "rptOwnerName")), ", ".join(roles) or "Other"))
    if not cik or not sym or not owners:
        return []
    tx = NonDerivativeTable.extract(table, form="4").transactions
    if tx.empty:
        return []
    plan = (child_text(root, "aff10b5One") or "").strip().lower() in ("1", "true")
    groups = {}
    for r in tx.data.to_dict("records"):
        shares, price, day = num(r.get("Shares")), num(r.get("Price")), iso(r.get("Date"))
        if str(r.get("Code")).strip() != "P" or str(r.get("AcquiredDisposed")).strip() != "A" or not shares or not price or shares <= 0 or price <= 0 or not day:
            continue
        g = groups.setdefault((day, str(r.get("DirectIndirect") or "D").strip() == "I"), [0.0, 0.0, 0])
        g[0] += shares
        g[1] += shares * price
        g[2] += 1
    url = f"{ARCHIVE}edgar/data/{cik}/{accession.replace('-', '')}/{accession}-index.htm"
    lead = owners[0]
    return [dict(id=f"{accession}:{day}:{'I' if ind else 'D'}", src="sec", who=lead[1][:80] + (f" +{len(owners) - 1}" if len(owners) > 1 else ""),
                 role=lead[2][:90], buyers=sorted({o[0] for o in owners}), ticker=sym, company=(child_text(issuer, "issuerName") or "").strip()[:90], cik=cik,
                 usd=round(usd, 2), price=round(usd / sh, 4), shares=round(sh, 3), date=day, filed=filed, lines=n, indirect=ind, plan=plan, amended=amended, url=url)
            for (day, ind), (sh, usd, n) in sorted(groups.items())]


def apply_amendments(trades):
    """A 4/A restates earlier lines: it replaces the same buyer's lines for that stock and trade date filed before it."""
    out = []
    for t in sorted(trades, key=lambda t: (t["filed"], t.get("amended", False), t["id"])):
        if t.get("amended"):
            out = [o for o in out if not (o["src"] == "sec" and o["cik"] == t["cik"] and o["date"] == t["date"] and o["id"].split(":")[0] != t["id"].split(":")[0]
                                          and set(o["buyers"]) & set(t["buyers"]))]
        out.append(t)
    return out


def buyers_count(rows):
    """Different buyers in these lines. Owners who ever file together (a fund and its manager) are one buyer."""
    parent = {}

    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            x = parent[x]
        return x
    for r in rows:
        for b in r["buyers"][1:]:
            parent[find(b)] = find(r["buyers"][0])
        find(r["buyers"][0])
    return len({find(b) for r in rows for b in r["buyers"]})


def clusters(trades, today):
    """For each stock: its most recent 30-day stretch with 3 or more different buyers, if the last purchase is within the window."""
    by = {}
    for t in trades:
        if t["src"] == "sec" and t["usd"] >= CLUSTER_MIN_USD and t["date"] <= t["filed"]:
            by.setdefault(t["cik"], []).append(t)
    out = []
    for rows in by.values():
        rows.sort(key=lambda t: t["date"])
        for end in sorted({t["date"] for t in rows}, reverse=True):
            e = dt.date.fromisoformat(end)
            if (today - e).days > WINDOW:
                break
            span = [t for t in rows if 0 <= (e - dt.date.fromisoformat(t["date"])).days < WINDOW]
            n = buyers_count(span)
            if n >= CLUSTER:
                out.append(dict(ticker=span[-1]["ticker"], company=span[-1]["company"], cik=span[-1]["cik"], buyers=n, usd=round(sum(t["usd"] for t in span), 2),
                                first=span[0]["date"], last=end, who=list(dict.fromkeys(t["who"] for t in sorted(span, key=lambda t: -t["usd"])))[:12], ids=[t["id"] for t in span]))
                break
    return sorted(out, key=lambda c: (-c["buyers"], -c["usd"]))


def read_form4(bot, state, today, first_days):
    """Every daily index of the last `first_days` days that has not been read yet. The SEC sometimes posts an index a week late, so
    all recent files are compared with the state, not only yesterday's."""
    done, trades, stats = state.setdefault("days", {}), [], dict(days=0, filings=0, unread=0)
    since = (today - dt.timedelta(days=first_days)).strftime("%Y%m%d")
    files = [(d, u) for d, u in bot.index_days(first_days) if d >= since]
    if not files:
        raise RuntimeError("SEC daily index could not be read")
    for day, url in sorted(files):
        old = done.get(day)
        if old and not old["unread"]:
            continue
        rows = form4_rows(bot.paced_get(url, ttl_hours=1))
        if old:
            again = set(old["unread"])
            rows = [r for r in rows if r[0] in again]
        filed = f"{day[:4]}-{day[4:6]}-{day[6:]}"

        def one(row):
            try:
                return row[0], parse_form4(bot.paced_get(ARCHIVE + row[1], ttl_hours=0), row[0], filed, row[2])
            except Exception as e:  # one unreadable filing must not hide the rest; it is retried on the next run
                return row[0], e
        unread = []
        with ThreadPoolExecutor(6) as ex:
            for acc, res in ex.map(one, rows):
                if isinstance(res, Exception):
                    unread.append(acc)
                else:
                    trades += res
        if rows and len(unread) > max(20, len(rows) // 2):
            raise RuntimeError(f"SEC refused most filings of {day} ({len(unread)} of {len(rows)}); stopping so nothing partial is published")
        done[day] = dict(forms=len(rows) if not old else old["forms"], unread=unread)
        stats["days"] += 1
        stats["filings"] += len(rows)
        log(day, f"{len(rows)} Form 4 filings, {len(unread)} unread")
    for d in [d for d in done if d < (today - dt.timedelta(days=KEEP)).strftime("%Y%m%d")]:
        del done[d]
    stats["unread"] = sum(len(v["unread"]) for v in done.values())
    return trades, stats, max(done)


# ---------------------------------------------------------------- House periodic transaction reports
ANCHOR = re.compile(r"\b(P|S|E)\s*(?:\(partial\))?\s+(\d{2}/\d{2}/\d{4})\s+(\d{2}/\d{2}/\d{4})\s+\$([\d,]+)\s*(?:-\s*(?:Spouse/DC\s*)?\$([\d,]+))?")
ASSET = re.compile(r"\(([A-Z]{1,5}(?:[.\-][A-Z]{1,2})?)\)\s*\[([A-Z0-9]{2})\]")
# The form's small-caps labels lose their letters in the PDF text ("F����� S�����: New"), so the label is matched by its shape.
STATUS = re.compile(r"F[^\n:]{0,16}S[^\n:]{0,12}:\s*(New|Amended|Deleted)", re.I)


def parse_ptr(text):
    """Stock purchases in one electronic report's text. Returns (rows, unread). A line that does not parse cleanly is counted, never guessed."""
    text = text.replace("\x00", "\ufffd").replace("\u2013", "-").replace("\xa0", " ")
    rows, unread, marks = [], 0, list(ANCHOR.finditer(text))
    for i, a in enumerate(marks):
        # The asset is printed between the previous transaction's amount and this transaction's type.
        before = text[marks[i - 1].end() if i else 0:a.start()]
        after = text[a.end():marks[i + 1].start() if i + 1 < len(marks) else len(text)]
        if a[1] != "P":
            continue
        tail = re.search(r"\[([A-Z0-9]{2})\]\s*$", before)
        asset = [x for x in ASSET.finditer(before) if x.end() >= len(before.rstrip())]
        if not asset:
            # No ticker (a Treasury bill, a private fund) is a normal line that is out of scope. No asset code at all means a layout we cannot read.
            unread += 0 if tail else 1
            continue
        sym, kind = ticker(asset[-1][1]), asset[-1][2]
        if kind != "ST":
            continue
        status, low, high, day = STATUS.search(after), num(a[4]), num(a[5]), iso(a[2])
        if not sym or low is None or not day:
            unread += 1
            continue
        # A withdrawn line, or dividends reinvested automatically, is not a decision to buy.
        if (status and status[1].lower() == "deleted") or re.search(r"reinvest", after, re.I):
            continue
        name = re.split(r":[^\n]*\n|\$200\?", before)[-1]
        name = re.sub(r"\s+", " ", name[:name.rfind("(")]).strip()
        rows.append(dict(ticker=sym, company=re.sub(r"^(SP|JT|DC)\s+", "", name)[-90:], owner={"SP": "Spouse", "JT": "Joint", "DC": "Child"}.get(name.split(" ")[0]),
                         date=day, usdMin=low, usdMax=high))
    return rows, unread


def house_index(xml, year):
    out = []
    for m in etree.fromstring(xml).iter("Member"):
        g = lambda k: (m.findtext(k) or "").strip()
        if g("FilingType") == "P" and g("DocID").isdigit() and iso(g("FilingDate")):
            who = " ".join(x for x in (g("First"), g("Last"), g("Suffix")) if x)
            out.append(dict(doc=g("DocID"), who=f"Rep. {who}", seat=g("StateDst"), filed=iso(g("FilingDate")), url=f"{HOUSE}/ptr-pdfs/{year}/{g('DocID')}.pdf"))
    return out


def read_house(get, state, today, first_days):
    from pypdf import PdfReader
    done, trades = state.setdefault("house", {}), []
    stats = dict(enabled=True, reports=0, scanned=0, unread=0)
    since = (today - dt.timedelta(days=first_days)).isoformat()
    years = {today.year, (today - dt.timedelta(days=first_days)).year}
    for year in sorted(years):
        try:
            z = zipfile.ZipFile(io.BytesIO(get(f"{HOUSE}/financial-pdfs/{year}FD.zip", binary=True, ttl_hours=1, sleep=1.0)))
            index = house_index(z.read(f"{year}FD.xml"), year)
        except FileNotFoundError:
            if year == today.year and today.month == 1:
                continue  # the new year's file appears a few days into January
            raise
        for f in index:
            if f["filed"] < since or f["doc"] in done:
                continue
            text = "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(get(f["url"], binary=True, ttl_hours=0, sleep=1.0))).pages)
            if len(text.strip()) < 200:
                done[f["doc"]] = dict(filed=f["filed"], scanned=True)  # paper report, scanned as a picture
                continue
            rows, bad = parse_ptr(text)
            done[f["doc"]] = dict(filed=f["filed"], unread=bad)
            stats["reports"] += 1
            for i, r in enumerate(rows):
                trades.append(dict(id=f"H{f['doc']}:{i}", src="house", who=f["who"] + (f" ({f['seat']})" if f["seat"] else ""), role="House member" + (f", {r['owner'].lower()} account" if r["owner"] else ""),
                                   ticker=r["ticker"], company=r["company"], usdMin=r["usdMin"], usdMax=r["usdMax"], price=None, date=r["date"], filed=f["filed"], url=f["url"]))
    for d in [d for d, v in done.items() if v["filed"] < (today - dt.timedelta(days=KEEP)).isoformat()]:
        del done[d]
    recent = [v for v in done.values() if v["filed"] >= (today - dt.timedelta(days=WINDOW)).isoformat()]
    stats["scanned"], stats["unread"] = sum(1 for v in recent if v.get("scanned")), sum(v.get("unread", 0) for v in recent)
    return trades, stats


# ---------------------------------------------------------------- 13F, three funds
def read_funds(bot, prev):
    """Each run asks EDGAR whether a fund has a newer 13F-HR. Holdings are downloaded only when it does: once a quarter."""
    from edgar.reference import cusip_ticker_mapping
    old = {f["cik"]: f for f in (prev or {}).get("funds", [])}
    out, symbols = [], None
    for label, cik, expect in FUNDS:
        try:
            cur, before = bot.latest_filings(cik, expect)
            if old.get(cik, {}).get("accession") == cur["acc"]:
                out.append(old[cik])
                continue
            now, then = bot.holdings(cik, cur), bot.holdings(cik, before)
            m = bot.compare(now, then)
            if symbols is None:
                table = cusip_ticker_mapping()
                symbols = table["Ticker"] if hasattr(table, "columns") else table
            total = float(m["value"].sum())

            def rows(frame, n):
                got = []
                for r in frame.head(n).to_dict("records"):
                    try:
                        t = symbols.get(r["cusip"])
                        t = ticker(t if isinstance(t, str) else t.iloc[0] if t is not None and len(t) else None)
                    except Exception:
                        t = None
                    chg = r["chg_pct"]
                    got.append(dict(ticker=t, name=str(r["name"])[:60], value=round(r["value"]), was=round(r["value_p"]), shares=round(r["shares"]), sharesWas=round(r["shares_p"]),
                                    change=round(chg, 1) if chg == chg else None, weight=round(r["value"] / total * 100, 2) if total else None, traded=round(r["trade"])))
                return got
            held = m[m.kind == "hold"]
            acc = cur["acc"]
            out.append(dict(name=label, filer=cur["name"], cik=cik, accession=acc, period=cur["period"], priorPeriod=before["period"], filed=cur["filed"],
                            url=f"{ARCHIVE}edgar/data/{cik}/{acc.replace('-', '')}/{acc}-index.htm", value=round(total), valueWas=round(float(m["value_p"].sum())), positions=int((m.shares > 0).sum()),
                            top=rows(m.sort_values("value", ascending=False), 15), new=rows(m[m.kind == "NEW"].sort_values("value", ascending=False), 15),
                            added=rows(held[held.trade > 0].sort_values("trade", ascending=False), 15), cut=rows(held[held.trade < 0].sort_values("trade"), 15),
                            exited=rows(m[m.kind == "EXIT"].sort_values("value_p", ascending=False), 15)))
            log("13F", label, cur["period"], f"{out[-1]['positions']} positions")
        except Exception as e:
            log("13F", label, "not refreshed:", e)
            if cik in old:
                out.append(old[cik])
    return out


# ---------------------------------------------------------------- output
def merge(prev, new, run, today):
    """Earlier lines keep the time they were first published, which is what the Terminal alerts on."""
    keep = (today - dt.timedelta(days=KEEP)).isoformat()
    have = {t["id"]: t for t in prev}
    for t in new:
        if not re.match(r"https://(www\.sec\.gov|disclosures-clerk\.house\.gov)/", t.get("url") or ""):
            continue  # no link, no line
        have[t["id"]] = {**t, "added": have.get(t["id"], {}).get("added", run)}
    return [t for t in apply_amendments(have.values()) if t["filed"] >= keep]


def build(prev_dir, today, run, ua, house_on):
    read = lambda n: json.loads((prev_dir / n).read_text()) if prev_dir and (prev_dir / n).is_file() else {}
    prev, state = read("insiders.json"), read("state.json")
    os.environ["SEC_USER_AGENT"] = ua
    buys, funds13f = load_bot("insider-buys"), load_bot("sec-13f-tracker")
    from _common import http_get
    first = WINDOW * 2  # a cluster can reach back 30 days before the first line shown
    trades, stats, asof = read_form4(buys, state, today, first)
    house = dict(enabled=False)
    if house_on:
        try:
            more, house = read_house(http_get, state, today, first)
            trades += more
        except Exception as e:
            log("House reports not refreshed:", e)
            house = {**prev.get("house", {}), "enabled": True, "stale": True}
    earlier = [t for t in prev.get("trades", []) if house_on or t["src"] != "house"]
    rows = sorted(merge(earlier, trades, run, today), key=lambda t: (t["filed"], t["date"], t.get("usd") or t.get("usdMin") or 0), reverse=True)
    insiders = dict(version=1, generatedAt=run, asOf=f"{asof[:4]}-{asof[4:6]}-{asof[6:]}", window=WINDOW, clusterSize=CLUSTER, clusterMinUsd=CLUSTER_MIN_USD, trades=rows, clusters=clusters(rows, today),
                    sec=stats, house=house, source="SEC EDGAR Form 4" + (" and House Clerk periodic transaction reports" if house_on else ""))
    funds = dict(version=1, generatedAt=run, funds=read_funds(funds13f, read("funds.json")), source="SEC EDGAR Form 13F-HR")
    return insiders, funds, state


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    ua = os.environ.get("SEC_USER_AGENT", "").strip()
    if not UA_RE.match(ua) or "example." in ua:
        sys.exit('SEC_USER_AGENT must be a name and a contact email, for example "Your Company you@yourcompany.com". The SEC asks for it; none is made up here.')
    out, prev = Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None
    now = dt.datetime.now(dt.timezone.utc)
    insiders, funds, state = build(prev, now.astimezone(ZoneInfo("America/New_York")).date(), now.strftime("%Y-%m-%dT%H:%M:%SZ"), ua, os.environ.get("HOUSE_TRADES", "").lower() == "on")
    out.mkdir(parents=True, exist_ok=True)
    for name, data in (("insiders.json", insiders), ("funds.json", funds), ("state.json", state)):
        (out / name).write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")
    log(f"{len(insiders['trades'])} purchases kept, {len(insiders['clusters'])} clusters, {len(funds['funds'])} funds")


if __name__ == "__main__":
    main()

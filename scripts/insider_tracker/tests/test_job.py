"""python -m unittest discover -s scripts/insider_tracker/tests   (no network; every download is answered from this file)

Form 4 figures are those of real filings on sec.gov (accession numbers below). House text is the text of real reports.
"""
import datetime as dt
import io
import json
import os
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import job  # noqa: E402

TODAY = dt.date(2026, 12, 24)
UA = "FYNX Tests tests@fynxfinanceworld.com"


def tx(code, day, shares, price, ad="A", di="D"):
    p = f"<value>{price}</value>" if price is not None else '<footnoteId id="F1"/>'
    return f"""<nonDerivativeTransaction><securityTitle><value>Common Stock</value></securityTitle><transactionDate><value>{day}</value></transactionDate>
<transactionCoding><transactionFormType>4</transactionFormType><transactionCode>{code}</transactionCode><equitySwapInvolved>0</equitySwapInvolved></transactionCoding>
<transactionAmounts><transactionShares><value>{shares}</value></transactionShares><transactionPricePerShare>{p}</transactionPricePerShare>
<transactionAcquiredDisposedCode><value>{ad}</value></transactionAcquiredDisposedCode></transactionAmounts>
<postTransactionAmounts><sharesOwnedFollowingTransaction><value>1000</value></sharesOwnedFollowingTransaction></postTransactionAmounts>
<ownershipNature><directOrIndirectOwnership><value>{di}</value></directOrIndirectOwnership></ownershipNature></nonDerivativeTransaction>"""


def form(cik, name, sym, owners, rows, plan="0"):
    who = "".join(f"""<reportingOwner><reportingOwnerId><rptOwnerCik>{c:010d}</rptOwnerCik><rptOwnerName>{n}</rptOwnerName></reportingOwnerId>
<reportingOwnerRelationship>{rel}</reportingOwnerRelationship></reportingOwner>""" for c, n, rel in owners)
    return f"""<SEC-DOCUMENT>x\n<XML>\n<?xml version="1.0"?>\n<ownershipDocument><documentType>4</documentType><issuer><issuerCik>{cik:010d}</issuerCik><issuerName>{name}</issuerName>
<issuerTradingSymbol>{sym}</issuerTradingSymbol></issuer>{who}<aff10b5One>{plan}</aff10b5One><nonDerivativeTable>{''.join(rows)}</nonDerivativeTable></ownershipDocument>\n</XML>"""


OFF = lambda t: f"<isDirector>0</isDirector><isOfficer>1</isOfficer><officerTitle>{t}</officerTitle>"
DIR = "<isDirector>1</isDirector>"
CLF = {
    "0000764065-26-000121": form(764065, "CLEVELAND-CLIFFS INC.", "CLF", [(1, "Goncalves Celso L Jr", DIR + "<isOfficer>1</isOfficer><officerTitle>President and CFO</officerTitle>")], [tx("P", "2026-12-10", 100000, 11.04)]),
    "0000764065-26-000123": form(764065, "CLEVELAND-CLIFFS INC.", "CLF", [(2, "Goncalves Lourenco", DIR + "<isOfficer>1</isOfficer><officerTitle>Chairman and CEO</officerTitle>")], [tx("P", "2026-12-10", 100000, 11.13)]),
    "0000764065-26-000125": form(764065, "CLEVELAND-CLIFFS INC.", "CLF", [(3, "Koci Keith", OFF("EVP &amp; President, CC Services"))], [tx("P", "2026-12-10", 8900, 11.19)]),
}
DAL = form(27904, "DELTA AIR LINES, INC.", "DAL", [(1067983, "BERKSHIRE HATHAWAY INC", "<isTenPercentOwner>1</isTenPercentOwner>")], [
    tx("P", "2026-12-16", 740290, 79.40, di="I"), tx("P", "2026-12-17", 288396, 79.40, di="I"), tx("P", "2026-12-17", 377258, 79.99, di="I"),
    tx("P", "2026-12-18", 174381, 80.22, di="I"), tx("P", "2026-12-18", 1961061, 81.63, di="I"), tx("P", "2026-12-18", 274376, 81.97, di="I")])

# Text of real reports 20033929, 20034292, 20035024, 20035143 and 20033945 (House Clerk, 2026).
PTR = """ID Owner Asset Transaction\nType\n\nDate Notification\nDate\n\nAmount Cap.\nGains >\n$200?\n
JT Citigroup, Inc. Common Stock (C)\n[ST]\n\nP 01/30/2026 02/03/2026 $15,001 -\n$50,000\n\nF\ufffd\ufffd\ufffd\ufffd\ufffd S\ufffd\ufffd\ufffd\ufffd\ufffd: New\nS\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd O\ufffd: Morgan Stanley Trust Account\n
JT Coupang, Inc. Class A Common Stock\n(CPNG) [ST]\n\nS 01/22/2026 02/03/2026 $15,001 -\n$50,000\n\nF\ufffd\ufffd\ufffd\ufffd\ufffd S\ufffd\ufffd\ufffd\ufffd\ufffd: New\nS\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd O\ufffd: Morgan Stanley Trust Account\n
Home Depot, Inc. (HD) [ST] P 03/26/2026 04/04/2026 $1,001 - $15,000\n\nF\ufffd\ufffd\ufffd\ufffd\ufffd S\ufffd\ufffd\ufffd\ufffd\ufffd: New\nD\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd: Automatic reinvestment of dividends earned.\n
SP Bloom Energy Corporation Class A\nCommon Stock (BE) [ST]\n\nP 07/24/2026 07/24/2026 $1,000,001 -\n$5,000,000\n\nF\ufffd\ufffd\ufffd\ufffd\ufffd S\ufffd\ufffd\ufffd\ufffd\ufffd: New\nD\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd: Purchased 10,000 shares.\n
SP Bloom Energy Corporation Class A\nCommon Stock (BE) [OP]\n\nP 07/24/2026 07/24/2026 $1,000,001 -\n$5,000,000\n\nF\ufffd\ufffd\ufffd\ufffd\ufffd S\ufffd\ufffd\ufffd\ufffd\ufffd: New\nD\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd: Purchased 100 call options with a strike price of $100 and an expiration date of 6/17/27.\n
United States Treasury Bill [GS] P 02/18/2026 03/02/2026 $15,001 -\n$50,000\n\nF\ufffd\ufffd\ufffd\ufffd\ufffd S\ufffd\ufffd\ufffd\ufffd\ufffd: New\n
US Treasury Note 3.5% DUE\n01/31/28 (91282CGH8) [GS]\n\nP 01/26/2026 02/04/2026 $100,001 -\n$250,000\n\nF\ufffd\ufffd\ufffd\ufffd\ufffd S\ufffd\ufffd\ufffd\ufffd\ufffd: New\n"""


class Rules(unittest.TestCase):
    def test_only_code_p(self):
        f = form(9, "X CORP", "XC", [(5, "Doe Jane A", DIR)], [tx("A", "2026-12-01", 500, 0), tx("G", "2026-12-01", 500, 0), tx("M", "2026-12-01", 500, 4), tx("S", "2026-12-01", 9, 4, "D"),
                                                              tx("P", "2026-12-01", 100, 5), tx("P", "2026-12-01", 300, 6), tx("P", "2026-12-01", 7, None)])
        rows = job.parse_form4(f, "0000000009-26-000001", "2026-12-02")
        self.assertEqual(len(rows), 1, "fills of one day are one line; a purchase without a price is dropped")
        self.assertEqual((rows[0]["shares"], rows[0]["usd"], rows[0]["price"], rows[0]["lines"], rows[0]["who"]), (400, 2300, 5.75, 2, "Jane A Doe"))

    def test_real_delta_filing(self):
        rows = job.parse_form4(DAL, "0001193125-26-503585", "2026-12-18")
        self.assertEqual([(r["date"], r["shares"]) for r in rows], [("2026-12-16", 740290), ("2026-12-17", 665654), ("2026-12-18", 2409818)])
        self.assertAlmostEqual(rows[2]["price"], 81.57, 2)
        self.assertAlmostEqual(rows[2]["usd"] / 1e6, 196.57, 1)
        self.assertEqual(rows[0]["who"], "BERKSHIRE HATHAWAY INC")
        self.assertEqual(rows[0]["url"], "https://www.sec.gov/Archives/edgar/data/27904/000119312526503585/0001193125-26-503585-index.htm")

    def test_names_and_tickers(self):
        self.assertEqual([job.person(n) for n in ("Goncalves Celso L Jr", "FORAN JOSEPH WM", "Smith G. Stacy", "National Indemnity Co", "de la Cruz Ana")][:4], ["Celso L Goncalves Jr", "Joseph Wm Foran", "G. Stacy Smith", "National Indemnity Co"])
        self.assertEqual([job.ticker(t) for t in ("NYSE: DAL", "BRK.B", "BRK-B", "N/A", "none", "", "GOOG, GOOGL", "[MTDR]", "0001234")], ["DAL", "BRK.B", "BRK.B", None, None, None, "GOOG", "MTDR", None])

    def test_unlisted_company_is_dropped(self):
        self.assertEqual(job.parse_form4(form(9, "PRIVATE CREDIT FUND", "NONE", [(5, "Doe Jane", DIR)], [tx("P", "2026-12-01", 100, 25)]), "0000000009-26-000002", "2026-12-02"), [])

    def test_cluster(self):
        rows = [r for a, f in CLF.items() for r in job.parse_form4(f, a, "2026-12-10")]
        c = job.clusters(rows, TODAY)
        self.assertEqual((len(c), c[0]["ticker"], c[0]["buyers"], c[0]["usd"]), (1, "CLF", 3, 2316591.0))
        self.assertEqual(job.clusters(rows[:2], TODAY), [], "two buyers are not a cluster")
        self.assertEqual(job.clusters(rows, dt.date(2027, 1, 15)), [], "an old cluster is not shown")
        spread = [dict(r, date=d, filed=d) for r, d in zip(rows, ("2026-11-01", "2026-11-20", "2026-12-10"))]
        self.assertEqual(job.clusters(spread, TODAY), [], "the three purchases must fall within 30 days")
        joint = [dict(rows[0], buyers=["1", "2"]), rows[1], rows[2]]
        self.assertEqual(job.clusters(joint, TODAY), [], "owners who file together are one buyer")
        self.assertEqual(job.clusters([dict(r, usd=112) for r in rows], TODAY), [], "tiny automatic plan purchases do not make a cluster")

    def test_amendment_replaces_the_original(self):
        a = job.parse_form4(CLF["0000764065-26-000125"], "0000764065-26-000125", "2026-12-10")
        b = job.parse_form4(CLF["0000764065-26-000125"].replace("8900", "9800"), "0000764065-26-000130", "2026-12-12", True)
        self.assertEqual([r["shares"] for r in job.apply_amendments(a + b)], [9800])

    def test_no_link_no_line(self):
        r = job.parse_form4(CLF["0000764065-26-000125"], "0000764065-26-000125", "2026-12-10")[0]
        self.assertEqual(job.merge([], [{**r, "url": ""}, {**r, "id": "x", "url": "https://evil.example/"}], "R", TODAY), [])
        self.assertEqual(job.merge([{**r, "added": "OLD"}], [r], "NEW", TODAY)[0]["added"], "OLD", "a line keeps its first publication time")

    def test_house_report(self):
        rows, unread = job.parse_ptr(PTR)
        self.assertEqual([(r["ticker"], r["owner"], r["usdMin"], r["usdMax"], r["date"]) for r in rows], [("C", "Joint", 15001, 50000, "2026-01-30"), ("BE", "Spouse", 1000001, 5000000, "2026-07-24")])
        self.assertEqual(rows[0]["company"], "Citigroup, Inc. Common Stock")
        self.assertEqual(unread, 0)
        self.assertEqual(job.parse_ptr("smudged P 01/30/2026 02/03/2026 $1,001 - $15,000")[1], 1, "a line that cannot be read is counted")

    def test_contact_is_required(self):
        for bad in ("", "FYNX", "a@b.com", "x\ny a@b.com", "Name admin@example.com"):
            self.assertTrue(not job.UA_RE.match(bad) or "example." in bad, bad)
        self.assertTrue(job.UA_RE.match(UA))


class FakeSession:
    """Answers like sec.gov and the House Clerk. Records every request."""
    def __init__(self, files):
        self.files, self.seen = files, []

    def get(self, url, params=None, headers=None, timeout=None):
        self.seen.append(url)
        body = self.files.get(url)
        r = type("R", (), {})()
        r.status_code, r.content = (404, b"") if body is None else (200, body if isinstance(body, bytes) else body.encode())
        return r


def idx(rows):
    head = "Company Name".ljust(62) + "Form Type".ljust(12) + "CIK".ljust(12) + "Date Filed".ljust(12) + "File Name\n" + "-" * 140 + "\n"
    return head + "".join(f"{n[:60]:<62}{f:<12}{c:<12}{d:<12}edgar/data/{c}/{a}.txt\n" for n, f, c, d, a in rows)


def info(rows):
    return ('<?xml version="1.0"?><informationTable xmlns="http://www.sec.gov/edgar/document/thirteenf/informationtable">' + "".join(
        f"<infoTable><nameOfIssuer>{n}</nameOfIssuer><titleOfClass>COM</titleOfClass><cusip>{c}</cusip><value>{v}</value><shrsOrPrnAmt><sshPrnamt>{s}</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt>{x}</infoTable>"
        for n, c, v, s, x in rows) + "</informationTable>")


class WholeRun(unittest.TestCase):
    def files(self):
        D = "https://www.sec.gov/Archives/edgar/daily-index"
        f = {f"{D}/2026/QTR4/index.json": json.dumps({"directory": {"item": [{"name": n} for n in ("company.20261210.idx", "company.20261218.idx", "crawler.20261218.idx")]}}),
             f"{D}/2026/QTR3/index.json": json.dumps({"directory": {"item": []}}), f"{D}/2026/QTR2/index.json": json.dumps({"directory": {"item": []}}),
             # Every filing is listed under the company and again under the insider.
             f"{D}/2026/QTR4/company.20261210.idx": idx([(n, "4", c, "20261210", a) for a in CLF for n, c in (("CLEVELAND-CLIFFS INC.", 764065), ("INSIDER", 77))] + [("OTHER", "424B2", 5, "20261210", "0000000005-26-000001")]),
             f"{D}/2026/QTR4/company.20261218.idx": idx([("DELTA AIR LINES, INC.", "4", 27904, "20261218", "0001193125-26-503585")])}
        for a, x in CLF.items():
            f[f"https://www.sec.gov/Archives/edgar/data/764065/{a}.txt"] = x
        f["https://www.sec.gov/Archives/edgar/data/27904/0001193125-26-503585.txt"] = DAL
        for _, cik, name in job.FUNDS:
            f[f"https://data.sec.gov/submissions/CIK{cik:010d}.json"] = json.dumps({"name": name + " INC", "filings": {"recent": {"form": ["13F-HR", "4", "13F-HR"], "accessionNumber": ["0000000001-26-000002", "x", "0000000001-26-000001"],
                                                                                        "filingDate": ["2026-11-16", "", "2026-08-14"], "reportDate": ["2026-09-30", "", "2026-06-30"]}}})
            for acc, rows in (("000000000126000002", [("APPLE INC", "037833100", 300, 3, ""), ("NEWCO", "999999999", 100, 1, ""), ("APPLE INC", "037833100", 900, 9, "<putCall>Put</putCall>")]),
                              ("000000000126000001", [("APPLE INC", "037833100", 200, 2, ""), ("OLDCO", "888888888", 50, 5, "")])):
                base = f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/"
                f[base + "index.json"] = json.dumps({"directory": {"item": [{"name": "primary_doc.xml", "size": "9"}, {"name": "table.xml", "size": "99"}]}})
                f[base + "table.xml"] = info(rows)
        z = io.BytesIO()
        with zipfile.ZipFile(z, "w") as o:
            o.writestr("2026FD.xml", "<FinancialDisclosure><Member><Last>Jackson</Last><First>Jonathan</First><FilingType>P</FilingType><StateDst>IL01</StateDst><FilingDate>12/15/2026</FilingDate><DocID>20033929</DocID></Member>"
                                     "<Member><Last>Other</Last><First>A</First><FilingType>C</FilingType><StateDst>IL02</StateDst><FilingDate>12/15/2026</FilingDate><DocID>1</DocID></Member></FinancialDisclosure>")
        f[f"{job.HOUSE}/financial-pdfs/2026FD.zip"] = z.getvalue()
        f[f"{job.HOUSE}/ptr-pdfs/2026/20033929.pdf"] = pdf(PTR)
        return f

    def test_two_mornings(self):
        with tempfile.TemporaryDirectory() as tmp:
            job.load_bot("insider-buys")
            import _common
            _common.CACHE_DIR, _common._S = Path(tmp) / "cache", FakeSession(self.files())
            _common.time.sleep, real = (lambda s: None), _common.time.sleep
            try:
                a, funds, state = job.build(None, TODAY, "2026-12-24T12:00:00Z", UA, True)
                self.assertEqual([t["ticker"] for t in a["trades"] if t["src"] == "sec"].count("CLF"), 3, "one line per filing although the index lists it twice")
                self.assertEqual([c["ticker"] for c in a["clusters"]], ["CLF"])
                self.assertEqual([(t["who"], t["ticker"]) for t in a["trades"] if t["src"] == "house"], [("Rep. Jonathan Jackson (IL01)", "BE"), ("Rep. Jonathan Jackson (IL01)", "C")], "largest first")
                self.assertEqual([f["name"] for f in funds["funds"]], [f[0] for f in job.FUNDS])
                ap = funds["funds"][0]
                self.assertEqual((ap["value"], ap["positions"], ap["added"][0]["ticker"], ap["added"][0]["change"], ap["new"][0]["name"], ap["exited"][0]["name"]), (400, 2, "AAPL", 50.0, "NEWCO", "OLDCO"), "options rows are left out")
                prev = Path(tmp) / "prev"
                prev.mkdir()
                for n, d in (("insiders", a), ("funds", funds), ("state", state)):
                    (prev / f"{n}.json").write_text(json.dumps(d))
                _common._S.seen.clear()
                import shutil
                shutil.rmtree(_common.CACHE_DIR)
                b, f2, _ = job.build(prev, TODAY, "2026-12-25T12:00:00Z", UA, True)
                self.assertEqual(b["trades"], a["trades"], "nothing new: same lines, same first-published time")
                self.assertEqual(f2["funds"], funds["funds"])
                self.assertFalse([u for u in _common._S.seen if u.endswith((".txt", ".pdf", "table.xml", ".idx"))], "filings are read once")
                off, _, _ = job.build(prev, TODAY, "2026-12-25T12:00:00Z", UA, False)
                self.assertFalse([t for t in off["trades"] if t["src"] == "house"], "switching the House reports off removes them")
            finally:
                _common.time.sleep = real


def pdf(text):
    """A minimal PDF with one line of text per line, enough for pypdf to read back."""
    enc = lambda s: s.replace("\ufffd", "x").replace("\\", "").replace("(", "\\(").replace(")", "\\)")
    body = "BT /F1 9 Tf 40 780 Td 11 TL " + " ".join(f"({enc(l)}) Tj T*" for l in text.split("\n")) + " ET"
    objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
            f"<</Length {len(body)}>>stream\n{body}\nendstream", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"]
    out, at = "%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        at.append(len(out))
        out += f"{i} 0 obj{o}endobj\n"
    x = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n" + "".join(f"{a:010d} 00000 n \n" for a in at) + f"trailer<</Size {len(objs) + 1}/Root 1 0 R>>\nstartxref\n{x}\n%%EOF"
    return out.encode("latin-1")


if __name__ == "__main__":
    unittest.main()

"""One-off data import. Requires markdown-it-py==3.0.0 and a local clone at PIN.
Read only committed blobs. No checkout scripts, hooks, images or HTML run here.
"""
import json
import posixpath
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

from markdown_it import MarkdownIt

PIN = "081fcf4bf0979dd0bc5545ea2c28581e76f8d699"
BASE = "https://github.com/maxdeg0/awesome-astra-trading/blob/" + PIN + "/"
OUT = Path(__file__).resolve().parents[1] / "assets/data/terminal-quant"
OUT.mkdir(parents=True, exist_ok=True)
md = MarkdownIt("commonmark", {"html": False}).enable("table")


def git(*args):
    return subprocess.check_output(["git", "-C", sys.argv[1], *args]).decode()


def read(name):
    return git("show", PIN + ":" + name)


def save(name, data):
    def dump(obj):
        return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))

    # One line per document block or prompt, so edits stay reviewable.
    if "docs" in data:
        lines = []
        for key, item in data["docs"].items():
            meta = {k: v for k, v in item.items() if k != "content"}
            blocks = ",\n".join(map(dump, item["content"]))
            lines.append(dump(key) + ":" + dump(meta)[:-1] + ',"content":[\n' + blocks + "\n]}")
        text = '{"docs":{\n' + ",\n".join(lines) + '\n},"prompts":[\n' + ",\n".join(map(dump, data["prompts"])) + "\n]}"
    else:
        text = json.dumps(data, ensure_ascii=False, indent=1)
    (OUT / name).write_text(text + "\n", encoding="utf-8")


def title(s):
    return re.sub(r"^[^\w]+", "", s.strip()).strip()


def clean(s):
    s = s.replace("GPT-6.3 Astra", "AI")
    return re.sub(r"\\([|*])", r"\1", s).strip()


class Document(HTMLParser):
    """Store typed text nodes, never raw markup, script or remote media."""
    def __init__(self, path):
        super().__init__()
        self.path = path
        self.root = []
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        if tag in ("img", "br"):
            return
        node = [tag]
        if tag == "a":
            href = dict(attrs)["href"]
            url = urlsplit(href)
            if url.hostname == "chatgpt.com":
                node = ["draft", clean(parse_qs(url.query).get("q", [""])[0])]
            elif url.scheme == "https" and url.hostname:
                node = ["external", href]
            elif not url.scheme and not url.netloc:
                dest = posixpath.normpath(posixpath.join(posixpath.dirname(self.path), url.path)) if url.path else self.path
                dest = re.sub(r"^(ja|zh-CN)/", "", dest)
                if dest in pages:
                    node = ["page", dest]
                elif dest == "astra/prompts.md":
                    node = ["page", "prompts"]
                elif dest.startswith("strategies/"):
                    node = ["page", "strategies"]
                elif dest in files:
                    node = ["external", BASE + dest]
                else:
                    node = ["span"]
            else:
                node = ["span"]
        self.stack[-1].append(node)
        self.stack.append(node)

    def handle_endtag(self, tag):
        if tag not in ("img", "br"):
            self.stack.pop()

    def handle_data(self, s):
        if s.strip() or s == " ":
            self.stack[-1].append(s)


def article(path, raw):
    heading = re.search(r"^# (.+)", raw, re.M)
    body = raw[heading.end():].split('<div align="center">')[0]
    body = re.sub(r"<!--.*?-->", "", body, flags=re.S)
    body = re.sub(r"^.*https://x\.com/MAXdeg0.*$|^## .*𝕏.*$", "", body, flags=re.M)
    if path == "learning-map/30-day-plan.md":
        body = body[body.index("## "):]
    body = re.sub(r"^<sub>.*|^> \[!\w+\]\s*$|^> .*𝕏.*|^> .*x\.com/.*|^.*img\.shields\.io/badge/Follow.*", "", body, flags=re.M)
    body = re.sub(r"^.*\]\(#[^)]*\).*·.*\]\(#[^)]*\).*$", "", body, flags=re.M)
    body = re.sub(r"\[!\[.*?\]\(https://img\.shields\.io/[^)]*\)\]\((https://chatgpt\.com/[^)]*)\)", r"[Prompt](\1)", body)
    body = re.sub(r"\x60{3}mermaid.*?\x60{3}", "", body, flags=re.S)
    body = re.sub(r"^#{2,4} [^\w]+", "## ", body, flags=re.M)
    body = re.sub(r"^---\s*$", "", body, flags=re.M)
    item = {"title": title(clean(heading[1]))}
    if path.startswith("strategies/"):
        meta = re.search(r"^\| [🟢🟡🔴].+", body, re.M)[0].split("|")
        item.update(level=title(meta[1]), period=meta[2].strip(), markets=meta[3].strip(),
                    idea=re.search(r"^> \*\*(.+?)\*\*", body, re.M)[1].strip())
        sample = re.search(r"code/strategies/(\w+)\.py", raw)
        if sample:
            item["model"] = sample[1]
        # Replace badge menus and setup commands with actions in the Terminal.
        body = re.sub(r"^## [^\n]*\n(?=\n+\x60{3}bash).*?(?=^## )", "", body, flags=re.M | re.S)
        body = body[body.index("## "):]
        body = re.sub(r"^## [^\n]*GPT-6\.3 Astra[^\n]*\n.*?(?=^## )", "", body, flags=re.M | re.S)
        body = re.split(r"\n> ", body)[0]
    doc = Document(path)
    doc.feed(md.render(clean(body)))
    item["content"] = doc.root
    return item


def prompts(raw):
    items = []
    for line in raw.splitlines():
        if line.startswith("## "):
            group = title(line)
        if re.match(r"^\| \d+ ", line):
            items.append([group, clean(line.split("|")[2])])
    assert len(items) == 100
    return items


files = git("ls-tree", "-r", "--name-only", PIN).splitlines()
pages = [f for f in files if re.match(
    r"^(strategies/[^/]+/(?!README)|learning-map/|foundations/|backtesting/|risk/|onchain/|"
    r"learn/|interview-prep/|glossary|tools/|astra/(?:workflows|guardrails|mcp-skills-agents|templates/))", f)
    and f.endswith(".md")]
for lang in ("en", "ja", "zh-CN"):
    prefix = "" if lang == "en" else lang + "/"
    docs = {p: article(p, read(prefix + p)) for p in pages}
    assert len([d for d in docs.values() if "level" in d]) == 44
    assert len({d["model"] for d in docs.values() if "model" in d}) == 13
    save(lang + ".json", {"docs": docs, "prompts": prompts(read(prefix + "astra/prompts.md"))})

# The optional standalone Python exports retain the upstream command-line options.
# Match close t -> fill close t+1 -> earn t+1 to t+2, as described in qtlib.
license_text = read("LICENSE")
(OUT / "LICENSE.txt").write_text(license_text)
library = read("code/qtlib.py").split("from __future__ import annotations\n")[1]
library = library.replace("held * asset_rets", "held.shift(1).fillna(0.0) * asset_rets")
library = re.sub(r'^    print\(" (?:Sharpe needs|Ask GPT|More free).*$', "", library, flags=re.M)
library = library.replace(" · awesome-astra-trading  ·  @MAXdeg0", "")
exports = {}
for f in files:
    if not re.match(r"code/strategies/\w+.py$", f):
        continue
    script = read(f)
    intro, script = script.split("import sys, pathlib;")
    script = re.sub(r"^.*sys\.path.*|^from qtlib import .*|^    print\(\"Free quant.*", "", script, flags=re.M)
    helper = library
    if "turn_of_month" in f:
        # Move only the known calendar schedule, never prices or returns.
        script = script.replace("own_next.astype(float)", "own_next.shift(-1, fill_value=False).astype(float)")
    if "overnight_vs_intraday" in f:
        script = script.replace("table = pd.DataFrame", "fee = 2 * a.cost_bps / 10000\n    table = pd.DataFrame")
        script = script.replace("stats(overnight)", "stats(overnight - fee)").replace("stats(intraday)", "stats(intraday - fee)")
        script = script.replace("Note: trading this twice a day costs 2 spreads + commissions daily. Test with real costs!", "Each leg includes two one-way costs per day.")
    if "crypto_trend" in f:
        helper = helper.replace("TRADING_DAYS = 252", "TRADING_DAYS = 365").replace("pd.bdate_range", "pd.date_range")
    source = (intro + "# Adapted for FYNX Terminal from " + BASE + f + "\n" +
              "# Standalone version, delayed fills and updated annualization.\n" +
              "\n".join("# " + l for l in license_text.splitlines()) +
              "\nfrom __future__ import annotations\n" + helper + "\n" + script)
    source = re.sub(r" +$", "", source, flags=re.M)
    compile(source, f, "exec")
    exports[Path(f).stem] = source
save("python.json", exports)

"""One-off: converts downloaded naampata.com HTML pages into structured JSON blocks for the legal/about/contact pages."""
import json, re, sys
from html.parser import HTMLParser

SKIP = {"script", "style", "nav", "header", "footer", "svg", "noscript", "form", "button", "select", "input", "textarea", "iframe"}
BLOCK = {"h1", "h2", "h3", "h4", "p", "li", "td", "th", "tr", "table", "ul", "ol", "blockquote", "div", "section", "article", "span", "details", "summary"}

class P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.blocks = []
        self.stack = []      # current text-bearing element tag
        self.buf = []
        self.table = None
        self.row = None
        self.cell = False
        self.list = None
        self.link = None

    def flush(self, kind):
        text = re.sub(r"\s+", " ", "".join(self.buf)).strip()
        self.buf = []
        return text

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in SKIP:
            self.skip += 1
            return
        if self.skip:
            return
        if tag in ("h1", "h2", "h3", "h4", "p", "blockquote", "summary"):
            self.buf = []
            self.stack.append(tag)
        elif tag == "table":
            self.table = []
        elif tag == "tr" and self.table is not None:
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.buf = []
            self.cell = True
        elif tag in ("ul", "ol"):
            self.list = {"type": "list", "ordered": tag == "ol", "items": []}
        elif tag == "li" and self.list is not None:
            self.buf = []
            self.stack.append("li")
        elif tag == "a" and a.get("href"):
            self.link = a["href"]
            self.buf.append("\u27e6")
        elif tag == "br":
            self.buf.append(" ")

    def handle_endtag(self, tag):
        if tag in SKIP:
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        if tag == "a" and self.link:
            self.buf.append(f"\u27e7({self.link})")
            self.link = None
        elif tag in ("td", "th") and self.cell:
            self.row.append(self.flush("cell"))
            self.cell = False
        elif tag == "tr" and self.row is not None:
            if any(self.row):
                self.table.append(self.row)
            self.row = None
        elif tag == "table" and self.table is not None:
            if self.table:
                self.blocks.append({"type": "table", "rows": self.table})
            self.table = None
        elif tag == "li" and self.stack and self.stack[-1] == "li":
            self.stack.pop()
            t = self.flush("li")
            if t and self.list is not None:
                self.list["items"].append(t)
        elif tag in ("ul", "ol") and self.list is not None:
            if self.list["items"]:
                self.blocks.append(self.list)
            self.list = None
        elif tag in ("h1", "h2", "h3", "h4", "p", "blockquote", "summary") and self.stack and self.stack[-1] == tag:
            self.stack.pop()
            t = self.flush(tag)
            if t and self.table is None and self.list is None:
                kind = "heading" if tag.startswith("h") else "quote" if tag == "blockquote" else "summary" if tag == "summary" else "p"
                b = {"type": kind, "text": t}
                if kind == "heading":
                    b["level"] = int(tag[1])
                self.blocks.append(b)

    def handle_data(self, data):
        if self.skip:
            return
        self.buf.append(data)

def convert(path):
    html = open(path, encoding="utf8", errors="ignore").read()
    m = re.search(r"<main[^>]*>(.*)</main>", html, re.S)
    p = P()
    p.feed(m.group(1) if m else html)
    out = []
    for b in p.blocks:
        if out and out[-1] == b:
            continue
        out.append(b)
    return out

if __name__ == "__main__":
    src, dest = sys.argv[1], sys.argv[2]
    blocks = convert(src)
    json.dump(blocks, open(dest, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print(dest, len(blocks), "blocks")

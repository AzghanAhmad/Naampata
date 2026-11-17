"""One-off: converts a Word document into structured JSON blocks (headings, paragraphs, lists, tables) for the legal pages."""
import json, re, sys, zipfile

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"

import xml.etree.ElementTree as ET


def runs_text(p, rels):
    out = []
    for node in p.iter():
        if node.tag == W + "hyperlink":
            continue
    # walk children in order, handling hyperlinks and runs
    def walk(el, link=None):
        for ch in el:
            if ch.tag == W + "hyperlink":
                rid = ch.get(R + "id")
                walk(ch, rels.get(rid) or ch.get(W + "anchor"))
            elif ch.tag == W + "r":
                t = "".join((x.text or "") if x.tag == W + "t" else (" " if x.tag in (W + "br", W + "tab") else "") for x in ch)
                if not t:
                    continue
                rpr = ch.find(W + "rPr")
                bold = rpr is not None and rpr.find(W + "b") is not None and rpr.find(W + "b").get(W + "val") not in ("0", "false")
                if link and str(link).startswith(("http", "mailto")):
                    out.append(f"\u27e6{t}\u27e7({link})")
                elif bold:
                    out.append(f"__{t}__")
                else:
                    out.append(t)
            elif ch.tag in (W + "ins", W + "smartTag", W + "sdt", W + "sdtContent"):
                walk(ch, link)
    walk(p)
    s = "".join(out)
    s = s.replace("____", "")  # adjacent bold runs
    return re.sub(r"\s+", " ", s).strip()


def convert(path):
    z = zipfile.ZipFile(path)
    rels = {}
    try:
        rr = ET.fromstring(z.read("word/_rels/document.xml.rels"))
        for r in rr:
            rels[r.get("Id")] = r.get("Target")
    except KeyError:
        pass
    body = ET.fromstring(z.read("word/document.xml")).find(W + "body")
    blocks = []
    cur_list = None

    def flush_list():
        nonlocal cur_list
        if cur_list and cur_list["items"]:
            blocks.append(cur_list)
        cur_list = None

    for el in body:
        if el.tag == W + "p":
            text = runs_text(el, rels)
            ppr = el.find(W + "pPr")
            style = ""
            numbered = False
            if ppr is not None:
                ps = ppr.find(W + "pStyle")
                style = ps.get(W + "val") if ps is not None else ""
                numbered = ppr.find(W + "numPr") is not None
            if not text:
                continue
            m = re.match(r"(?i)heading\s*(\d)", style or "")
            if m or style.lower() == "title":
                flush_list()
                blocks.append({"type": "heading", "level": int(m.group(1)) if m else 0, "text": text.replace("__", "")})
            elif numbered or style.lower().startswith("list"):
                ordered = False
                if cur_list is None:
                    cur_list = {"type": "list", "ordered": ordered, "items": []}
                cur_list["items"].append(text)
            else:
                flush_list()
                blocks.append({"type": "p", "text": text, "style": style})
        elif el.tag == W + "tbl":
            flush_list()
            rows = []
            for tr in el.iter(W + "tr"):
                row = []
                for tc in tr.findall(W + "tc"):
                    row.append(" / ".join(t for t in (runs_text(p, rels) for p in tc.iter(W + "p")) if t))
                if any(row):
                    rows.append(row)
            if rows:
                blocks.append({"type": "table", "rows": rows})
    flush_list()
    for b in blocks:
        b.pop("style", None) if b.get("style") == "" else None
    return blocks


if __name__ == "__main__":
    blocks = convert(sys.argv[1])
    json.dump(blocks, open(sys.argv[2], "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print(sys.argv[2], len(blocks), "blocks")

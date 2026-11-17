r"""Converts the approved FAQ document (plain text export) into frontend-user/src/content/faqs.json.
Usage: python tools/extract-faqs.py <NAAMPATA_FAQs.txt>
Rule references in trailing brackets are for NAAMPATA's own use and are dropped (PRD-02 2.8.6)."""
import html, json, re, sys, pathlib

TABS = {"Everyone": "everyone", "Businesses": "businesses", "Account": "account", "Earn with NAAMPATA": "earn"}
lines = pathlib.Path(sys.argv[1]).read_text(encoding="utf8").splitlines()
out, tab, cur, started = [], None, None, False
for ln in lines:
    s = ln.strip()
    if started and s.startswith("\u00a9"):
        break
    if s in TABS:
        tab, started, cur = TABS[s], True, None
        continue
    m = re.match(r"^(\d+)\.\s+(.*)$", s)
    if started and m:
        cur = {"id": int(m[1]), "tab": tab, "raw": m[2]}
        out.append(cur)
    elif started and cur and s:
        cur["raw"] += "\n" + s


def clean(t):
    t = html.unescape(t)
    t = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", "\u27e6\1\u27e7(\2)", t)  # same link markup as the legal content
    return re.sub(r"\s*\((?!https?:)[^()]*\)\s*$", "", t.strip()).strip()


res = []
for e in out:
    raw = clean(e["raw"])
    m = re.search(r"[?.](\s|$)", raw)  # a question is the first sentence; a few are statements
    res.append({"id": e["id"], "tab": e["tab"], "question": raw[: m.start() + 1], "answer": raw[m.end():].strip()})
dest = pathlib.Path(__file__).resolve().parent.parent / "frontend-user" / "src" / "content" / "faqs.json"
dest.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf8")
print(len(res), {t: sum(r["tab"] == t for r in res) for t in TABS.values()})

#!/usr/bin/env python3
"""겉모습 확인용 견본 문서를 samples/ 에 만든다."""
import json
import os

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "samples")
os.makedirs(OUT, exist_ok=True)

CTX = quickjs.Context()
CTX.eval(open(os.path.join(ROOT, "assets", "lib.js"), encoding="utf-8").read())

CASES = [
    ("calvin", "exodus", [3], "칼빈 주석 (율법 조화주석)", "출애굽기 3장"),
    ("calvin", "genesis", [1], "칼빈 주석", "창세기 1장"),
    ("kd", "genesis", [1], "카일·델리치 구약주석", "창세기 1장"),
    ("kd", "psalms", [23], "카일·델리치 구약주석", "시편 23편"),
    ("mh", "psalms", [23], "매튜 헨리 주석", "시편 23편"),
    ("mh", "john", [3], "매튜 헨리 주석", "요한복음 3장"),
]


def meta(cname, book_part):
    return {
        "title": cname + " — " + book_part,
        "subtitle": book_part,
        "commentary": cname,
        "book": book_part,
        "source": "Commentary Extractor (로컬 생성 견본)",
        "created": "2026-12-05",
    }


def main():
    for cid, book, nums, cname, book_part in CASES:
        obj = json.load(open(os.path.join(ROOT, "data", cid, book + ".json"), encoding="utf-8"))
        chs = []
        for c in obj["chapters"]:
            if c["n"] in nums:
                CTX.set("T", c["text"])
                blocks = json.loads(CTX.eval("JSON.stringify(CE.parseBlocks(T))"))
                chs.append({"heading": obj["name"] + " " + str(c["n"]) + "장"
                            if c["n"] else obj["name"] + " 서론", "blocks": blocks})
        if not chs:
            print("skip (no chapter)", cid, book, nums)
            continue
        m = meta(cname, book_part)
        CTX.set("M", json.dumps(m, ensure_ascii=False))
        CTX.set("C", json.dumps(chs, ensure_ascii=False))
        md = CTX.eval("CE.renderMarkdown(JSON.parse(M), JSON.parse(C))")
        base = f"{cid}_{book}_{'-'.join(str(n) for n in nums)}"
        open(os.path.join(OUT, base + ".md"), "w", encoding="utf-8").write(md)
        docx = bytes(json.loads(CTX.eval("JSON.stringify(Array.from(CE.renderDocx(JSON.parse(M), JSON.parse(C))))")))
        open(os.path.join(OUT, base + ".docx"), "wb").write(docx)
        doc = CTX.eval("CE.renderDocHtml(JSON.parse(M), JSON.parse(C))")
        open(os.path.join(OUT, base + ".doc"), "w", encoding="utf-8-sig", newline="\n").write(doc)
        print(f"{base}.md / .docx / .doc  ({len(md):,}자, {len(docx)//1024}KB)")


if __name__ == "__main__":
    main()

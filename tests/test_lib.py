#!/usr/bin/env python3
"""lib.js 를 QuickJS 로 실행해 산출물(.md/.doc/.docx/.zip)과 목차 인덱싱을 검증한다."""
import json
import os
import subprocess
import sys
import zipfile

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tests", "out")
os.makedirs(OUT, exist_ok=True)


def load_ctx():
    ctx = quickjs.Context()
    lib = open(os.path.join(ROOT, "assets", "lib.js"), encoding="utf-8").read()
    ctx.eval(lib)
    return ctx


def js_bytes(ctx, expr):
    s = ctx.eval("JSON.stringify(Array.from(%s))" % expr)
    return bytes(json.loads(s))


def main():
    ctx = load_ctx()
    ok = True

    # ---------------- 1) 목차 인덱싱 (실제 PDF 목차)
    for name, expect_books in (("1john_toc", 1), ("kd_toc", 39), ("calvin_toc", None)):
        toc = json.load(open(os.path.join(ROOT, "tests", "fixtures", name + ".json"), encoding="utf-8"))
        ctx.set("TOC", json.dumps(toc))
        res = json.loads(ctx.eval("JSON.stringify(CE.indexFromOutline(JSON.parse(TOC)))"))
        summary = [(b["name"], len(b["chapters"])) for b in res]
        print(f"[{name}] books={len(res)} first={summary[:3]}")
        if name == "1john_toc":
            nums = [c["n"] for c in res[0]["chapters"]]
            print("   1john chapters:", nums, "range:", res[0]["chapters"][0]["start"], "-", res[0]["chapters"][0]["end"])
            if nums != [1, 2, 3, 4, 5]:
                print("   !! expected 1..5"); ok = False
        if name == "kd_toc":
            gen = [b for b in res if b["id"] == "genesis"][0]
            print("   K&D genesis chapters:", len(gen["chapters"]), gen["chapters"][:2])
            if len(gen["chapters"]) < 50:
                print("   !! too few"); ok = False

    # ---------------- 2) 문서 생성
    book = json.load(open(os.path.join(ROOT, "data", "calvin", "genesis.json"), encoding="utf-8"))
    chapters = []
    for c in book["chapters"][:3]:
        chapters.append({"heading": "창세기 %d장" % c["n"], "blocks": json.loads(
            ctx.eval("JSON.stringify(CE.parseBlocks(%s))" % json.dumps(c["text"])))})
    meta = {
        "title": "칼빈 주석 — 창세기 1-3장",
        "subtitle": "Calvin's Commentaries",
        "commentary": "칼빈 주석 (Calvin's Commentaries)",
        "book": "창세기 1-3장",
        "source": "Calvin's Commentaries (CCEL) · 16,461쪽 합본",
        "created": "2026-12-05",
    }
    ctx.set("META", json.dumps(meta, ensure_ascii=False))
    ctx.set("CH", json.dumps(chapters, ensure_ascii=False))

    md = ctx.eval("CE.renderMarkdown(JSON.parse(META), JSON.parse(CH))")
    open(os.path.join(OUT, "calvin_genesis_1-3.md"), "w", encoding="utf-8").write(md)
    print("[md] chars:", len(md), "| head:", md.split("\n")[0])

    html = ctx.eval("CE.renderDocHtml(JSON.parse(META), JSON.parse(CH))")
    with open(os.path.join(OUT, "calvin_genesis_1-3.doc"), "w", encoding="utf-8-sig", newline="\n") as f:
        f.write(html)
    print("[doc] chars:", len(html))

    docx = js_bytes(ctx, "CE.renderDocx(JSON.parse(META), JSON.parse(CH))")
    p = os.path.join(OUT, "calvin_genesis_1-3.docx")
    open(p, "wb").write(docx)
    print("[docx] bytes:", len(docx))

    # ---------------- 3) docx 검증
    try:
        from docx import Document
        doc = Document(p)
        paras = [x.text for x in doc.paragraphs if x.text.strip()]
        print("[docx] python-docx paragraphs:", len(paras))
        print("[docx] first:", paras[:3])
        print("[docx] last:", paras[-1][:80])
        if len(paras) < 20:
            print("   !! too few paragraphs"); ok = False
    except Exception as e:
        print("   !! docx open failed:", e); ok = False

    with zipfile.ZipFile(p) as z:
        print("[docx] entries:", z.namelist())
        bad = z.testzip()
        print("[docx] zip test:", "ok" if bad is None else bad)
        if bad:
            ok = False
        doc_xml = z.read("word/document.xml").decode("utf-8")
        if "창세기 1장" not in doc_xml:
            print("   !! korean heading missing"); ok = False

    # ---------------- 4) 장별 파일 ZIP
    files_js = []
    for c in book["chapters"][:2]:
        ch = {"heading": "창세기 %d장" % c["n"], "blocks": json.loads(
            ctx.eval("JSON.stringify(CE.parseBlocks(%s))" % json.dumps(c["text"])))}
        ctx.set("ONE", json.dumps({"title": "칼빈 주석", "commentary": "칼빈 주석", "source": "Calvin", "created": "2026-12-05"}, ensure_ascii=False))
        ctx.set("CH1", json.dumps(ch, ensure_ascii=False))
        txt = ctx.eval("CE.chapterMarkdown(JSON.parse(ONE), JSON.parse(CH1))")
        files_js.append({"name": "칼빈_창세기_%d장.md" % c["n"], "data": txt})
    ctx.set("FILES", json.dumps(files_js, ensure_ascii=False))
    zbytes = js_bytes(ctx, "CE.zipFiles(JSON.parse(FILES))")
    zp = os.path.join(OUT, "chapters.zip")
    open(zp, "wb").write(zbytes)
    with zipfile.ZipFile(zp) as z:
        names = z.namelist()
        print("[zip] entries:", names)
        if len(names) != 2 or z.testzip() is not None:
            ok = False
        body = z.read(names[0]).decode("utf-8")
        if "창세기 1장" not in body:
            print("   !! zip content missing"); ok = False

    # ---------------- 5) UTF-8 왕복
    s = "가나다 ABC 한글 ① — “따옴표”"
    ctx.set("S", s)
    enc = js_bytes(ctx, "CE.utf8Bytes(S)")
    if enc.decode("utf-8") != s:
        print("   !! utf8 roundtrip failed"); ok = False
    else:
        print("[utf8] roundtrip ok")

    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

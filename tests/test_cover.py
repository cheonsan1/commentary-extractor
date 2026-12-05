#!/usr/bin/env python3
"""표지·저작권 맨 앞장 검증.

1) manifest 의 서지 정보(책별 원래 권명·저자·출판·저작권)
2) .md / .doc / .docx 표지 블록과 페이지 나눔(본문이 2쪽부터)
3) 화면 옵션(기본 ON) · 끄면 표지 없음 · 장별 ZIP 각 파일에도 포함
4) 「직접 PDF 올리기」에서 앞부분(표지·저작권) 자동 포함
"""
import json
import os
import sys
import zipfile

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tests", "out")
os.makedirs(OUT, exist_ok=True)
MANIFEST = os.path.join(ROOT, "data", "manifest.json")


# --------------------------------------------------------------------- 공용
def load_lib():
    ctx = quickjs.Context()
    ctx.eval(open(os.path.join(ROOT, "assets", "lib.js"), encoding="utf-8").read())
    return ctx


def build_app():
    ctx = quickjs.Context()
    ctx.eval("var window = this; var globalThis = this;")
    ctx.eval("var setTimeout = function(f){ return 0; }; var clearTimeout = function(){};")
    ctx.eval(open(os.path.join(ROOT, "tests", "dom_stub.js"), encoding="utf-8").read())
    ctx.set("HTML", open(os.path.join(ROOT, "index.html"), encoding="utf-8").read())
    ctx.eval("document.body = __dom.parseHTML(HTML)")
    ctx.eval("""
      var __fetchMap = {};
      function fetch(url){
        return new Promise(function(res){
          var t = __fetchMap[url];
          if (t === undefined) { res({ok:false, status:404, json:function(){return Promise.reject(new Error('404'));}}); return; }
          res({ok:true, status:200, json:function(){ return Promise.resolve(JSON.parse(t)); }});
        });
      }
      function __setFetch(url, body){ __fetchMap[url] = body; }
      var pdfjsLib = { GlobalWorkerOptions: {} };
    """)
    ctx.eval(open(os.path.join(ROOT, "assets", "lib.js"), encoding="utf-8").read())
    ctx.set("MAN", open(MANIFEST, encoding="utf-8").read())
    ctx.eval("__setFetch('data/manifest.json', MAN);")
    ctx.eval(open(os.path.join(ROOT, "assets", "app.js"), encoding="utf-8").read())
    return ctx


def flush(ctx, n=4000):
    for _ in range(n):
        if not ctx.execute_pending_job():
            break


def feed(ctx, cid, book):
    p = os.path.join(ROOT, "data", cid, book + ".json")
    ctx.set("BODY", open(p, encoding="utf-8").read())
    ctx.set("K", json.dumps("data/%s/%s.json" % (cid, book)))
    ctx.eval("__setFetch(JSON.parse(K), BODY);")


def blob_bytes(ctx, idx):
    kind = ctx.eval("typeof __downloads[%d].parts[0]" % idx)
    if kind == "string":
        return ctx.eval("__downloads[%d].parts[0]" % idx).encode("utf-8")
    return bytes(json.loads(ctx.eval("JSON.stringify(Array.from(__downloads[%d].parts[0]))" % idx)))


def pick_book(ctx, ko_name):
    return ctx.eval("""(function(){
      var zones=[document.getElementById('testamentOT'), document.getElementById('testamentNT')];
      for (var z=0; z<zones.length; z++){
        var grids = zones[z].children.filter(function(c){return c.classList.contains('bookgrid');});
        for (var g=0; g<grids.length; g++){
          var bs = grids[g].children;
          for (var i=0;i<bs.length;i++){
            if (bs[i].textContent.indexOf(%s) === 0) { bs[i].click(); return bs[i].textContent; }
          }
        }
      }
      return null;
    })()""" % json.dumps(ko_name))


def set_range(ctx, a, b):
    ctx.eval("""(function(){
      var s=document.getElementById('startCh'), e=document.getElementById('endCh');
      s.value='%d'; s.onchange && s.onchange(); e.value='%d'; e.onchange && e.onchange();
    })()""" % (a, b))


def set_mode(ctx, fmt_idx, mode_idx):
    ctx.eval("""(function(){
      var seg=document.getElementById('formatSeg'); seg.children[%d].dispatch('click',{target:seg.children[%d]});
      var m=document.getElementById('modeSeg'); m.children[%d].dispatch('click',{target:m.children[%d]});
    })()""" % (fmt_idx, fmt_idx, mode_idx, mode_idx))


def set_cover(ctx, on):
    ctx.eval("""(function(){
      var c=document.getElementById('coverChk');
      c.checked = %s;
      c.dispatch('change', {target:c});
    })()""" % ("true" if on else "false"))


def download(ctx):
    before = ctx.eval("__downloads.length")
    ctx.eval("document.getElementById('downloadBtn').click()")
    flush(ctx)
    if ctx.eval("__downloads.length") <= before:
        return None
    return blob_bytes(ctx, ctx.eval("__downloads.length") - 1)


# ------------------------------------------------------------------- 1) 서지
def test_manifest(ok):
    man = json.load(open(MANIFEST, encoding="utf-8"))
    by_id = {c["id"]: c for c in man["commentaries"]}
    print("=" * 72)
    for cid in ("calvin", "kd", "mh"):
        cv = by_id[cid]["cover"]
        print("[manifest]", cid, "→", cv["title"], "|", cv["author"], "|", cv["rights"])
        if not cv.get("title") or not cv.get("author") or not cv.get("rights"):
            print("  !! 표지 정보 부족")
            ok = False
        if cid == "calvin" and "Christian Classics Ethereal Library" not in cv["terms"]:
            print("  !! CCEL 저작권 문구 없음")
            ok = False
    books = {b["id"]: b for b in by_id["calvin"]["books"]}
    cases = {
        "philippians": "Commentary on Philippians, Colossians, and Thessalonians",
        "exodus": "Harmony of the Law",
        "genesis": "Commentary on Genesis",
        "matthew": "Commentary on Matthew, Mark, Luke",
        "daniel": "Commentary on Daniel",
    }
    for bid, expect in cases.items():
        vol = books[bid].get("volume") or {}
        print("[manifest] calvin/%s → %s %s" % (bid, vol.get("title"), vol.get("codes")))
        if expect not in (vol.get("title") or ""):
            print("  !! 권명 기대값과 다름: " + expect)
            ok = False
        if not vol.get("rights"):
            print("  !! 권별 저작권 없음")
            ok = False
    if (books["philippians"]["volume"]["codes"] != ["calcom42"]):
        print("  !! 빌립보서 권 코드 불일치")
        ok = False
    return ok


# ------------------------------------------------- 2) 문서 3형식 표지·페이지나눔
def test_documents(ok):
    ctx = load_lib()
    book = json.load(open(os.path.join(ROOT, "data", "calvin", "philippians.json"), encoding="utf-8"))
    man = json.load(open(MANIFEST, encoding="utf-8"))
    cal = [c for c in man["commentaries"] if c["id"] == "calvin"][0]
    vol = [b for b in cal["books"] if b["id"] == "philippians"][0]["volume"]
    base = cal["cover"]
    cover = {
        "title": vol["title"],
        "subtitle": "빌립보서 1장 · 칼빈 주석",
        "author": base["author"],
        "publisher": base["publisher"],
        "edition": base["edition"],
        "source": base["source"] + " · " + ", ".join(vol["codes"]),
        "url": vol["url"],
        "rights": vol["rights"],
        "terms": base["terms"],
        "note": base["note"],
        "range": "빌립보서 1장",
        "created": "2026-12-05",
    }
    meta = {
        "title": "칼빈 주석 — 빌립보서 1장",
        "subtitle": "빌립보서 1장",
        "commentary": "칼빈 주석 (Calvin's Commentaries)",
        "book": "빌립보서 1장",
        "source": "Calvin's Commentaries · 16,461쪽",
        "created": "2026-12-05",
        "cover": cover,
    }
    ch = book["chapters"][0]
    chapters = [{"heading": "빌립보서 1장", "blocks": json.loads(
        ctx.eval("JSON.stringify(CE.parseBlocks(%s))" % json.dumps(ch["text"])))}]
    ctx.set("META", json.dumps(meta, ensure_ascii=False))
    ctx.set("CH", json.dumps(chapters, ensure_ascii=False))

    md = ctx.eval("CE.renderMarkdown(JSON.parse(META), JSON.parse(CH))")
    open(os.path.join(OUT, "cover_philippians.md"), "w", encoding="utf-8").write(md)
    head = md[:1200]
    print("=" * 72)
    print("[md] 앞부분:\n" + "\n".join(md.split("\n")[:14]))
    checks = ["# " + cover["title"], "존재", cover["author"], cover["publisher"],
              cover["rights"], "non-commercial", "빌립보서 1장"]
    for c in checks[:1] + checks[2:]:
        if c not in head:
            print("  !! md 표지 누락: " + c)
            ok = False
    body_at = md.index("## 빌립보서 1장")
    cover_end = md.index("---")
    if not cover_end < body_at:
        print("  !! 표지 구분선이 본문보다 뒤에 있음")
        ok = False
    if md.index("non-commercial") > body_at:
        print("  !! 저작권 문구가 본문 뒤에 있음")
        ok = False
    print("[md] 표지 %d자 → 본문 시작 위치 %d" % (cover_end, body_at))

    html = ctx.eval("CE.renderDocHtml(JSON.parse(META), JSON.parse(CH))")
    open(os.path.join(OUT, "cover_philippians.doc"), "w", encoding="utf-8-sig").write(html)
    if "page-break-before:always" not in html or cover["title"] not in html:
        print("  !! .doc 표지/페이지 나눔 누락")
        ok = False
    else:
        before = html.split("page-break-before:always")[0]
        after = html.split("page-break-before:always")[1]
        print("[doc] 표지 안 제목:", 'class="ctitle"' in before,
              "| 본문이 나눔 뒤:", "빌립보서 1장" in after)
        if "빌립보서 1장" not in after or 'class="ctitle"' not in before:
            print("  !! .doc 페이지 나눔 위치 오류")
            ok = False

    docx = blob_bytes(ctx, 0) if False else bytes(json.loads(
        ctx.eval("JSON.stringify(Array.from(CE.renderDocx(JSON.parse(META), JSON.parse(CH))))")))
    p = os.path.join(OUT, "cover_philippians.docx")
    open(p, "wb").write(docx)
    xml = zipfile.ZipFile(p).read("word/document.xml").decode("utf-8")
    if 'w:type="page"' not in xml:
        print("  !! docx 페이지 나눔 누락")
        ok = False
    cov_xml, body_xml = xml.split('w:type="page"', 1)
    for want in (cover["title"], cover["author"], cover["publisher"], cover["rights"]):
        if want not in cov_xml:
            print("  !! docx 표지 누락: " + want)
            ok = False
    if "빌립보서 1장" not in body_xml:
        print("  !! docx 본문이 페이지 나눔 뒤에 없음")
        ok = False
    try:
        from docx import Document
        doc = Document(p)
        paras = [x.text for x in doc.paragraphs if x.text.strip()]
        print("[docx] 첫 문단:", paras[:3])
        pages = doc.element.body.xml.count('w:type="page"')
        print("[docx] 페이지 나눔 수:", pages, "| 문단 수:", len(paras))
        if pages != 1 or cover["title"] not in paras[0]:
            print("  !! docx 표지 문단 구성 오류")
            ok = False
    except Exception as e:
        print("  !! docx 열기 실패:", e)
        ok = False
    print("[docx] %d KB" % (len(docx) // 1024))
    return ok


# --------------------------------------------- 3) 화면 옵션 · 기본 ON/끄기/ZIP
def test_ui(ok):
    ctx = build_app()
    flush(ctx)
    print("=" * 72)
    chk = ctx.eval("document.getElementById('coverChk')")
    exists = ctx.eval("!!document.getElementById('coverChk')")
    print("[ui] 표지 체크박스:", exists, "| 기본값:", ctx.eval("document.getElementById('coverChk').checked"))
    if not exists or not ctx.eval("document.getElementById('coverChk').checked"):
        print("  !! 체크박스가 없거나 기본값이 OFF")
        ok = False

    ctx.eval("document.getElementById('commentaryList').children[0].click()")
    flush(ctx)
    feed(ctx, "calvin", "philippians")
    print("[ui] pick:", pick_book(ctx, "빌립보서"))
    flush(ctx)
    set_range(ctx, 0, 1)          # 1-2장
    set_mode(ctx, 0, 0)           # md 합본
    raw = download(ctx)
    text = raw.decode("utf-8")
    open(os.path.join(OUT, "ui_philippians_cover.md"), "wb").write(raw)
    print("[ui] md 머리:", " | ".join(text.split("\n")[:3]))
    if "Commentary on Philippians, Colossians, and Thessalonians" not in text[:600]:
        print("  !! 기본 ON 인데 표지가 없음")
        ok = False
    if text.index("## 빌립보서 1장") < text.index("non-commercial"):
        print("  !! 본문이 표지보다 먼저 나옴")
        ok = False

    # 표지 끄기 → 표지 없이 본문만
    set_cover(ctx, False)
    raw2 = download(ctx)
    text2 = raw2.decode("utf-8")
    open(os.path.join(OUT, "ui_philippians_nocover.md"), "wb").write(raw2)
    print("[ui] OFF md 머리:", " | ".join(text2.split("\n")[:2]))
    if "non-commercial" in text2 or "Commentary on Philippians" in text2:
        print("  !! OFF 인데 표지가 남음")
        ok = False
    if "## 빌립보서 1장" not in text2:
        print("  !! OFF 일 때 본문 누락")
        ok = False

    # 다시 켜고 장별 ZIP — 각 파일에 표지
    set_cover(ctx, True)
    set_mode(ctx, 0, 1)
    raw3 = download(ctx)
    zp = os.path.join(OUT, "ui_philippians_chapters.zip")
    open(zp, "wb").write(raw3)
    with zipfile.ZipFile(zp) as z:
        names = z.namelist()
        print("[ui] 장별 ZIP:", names)
        if len(names) != 2:
            print("  !! 장별 파일 수 오류")
            ok = False
        for n in names:
            body = z.read(n).decode("utf-8")
            if "Commentary on Philippians" not in body or "저작권" not in body:
                print("  !! ZIP 안 표지 누락: " + n)
                ok = False
            sep = body.index("---")
            tail = body[sep:]
            if "저작권" in tail or len(tail) < 400:
                print("  !! ZIP 안 본문 위치 오류: " + n)
                ok = False
    return ok


# ------------------------------------- 4) 직접 올린 PDF — 앞부분 자동 포함
FAKE_FRONT = r"""
(function(){
  var pages = {
    1: '',
    2: 'Commentary on Philippians, Colossians, and\nThessalonians\nAuthor(s):\nCalvin, John (1509-1564)\nPublisher:\nGrand Rapids, MI: Christian Classics Ethereal Library',
    3: 'Contents\n1 Commentary on Philippians 2\nChapter 1 15\nPhilippians 1:1-6 20',
    4: 'This PDF file is from the Christian Classics Ethereal Library, www.ccel.org.\nThis PDF file is copyrighted by the Christian Classics Ethereal Library. It may be freely\ncopied for non-commercial purposes as long as it is not modified. All other rights are re-\nserved. Written permission is required for commercial use.',
    5: 'Philippians 1:1-6\nPaul and Timotheus, the servants of Jesus Christ.',
    6: 'Philippians 1:7-11\nThe body continues here.'
  };
  function page(n){
    return { getTextContent: function(){
      var t = pages[n] || '';
      return Promise.resolve({items: t.split('\n').map(function(s,i){
        return {str:s, transform:[1,0,0,1,72,700-i*14], width:200, hasEOL:true};
      })});
    }};
  }
  window.__FAKE_FRONT = {
    numPages: 6,
    getOutline: function(){ return Promise.resolve(null); },
    getPage: function(n){ return Promise.resolve(page(n)); }
  };
  pdfjsLib.getDocument = function(){ return { promise: Promise.resolve(window.__FAKE_FRONT) }; };
})();
"""


def test_upload(ok):
    ctx = build_app()
    flush(ctx)
    ctx.eval(FAKE_FRONT)
    ctx.eval("""
      (function(){
        var inp = document.getElementById('fileInput');
        inp.files = [{ name:'commentary-philippians.pdf', size:4321, lastModified:7, type:'application/pdf',
                       arrayBuffer: function(){ return Promise.resolve(new ArrayBuffer(8)); } }];
        document.getElementById('uploadBtn').click();
        if (inp.onchange) inp.onchange();
      })();
    """)
    flush(ctx)
    print("=" * 72)
    print("[upload] title:", ctx.eval("document.getElementById('pageTitle').textContent"))
    print("[upload] books:", ctx.eval("""(function(){
      var g=document.getElementById('testamentNT').children[1];
      return g.children.map(function(b){return b.textContent}).join(',');
    })()"""))
    print("[upload] pick:", pick_book(ctx, "빌립보서"))
    flush(ctx)
    print("[upload] chapters:", ctx.eval("document.getElementById('startCh').children.length"))
    set_mode(ctx, 0, 0)
    raw = download(ctx)
    text = raw.decode("utf-8")
    open(os.path.join(OUT, "upload_cover_philippians.md"), "wb").write(raw)
    print("[upload] md 머리:\n" + "\n".join(text.split("\n")[:10]))
    for want in ("Commentary on Philippians, Colossians, and Thessalonians",
                 "non-commercial purposes",
                 "원본 표지·저작권"):
        if want not in text:
            print("  !! 업로드 표지 누락: " + want)
            ok = False
    if "Contents" in text.split("## ")[0] and "Chapter 1 15" in text.split("## ")[0]:
        print("  !! 목차 페이지가 표지에 섞임")
        ok = False
    body_at = text.index("\n## ")
    if text.index("non-commercial") > body_at:
        print("  !! 업로드 저작권 문구가 본문 뒤")
        ok = False
    return ok


def main():
    ok = True
    ok = test_manifest(ok) and ok
    ok = test_documents(ok) and ok
    ok = test_ui(ok) and ok
    ok = test_upload(ok) and ok
    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

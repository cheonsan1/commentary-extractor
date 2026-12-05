#!/usr/bin/env python3
"""한국어 / English 이중언어 모드 검증.

1) 화면 언어 토글(한국어 | English) · ?lang=en · localStorage 기억
2) 영어 모드 UI 에 한글 0자 (첫 화면·책 화면·장 화면·저장된 인덱스)
3) 영어 모드 추출물(.md/.docx/.doc) 에 한글 0자
   - 칼빈 출애굽기 3장(조화주석 한글 소제목 치환) · 빌립보서 1-4장
   - 카일·델리치 창세기 1장 · 매튜 헨리 요한복음 1장
4) 영어 파일 이름(Calvin_Philippians_Ch1-4.docx, Keil-Delitzsch_Genesis_Ch1.md)
5) 한국어 모드는 그대로(회귀)

UI 는 dom_stub.js 로, 문서 생성은 lib.js 를 QuickJS 로 실행해 확인한다.
"""
import json
import os
import re
import sys
import zipfile

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tests", "out")
os.makedirs(OUT, exist_ok=True)

HANGUL = re.compile("[\uac00-\ud7a3]")

# '직접 PDF 올리기' 검증용 가장 PDF (pdf.js 대체) — 영어 본문·영어 목차
FAKE_UPLOAD = r"""
(function(){
  function page(n){
    return {
      getTextContent: function(){
        var items = [
          {str: 'Commentary on Habakkuk', transform:[1,0,0,1,72,700], width:180, hasEOL:true},
          {str: 'Chapter ' + n, transform:[1,0,0,1,72,680], width:80, hasEOL:true},
          {str: 'This is the body of page ' + n + '.', transform:[1,0,0,1,72,660], width:200, hasEOL:true},
          {str: 'The prophet complains of the', transform:[1,0,0,1,72,640], width:180, hasEOL:true},
          {str: 'iniquity of the times.', transform:[1,0,0,1,72,628], width:150, hasEOL:true}
        ];
        return Promise.resolve({items: items});
      }
    };
  }
  var outline = [
    {title:'Habakkuk', dest:[{num:0, gen:0}], items:[
      {title:'Chapter 1', dest:[{num:0, gen:0}], items:[]},
      {title:'Chapter 2', dest:[{num:1, gen:0}], items:[]},
      {title:'Chapter 3', dest:[{num:2, gen:0}], items:[]}
    ]}
  ];
  window.__FAKE_UPLOAD = {
    numPages: 8,
    getOutline: function(){ return Promise.resolve(outline); },
    getDestination: function(){ return Promise.resolve([{num:0, gen:0}]); },
    getPageIndex: function(ref){ return Promise.resolve(ref.num); },
    getPage: function(n){ return Promise.resolve(page(n)); }
  };
  pdfjsLib.getDocument = function(){ return { promise: Promise.resolve(window.__FAKE_UPLOAD) }; };
})();
"""


def build_ctx(search="", stored=None):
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
      var __ls = {};
      window.localStorage = {
        getItem: function(k){ return __ls[k] === undefined ? null : __ls[k]; },
        setItem: function(k, v){ __ls[k] = String(v); },
        removeItem: function(k){ delete __ls[k]; }
      };
      window.history = { replaceState: function(a, b, url){ window.__lastUrl = url; } };
    """)
    ctx.set("SEARCH", search)
    ctx.eval("window.location = { pathname: '/commentary-extractor/', search: SEARCH, hash: '' };")
    if stored:
        ctx.set("STORED", stored)
        ctx.eval("__ls['commentary-extractor-lang'] = STORED;")
    ctx.eval(open(os.path.join(ROOT, "assets", "lib.js"), encoding="utf-8").read())
    ctx.set("MAN", open(os.path.join(ROOT, "data", "manifest.json"), encoding="utf-8").read())
    ctx.eval("__setFetch('data/manifest.json', MAN);")
    ctx.eval(open(os.path.join(ROOT, "assets", "app.js"), encoding="utf-8").read())
    return ctx


def flush(ctx, n=5000):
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


def pick_book(ctx, name):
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
    })()""" % json.dumps(name))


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


def download(ctx):
    before = ctx.eval("__downloads.length")
    ctx.eval("document.getElementById('downloadBtn').click()")
    flush(ctx)
    if ctx.eval("__downloads.length") <= before:
        return None
    return blob_bytes(ctx, ctx.eval("__downloads.length") - 1)


def text(ctx, expr):
    return ctx.eval(expr)


def ui(ctx, ui_id):
    return ctx.eval("document.getElementById(%s).textContent" % json.dumps(ui_id))


def home(ctx):
    for _ in range(3):
        if ctx.eval("document.getElementById('screenHome').hidden") is False:
            break
        ctx.eval("document.getElementById('backBtn').click()")
        flush(ctx)


def body_text(ctx):
    """화면 전체 텍스트. 언어 토글의 ‘한국어’ 버튼 글자는 설계상 한국어라 뺀다."""
    s = ctx.eval("document.body.textContent")
    switcher = ctx.eval("document.getElementById('langKo').textContent")
    return s.replace(switcher, "")


def no_hangul(label, s):
    found = HANGUL.findall(s)
    if found:
        where = HANGUL.search(s)
        start = max(0, where.start() - 40)
        print("  !! [%s] 한글 %d자 남음: …%s…" % (label, len(found), s[start:where.start() + 40].replace("\n", " ")))
        return False
    return True


def docx_xml(raw):
    tmp = os.path.join(OUT, "i18n_tmp.docx")
    open(tmp, "wb").write(raw)
    with zipfile.ZipFile(tmp) as z:
        return z.read("word/document.xml").decode("utf-8")


def main():
    ok = True

    # ---------------------------------------------------------- 1) 기본 = 한국어
    ctx = build_ctx()
    flush(ctx)
    print("[default] title:", ui(ctx, "pageTitle"))
    if ui(ctx, "pageTitle") != "성경 주석 범위 추출":
        print("  !! default language is not Korean"); ok = False
    if not HANGUL.search(body_text(ctx)):
        print("  !! Korean UI missing"); ok = False

    # ------------------------------------------------- 2) 토글 → English + 저장
    ctx.eval("document.getElementById('langEn').click()")
    flush(ctx)
    print("[toggle] title:", ui(ctx, "pageTitle"))
    print("[toggle] upload:", ui(ctx, "uploadName"), "| footnote:", ui(ctx, "footnote")[:40])
    print("[toggle] localStorage:", ctx.eval("__ls['commentary-extractor-lang']"), "| url:", ctx.eval("window.__lastUrl"))
    if ui(ctx, "pageTitle") != "Commentary Extractor":
        print("  !! English toggle failed"); ok = False
    if ctx.eval("__ls['commentary-extractor-lang']") != "en":
        print("  !! language not saved"); ok = False
    if not ok_home_english(ctx):
        ok = False

    # 화면 전체(숨은 화면 포함)에 한글이 없어야 한다
    if not no_hangul("en home body", body_text(ctx)):
        ok = False

    # ------------------------------------------------- 3) ?lang=en 공유 링크
    ctx2 = build_ctx(search="?lang=en")
    flush(ctx2)
    print("[?lang=en] title:", ui(ctx2, "pageTitle"))
    if ui(ctx2, "pageTitle") != "Commentary Extractor":
        print("  !! ?lang=en does not start in English"); ok = False
    if not no_hangul("?lang=en body", body_text(ctx2)):
        ok = False

    # ------------------------------------- 4) 칼빈 출애굽기 3장 — 조화주석 소제목
    feed(ctx2, "calvin", "exodus")
    ctx2.eval("document.getElementById('commentaryList').children[0].click()")
    flush(ctx2)
    print("[calvin] pick:", pick_book(ctx2, "Exodus"))
    flush(ctx2)
    print("[calvin] chapter label:", ui(ctx2, "startLabel"), "| cover opt:", ui(ctx2, "coverText"))
    if not no_hangul("en chapters UI", body_text(ctx2)):
        ok = False
    set_range(ctx2, 2, 2)     # index 2 = Exodus 3
    set_mode(ctx2, 0, 0)      # md, 합본
    raw = download(ctx2)
    if raw is None:
        print("  !! english md download failed"); ok = False
    else:
        md = raw.decode("utf-8")
        open(os.path.join(OUT, "en_calvin_exodus_3.md"), "w", encoding="utf-8").write(md)
        print("[calvin] md head:", md.split("\n")[0])
        print("[calvin] filename:", ui(ctx2, "fileNameHint"))
        if not no_hangul("calvin exodus md", md):
            ok = False
        for needle in ("## Exodus Chapter 3", "### Exodus 3:1-5", "- Author: John Calvin", "- Copyright:", "- Extracted Scope: Exodus 3"):
            if needle not in md:
                print("  !! missing:", needle); ok = False
        if "Calvin_Exodus_Ch3.md" not in ui(ctx2, "fileNameHint"):
            print("  !! english filename wrong"); ok = False

    # ------------------------------------------------- 5) 칼빈 빌립보서 1-4장 .docx
    home(ctx2)
    feed(ctx2, "calvin", "philippians")
    ctx2.eval("document.getElementById('commentaryList').children[0].click()")
    flush(ctx2)
    print("[calvin] pick:", pick_book(ctx2, "Philippians"))
    flush(ctx2)
    set_range(ctx2, 0, 3)
    set_mode(ctx2, 1, 0)      # docx, 합본
    raw = download(ctx2)
    if raw is None:
        print("  !! english docx download failed"); ok = False
    else:
        xml = docx_xml(raw)
        open(os.path.join(OUT, "en_calvin_philippians_1-4.docx"), "wb").write(raw)
        print("[calvin] docx head:", re.sub(r"<[^>]+>", " ", xml)[:110].replace("\n", " "))
        print("[calvin] docx filename:", ui(ctx2, "fileNameHint"))
        if not no_hangul("calvin philippians docx", xml):
            ok = False
        if "Philippians Chapter 1" not in xml or "Philippians Chapter 4" not in xml:
            print("  !! english chapter headings missing"); ok = False
        if "Calvin_Philippians_Ch1-4.docx" not in ui(ctx2, "fileNameHint"):
            print("  !! expected Calvin_Philippians_Ch1-4.docx"); ok = False

    # ------------------------------------------------- 6) 카일·델리치 창세기 1장 .md
    home(ctx2)
    feed(ctx2, "kd", "genesis")
    ctx2.eval("document.getElementById('commentaryList').children[1].click()")
    flush(ctx2)
    print("[kd] pick:", pick_book(ctx2, "Genesis"))
    flush(ctx2)
    set_range(ctx2, 1, 1)     # index 0 = Introduction, 1 = chapter 1
    set_mode(ctx2, 0, 0)
    raw = download(ctx2)
    if raw is None:
        print("  !! english kd md failed"); ok = False
    else:
        md = raw.decode("utf-8")
        open(os.path.join(OUT, "en_kd_genesis_1.md"), "w", encoding="utf-8").write(md)
        print("[kd] md head:", md.split("\n")[0], "| filename:", ui(ctx2, "fileNameHint"))
        if not no_hangul("kd genesis md", md):
            ok = False
        for needle in ("## Genesis Chapter 1", "- Publisher:", "- Terms of Use:"):
            if needle not in md:
                print("  !! missing:", needle); ok = False
        if "Keil-Delitzsch_Genesis_Ch1.md" not in ui(ctx2, "fileNameHint"):
            print("  !! expected Keil-Delitzsch_Genesis_Ch1.md"); ok = False

    # ------------------------------------------------- 7) 매튜 헨리 요한복음 1장 .doc
    home(ctx2)
    feed(ctx2, "mh", "john")
    ctx2.eval("document.getElementById('commentaryList').children[2].click()")
    flush(ctx2)
    print("[mh] pick:", pick_book(ctx2, "John"))
    flush(ctx2)
    set_range(ctx2, 0, 0)
    set_mode(ctx2, 2, 0)      # doc
    raw = download(ctx2)
    if raw is None:
        print("  !! english mh doc failed"); ok = False
    else:
        html = raw.decode("utf-8-sig")
        open(os.path.join(OUT, "en_mh_john_1.doc"), "w", encoding="utf-8").write(html)
        print("[mh] doc head:", re.sub(r"<[^>]+>", " ", html)[:90].replace("\n", " "))
        if not no_hangul("mh john doc", html):
            ok = False
        if "John Chapter 1" not in html:
            print("  !! english heading missing"); ok = False

    # ---------------------------------------- 8) 영어 모드 장별 ZIP 파일 이름
    home(ctx2)
    feed(ctx2, "calvin", "exodus")
    ctx2.eval("document.getElementById('commentaryList').children[0].click()")
    flush(ctx2)
    pick_book(ctx2, "Exodus")
    flush(ctx2)
    set_range(ctx2, 2, 3)
    set_mode(ctx2, 0, 1)      # md, 장별 ZIP
    raw = download(ctx2)
    if raw is None:
        print("  !! english zip failed"); ok = False
    else:
        zp = os.path.join(OUT, "en_calvin_exodus_3-4.zip")
        open(zp, "wb").write(raw)
        with zipfile.ZipFile(zp) as z:
            names = z.namelist()
            print("[zip] entries:", names)
            if names != ["Calvin_Exodus_Ch3.md", "Calvin_Exodus_Ch4.md"]:
                print("  !! english zip names wrong"); ok = False
            for n in names:
                if not no_hangul("zip " + n, z.read(n).decode("utf-8")):
                    ok = False

    # -------------------------------- 10) 영어 모드 '직접 PDF 올리기'
    home(ctx2)
    ctx2.eval(FAKE_UPLOAD)
    ctx2.eval("""(function(){
      var inp = document.getElementById('fileInput');
      inp.files = [{ name:'habakkuk.pdf', size:1234, lastModified:1, type:'application/pdf',
                     arrayBuffer: function(){ return Promise.resolve(new ArrayBuffer(8)); } }];
      document.getElementById('uploadBtn').click();
      if (inp.onchange) inp.onchange();
    })()""")
    flush(ctx2)
    print("[upload-en] title:", ui(ctx2, "pageTitle"), "| subtitle:", ctx2.eval("document.getElementById('pageTitle').textContent"))
    if not no_hangul("en upload books", body_text(ctx2)):
        ok = False
    ctx2.eval("""(function(){
      var g=document.getElementById('testamentOT').children[1];
      for (var i=0;i<g.children.length;i++){ if (g.children[i].textContent.indexOf('Habakkuk')===0) { g.children[i].click(); return; } }
    })()""")
    flush(ctx2)
    print("[upload-en] labels:", ctx2.eval("document.getElementById('startCh').children.map(function(o){return o.textContent}).join(' / ')"))
    set_range(ctx2, 0, 1)
    set_mode(ctx2, 0, 0)
    raw = download(ctx2)
    if raw is None:
        print("  !! english upload download failed"); ok = False
    else:
        md = raw.decode("utf-8")
        open(os.path.join(OUT, "en_upload_habakkuk.md"), "w", encoding="utf-8").write(md)
        print("[upload-en] head:", md.split("\n")[0], "| filename:", ui(ctx2, "fileNameHint"))
        if not no_hangul("en upload md", md):
            ok = False
        for needle in ("- Extracted Scope: Habakkuk 1–2", "## Habakkuk Chapter 1", "Uploaded PDF"):
            if needle not in md:
                print("  !! missing:", needle); ok = False
        if "Commentary_Habakkuk_Ch1-2.md" not in ui(ctx2, "fileNameHint"):
            print("  !! english upload filename wrong"); ok = False

    # ------------------- 12) 4개 시나리오 × 3형식(.md/.docx/.doc) 한글 0자
    cases = [
        ("calvin", "exodus", "Exodus", 2, 2, "Exodus Chapter 3", "Calvin_Exodus_Ch3"),
        ("calvin", "philippians", "Philippians", 0, 0, "Philippians Chapter 1", "Calvin_Philippians_Ch1"),
        ("kd", "genesis", "Genesis", 1, 1, "Genesis Chapter 1", "Keil-Delitzsch_Genesis_Ch1"),
        ("mh", "john", "John", 0, 0, "John Chapter 1", "Matthew_Henry_John_Ch1"),
    ]
    fmts = [(0, "md"), (1, "docx"), (2, "doc")]
    for cid, book, en_name, a, b, heading, fname_base in cases:
        home(ctx2)
        feed(ctx2, cid, book)
        card = {"calvin": 0, "kd": 1, "mh": 2}[cid]
        ctx2.eval("document.getElementById('commentaryList').children[%d].click()" % card)
        flush(ctx2)
        pick_book(ctx2, en_name)
        flush(ctx2)
        for fi, ext in fmts:
            set_range(ctx2, a, b)
            set_mode(ctx2, fi, 0)
            raw = download(ctx2)
            if raw is None:
                print("  !! [%s %s .%s] download failed" % (cid, book, ext)); ok = False
                continue
            if ext == "docx":
                body = docx_xml(raw)
                open(os.path.join(OUT, "en_%s_%s_1.docx" % (cid, book)), "wb").write(raw)
            else:
                body = raw.decode("utf-8-sig")
                open(os.path.join(OUT, "en_%s_%s_1.%s" % (cid, book, ext)), "w", encoding="utf-8").write(body)
            hangul = len(HANGUL.findall(body))
            hint = ui(ctx2, "fileNameHint")
            has_head = heading in body
            has_name = (fname_base + "." + ext) in hint
            print("[%s %s .%s] 한글 %d자 | 장 제목 %s | 파일명 %s" %
                  (cid, book, ext, hangul, "O" if has_head else "X", hint.split(" · ")[0]))
            if hangul or not has_head or not has_name:
                print("  !! [%s %s .%s] hangul/heading/filename check failed" % (cid, book, ext)); ok = False

    # ----------------------------------------------- 13) 한국어 모드 회귀
    ctx3 = build_ctx()
    flush(ctx3)
    feed(ctx3, "calvin", "genesis")
    ctx3.eval("document.getElementById('commentaryList').children[0].click()")
    flush(ctx3)
    pick_book(ctx3, "창세기")
    flush(ctx3)
    set_range(ctx3, 0, 0)
    set_mode(ctx3, 0, 0)
    raw = download(ctx3)
    if raw is None:
        print("  !! korean md failed"); ok = False
    else:
        md = raw.decode("utf-8")
        if "## 창세기 1장" not in md or "- 저자: John Calvin" not in md:
            print("  !! korean output changed"); ok = False
        print("[ko] head:", md.split("\n")[0], "| filename:", ui(ctx3, "fileNameHint"))

    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


def ok_home_english(ctx):
    checks = [
        ("pageTitle", "Commentary Extractor"),
        ("pageSub", "Choose the books and chapters you want"),
        ("uploadKicker", "Upload your own PDF"),
        ("uploadName", "Upload a commentary PDF"),
        ("footnote", "Everything is created inside this browser"),
        ("booksHint", "Greyed-out books"),
        ("startLabel", "From chapter"),
        ("endLabel", "To chapter"),
        ("formatLabel", "Format"),
        ("modeLabel", "Files"),
        ("coverLabel", "Cover"),
        ("modeOne", "Combined single file"),
        ("modeEach", "Per-chapter ZIP"),
        ("coverText", "Include cover & copyright front page"),
        ("downloadBtn", "Download"),
        ("copyBtn", "Copy"),
        ("previewBtn", "Preview"),
    ]
    good = True
    for ui_id, expect in checks:
        got = ctx.eval("document.getElementById(%s).textContent" % json.dumps(ui_id))
        if expect not in got:
            print("  !! [%s] expected %r, got %r" % (ui_id, expect, got))
            good = False
    return good


if __name__ == "__main__":
    sys.exit(main())

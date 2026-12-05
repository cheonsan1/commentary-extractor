#!/usr/bin/env python3
"""실제 CCEL 단행본 PDF(35.Calvin_Commentary on Philippians, 123쪽)를 그대로 올렸을 때
   책·장 인덱싱이 제대로 되는지, 표지·저작권 앞부분이 함께 나오는지 확인한다.

pdf.js 대신 pymupdf 로 뽑아 둔 페이지 텍스트(fixtures/ccel_philippians_pages.json)를
같은 모양의 아이템으로 만들어 app.js 의 업로드 흐름을 그대로 실행한다.

    python3 tests/test_upload_real.py            # 검사
    python3 tests/test_upload_real.py --dump     # fixtures 새로 만들기
"""
import json
import os
import sys
import zipfile

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tests", "out")
FIX = os.path.join(ROOT, "tests", "fixtures", "ccel_philippians_pages.json")
PDF = os.path.join(os.path.dirname(ROOT), "..", "attachments", "2026-12-05",
                   "35.Calvin_Commentary on Philippians-ddaabbed856c4a7bb7f18af26364031e.pdf")
os.makedirs(OUT, exist_ok=True)


def dump_fixture():
    import pymupdf
    doc = pymupdf.open(os.path.abspath(PDF))
    pages = []
    for i in range(doc.page_count):
        lines = [ln.strip() for ln in doc[i].get_text().split("\n")]
        pages.append({"page": i + 1, "lines": [ln for ln in lines if ln]})
    json.dump(pages, open(FIX, "w", encoding="utf-8"), ensure_ascii=False)
    print("fixture:", FIX, len(pages), "pages")


def build_ctx():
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
    ctx.set("MAN", open(os.path.join(ROOT, "data", "manifest.json"), encoding="utf-8").read())
    ctx.eval("__setFetch('data/manifest.json', MAN);")
    ctx.eval(open(os.path.join(ROOT, "assets", "app.js"), encoding="utf-8").read())
    return ctx


def flush(ctx, n=6000):
    for _ in range(n):
        if not ctx.execute_pending_job():
            break


def fake_pdf_js(pages):
    """pymupdf 로 뽑은 줄 목록 → pdf.js 모양 아이템"""
    return """
(function(){
  var PAGES = %s;
  function page(n){
    return { getTextContent: function(){
      var lines = PAGES[n-1] || [];
      var items = [];
      for (var i=0;i<lines.length;i++){
        items.push({str: lines[i], transform:[1,0,0,1,72,700-i*13], width: lines[i].length*5, hasEOL:true});
      }
      return Promise.resolve({items: items});
    }};
  }
  window.__REAL = {
    numPages: PAGES.length,
    getOutline: function(){ return Promise.resolve(null); },
    getPage: function(n){ return Promise.resolve(page(n)); }
  };
  pdfjsLib.getDocument = function(){ return { promise: Promise.resolve(window.__REAL) }; };
})();
""" % json.dumps([p["lines"] for p in pages], ensure_ascii=False)


def blob_bytes(ctx, idx):
    kind = ctx.eval("typeof __downloads[%d].parts[0]" % idx)
    if kind == "string":
        return ctx.eval("__downloads[%d].parts[0]" % idx).encode("utf-8")
    return bytes(json.loads(ctx.eval("JSON.stringify(Array.from(__downloads[%d].parts[0]))" % idx)))


def main():
    if "--dump" in sys.argv or not os.path.exists(FIX):
        dump_fixture()
        if "--dump" in sys.argv:
            return 0
    pages = json.load(open(FIX, encoding="utf-8"))
    ok = True
    ctx = build_ctx()
    flush(ctx)
    ctx.eval(fake_pdf_js(pages))
    ctx.eval("""
      (function(){
        var inp = document.getElementById('fileInput');
        inp.files = [{ name:'35.Calvin_Commentary on Philippians.pdf', size:1180626, lastModified:9,
                       type:'application/pdf', arrayBuffer: function(){ return Promise.resolve(new ArrayBuffer(8)); } }];
        document.getElementById('uploadBtn').click();
        if (inp.onchange) inp.onchange();
      })();
    """)
    flush(ctx)
    print("[real] title:", ctx.eval("document.getElementById('pageTitle').textContent"))
    books = ctx.eval("""(function(){
      var out=[];
      ['testamentOT','testamentNT'].forEach(function(z){
        var box=document.getElementById(z);
        for (var i=0;i<box.children.length;i++){
          var c=box.children[i];
          if (c.classList.contains('bookgrid')) {
            for (var j=0;j<c.children.length;j++) out.push(c.children[j].textContent);
          }
        }
      });
      return out.join(' / ');
    })()""")
    print("[real] 찾은 책·장:", books)
    if "빌립보서4장" not in books.replace(" ", ""):
        print("  !! 빌립보서 4장을 찾지 못함")
        ok = False

    # 빌립보서 선택 → 1-4장 표지 포함 docx
    ctx.eval("""(function(){
      var zones=['testamentOT','testamentNT'];
      for (var z=0;z<zones.length;z++){
        var box=document.getElementById(zones[z]);
        for (var i=0;i<box.children.length;i++){
          var g=box.children[i];
          if (!g.classList.contains('bookgrid')) continue;
          for (var j=0;j<g.children.length;j++){
            if (g.children[j].textContent.indexOf('빌립보서')===0) { g.children[j].click(); return; }
          }
        }
      }
    })()""")
    flush(ctx)
    n = ctx.eval("document.getElementById('startCh').children.length")
    print("[real] 장 개수:", n)
    if n != 4:
        print("  !! 장이 4개가 아님")
        ok = False
    ctx.eval("""(function(){
      var s=document.getElementById('startCh'), e=document.getElementById('endCh');
      s.value='0'; s.onchange && s.onchange(); e.value='3'; e.onchange && e.onchange();
      var seg=document.getElementById('formatSeg'); seg.children[0].dispatch('click',{target:seg.children[0]});
      var m=document.getElementById('modeSeg'); m.children[0].dispatch('click',{target:m.children[0]});
    })()""")
    flush(ctx)
    ctx.eval("document.getElementById('downloadBtn').click()")
    flush(ctx)
    if not ctx.eval("__downloads.length"):
        print("  !! 다운로드 없음")
        return 1
    text = blob_bytes(ctx, ctx.eval("__downloads.length") - 1).decode("utf-8")
    open(os.path.join(OUT, "real_upload_philippians.md"), "w", encoding="utf-8").write(text)
    head = text.split("\n---")[0]
    print("[real] 표지 머리:\n" + "\n".join(head.split("\n")[:12]))
    for want in ("Commentary on Philippians, Colossians, and Thessalonians",
                 "Calvin, John (1509-1564)",
                 "Christian Classics Ethereal Library",
                 "non-commercial purposes"):
        if want not in head:
            print("  !! 업로드 표지 누락: " + want)
            ok = False
    if "Table of Contents" in head or "Translator's Preface 11" in head:
        print("  !! 목차 페이지가 표지에 섞임")
        ok = False
    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

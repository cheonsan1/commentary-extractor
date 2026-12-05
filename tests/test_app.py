#!/usr/bin/env python3
"""브라우저 없이 app.js 를 DOM 스텁 + QuickJS 로 실행해 UI 흐름과 내보내기를 검증한다."""
import json
import os
import sys
import zipfile

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tests", "out")
os.makedirs(OUT, exist_ok=True)

MANIFEST = os.path.join(ROOT, "data", "manifest.json")


def build_ctx():
    ctx = quickjs.Context()
    ctx.eval("var window = this; var globalThis = this;")
    ctx.eval("var setTimeout = function(f){ return 0; }; var clearTimeout = function(){};")
    ctx.eval(open(os.path.join(ROOT, "tests", "dom_stub.js"), encoding="utf-8").read())
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    ctx.set("HTML", html)
    ctx.eval("document.body = __dom.parseHTML(HTML)")

    # fetch 스텁: 로컬 data/ 에서 읽는다
    ctx.eval("""
      var __fetchMap = {};
      function fetch(url){
        return new Promise(function(res, rej){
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


def feed_book(ctx, cid, book_id):
    path = os.path.join(ROOT, "data", cid, book_id + ".json")
    ctx.set("BODY", open(path, encoding="utf-8").read())
    ctx.set("URLX", json.dumps(f"data/{cid}/{book_id}.json"))
    ctx.eval("__setFetch(JSON.parse(URLX), BODY);")


def blob_bytes(ctx, idx):
    kind = ctx.eval("typeof __downloads[%d].parts[0]" % idx)
    if kind == "string":
        return ctx.eval("__downloads[%d].parts[0]" % idx).encode("utf-8")
    return bytes(json.loads(ctx.eval("JSON.stringify(Array.from(__downloads[%d].parts[0]))" % idx)))


def js(ctx, code):
    return ctx.eval(code)


def flush(ctx, n=400):
    """QuickJS 의 마이크로태스크 큐를 비운다."""
    for _ in range(n):
        if not ctx.execute_pending_job():
            break


def tick(ctx, n=3):
    flush(ctx)


def main():
    ok = True
    ctx = build_ctx()
    flush(ctx)
    tick(ctx)

    # 홈: 주석 카드 3개
    n = js(ctx, "document.getElementById('commentaryList').children.length")
    print("[home] commentary cards:", n)
    if n != 3:
        print("  !! expected 3"); ok = False
    names = js(ctx, "document.getElementById('commentaryList').children.map(function(c){return c.textContent}).join(' | ')")
    print("[home]", names[:200])

    # 칼빈 선택 → 책 목록
    js(ctx, "document.getElementById('commentaryList').children[0].click()")
    flush(ctx); tick(ctx)
    print("[books] title:", js(ctx, "document.getElementById('pageTitle').textContent"))
    ot = js(ctx, """(function(){
      var g=document.getElementById('testamentOT').children[1];
      return g.children.map(function(b){return b.textContent + (b.disabled?'(X)':'');}).join(',');
    })()""")
    print("[books] OT:", ot[:260])
    if "출애굽기40장" not in ot.replace(" ", ""):
        print("  !! exodus not selectable"); ok = False

    # 창세기 선택 → 장 화면
    feed_book(ctx, "calvin", "genesis")
    js(ctx, """(function(){
      var g=document.getElementById('testamentOT').children[1];
      for (var i=0;i<g.children.length;i++){ if (g.children[i].textContent.indexOf('창세기')===0){ g.children[i].click(); return; } }
    })()""")
    flush(ctx); tick(ctx)
    print("[chapters] title:", js(ctx, "document.getElementById('pageTitle').textContent"))
    print("[chapters] start options:", js(ctx, "document.getElementById('startCh').children.length"))
    print("[chapters] hint:", js(ctx, "document.getElementById('fileNameHint').textContent"))
    if js(ctx, "document.getElementById('startCh').children.length") != 50:
        print("  !! expected 50 chapter options"); ok = False

    # 범위 1-2장, docx 합본 다운로드
    js(ctx, """(function(){
      var s=document.getElementById('startCh'), e=document.getElementById('endCh');
      s.value='0'; s.onchange && s.onchange();
      e.value='1'; e.onchange && e.onchange();
    })()""")
    flush(ctx); tick(ctx)
    print("[chapters] range hint:", js(ctx, "document.getElementById('fileNameHint').textContent"))

    js(ctx, """(function(){
      var seg=document.getElementById('formatSeg'); seg.children[1].dispatch('click',{target:seg.children[1]});
    })()""")
    flush(ctx)
    print("[format] now:", js(ctx, "document.getElementById('fileNameHint').textContent"))
    js(ctx, "document.getElementById('downloadBtn').click()")
    flush(ctx); tick(ctx)
    size = js(ctx, "__downloads.length")
    print("[download] blobs:", size)
    if not size:
        print("  !! nothing downloaded"); ok = False
        js(ctx, "0")
    else:
        raw = blob_bytes(ctx, 0)
        p = os.path.join(OUT, "app_calvin_genesis_1-2.docx")
        open(p, "wb").write(raw)
        with zipfile.ZipFile(p) as z:
            print("[download] docx entries:", len(z.namelist()), "test:", z.testzip())
            doc = z.read("word/document.xml").decode("utf-8")
            print("[download] korean heading in docx:", "창세기 1장" in doc, "| size KB:", len(raw) // 1024)

    # 형식 .md + 장별 ZIP
    js(ctx, """(function(){
      var seg=document.getElementById('formatSeg'); seg.children[0].dispatch('click',{target:seg.children[0]});
      var m=document.getElementById('modeSeg'); m.children[1].dispatch('click',{target:m.children[1]});
    })()""")
    flush(ctx)
    print("[format] hint:", js(ctx, "document.getElementById('fileNameHint').textContent"))
    js(ctx, "document.getElementById('downloadBtn').click()")
    flush(ctx); tick(ctx)
    total = js(ctx, "__downloads.length")
    print("[download] blobs now:", total)
    if total < 2:
        print("  !! zip not produced"); ok = False
    else:
        zp = os.path.join(OUT, "app_calvin_genesis_zip.zip")
        open(zp, "wb").write(blob_bytes(ctx, total - 1))
        with zipfile.ZipFile(zp) as z:
            print("[download] zip entries:", z.namelist(), "test:", z.testzip())

    # 미리보기
    js(ctx, "document.getElementById('previewBtn').click()")
    flush(ctx); tick(ctx)
    prev = js(ctx, "document.getElementById('preview').hidden")
    print("[preview] hidden?", prev, "| chars:", js(ctx, "document.getElementById('preview').textContent.length"))

    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

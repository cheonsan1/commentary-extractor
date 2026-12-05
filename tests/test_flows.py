#!/usr/bin/env python3
"""주석 3종·조화주석·.doc 형식·큰 책(시편) 내보내기 검증."""
import json
import os
import sys
import time
import zipfile

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tests", "out")
os.makedirs(OUT, exist_ok=True)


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


def flush(ctx, n=3000):
    for _ in range(n):
        if not ctx.execute_pending_job():
            break


def feed(ctx, cid, book):
    p = os.path.join(ROOT, "data", cid, book + ".json")
    ctx.set("BODY", open(p, encoding="utf-8").read())
    ctx.set("K", json.dumps(f"data/{cid}/{book}.json"))
    ctx.eval("__setFetch(JSON.parse(K), BODY);")


def blob_text(ctx, idx):
    kind = ctx.eval("typeof __downloads[%d].parts[0]" % idx)
    if kind == "string":
        return ctx.eval("__downloads[%d].parts[0]" % idx)
    return bytes(json.loads(ctx.eval("JSON.stringify(Array.from(__downloads[%d].parts[0]))" % idx)))


def pick_book(ctx, ko_name):
    return ctx.eval("""(function(){
      var zones=[document.getElementById('testamentOT'), document.getElementById('testamentNT')];
      for (var z=0; z<zones.length; z++){
        var grids = zones[z].children.filter(function(c){return c.classList.contains('bookgrid');});
        for (var g=0; g<grids.length; g++){
          var bs = grids[g].children;
          for (var i=0;i<bs.length;i++){
            var t = bs[i].textContent;
            if (t.indexOf(%s) === 0) { bs[i].click(); return t; }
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


def click_download(ctx):
    before = ctx.eval("__downloads.length")
    ctx.eval("document.getElementById('downloadBtn').click()")
    flush(ctx)
    return ctx.eval("__downloads.length") > before


def main():
    ok = True
    ctx = build_ctx()
    flush(ctx)

    # ---------------- 카일·델리치: 책 수·창세기 1장
    ctx.eval("document.getElementById('commentaryList').children[1].click()")
    flush(ctx)
    print("[kd] title:", ctx.eval("document.getElementById('pageTitle').textContent"))
    ot = ctx.eval("""(function(){
      var g=document.getElementById('testamentOT').children[1];
      return g.children.length;
    })()""")
    print("[kd] OT book buttons:", ot, "| disabled:",
          ctx.eval("""(function(){
      var g=document.getElementById('testamentOT').children[1];
      return g.children.filter(function(b){return b.disabled}).length;
    })()"""))
    feed(ctx, "kd", "genesis")
    print("[kd] pick:", pick_book(ctx, "창세기"))
    flush(ctx)
    print("[kd] chapters:", ctx.eval("document.getElementById('startCh').children.length"))
    set_range(ctx, 1, 1)  # 0=서론, 1=1장
    set_mode(ctx, 1, 0)
    if not click_download(ctx):
        print("  !! kd docx download failed"); ok = False
    else:
        raw = blob_text(ctx, ctx.eval("__downloads.length") - 1)
        p = os.path.join(OUT, "app_kd_genesis_1.docx")
        open(p, "wb").write(raw)
        with zipfile.ZipFile(p) as z:
            doc = z.read("word/document.xml").decode("utf-8")
            print("[kd] docx ok:", "Genesis 1" in doc or "창세기 1장" in doc, "| KB", len(raw) // 1024)

    # ---------------- 매튜 헨리: 66권 + .doc 형식
    ctx.eval("document.getElementById('backBtn').click()")   # books
    flush(ctx)
    ctx.eval("document.getElementById('backBtn').click()")   # home
    flush(ctx)
    ctx.eval("document.getElementById('commentaryList').children[2].click()")
    flush(ctx)
    print("[mh] title:", ctx.eval("document.getElementById('pageTitle').textContent"))
    cnt = ctx.eval("""(function(){
      var a=document.getElementById('testamentOT').children[1].children.length;
      var b=document.getElementById('testamentNT').children[1].children.length;
      return a + b;
    })()""")
    print("[mh] book buttons:", cnt)
    if cnt != 66:
        print("  !! expected 66"); ok = False
    feed(ctx, "mh", "1john")
    print("[mh] pick:", pick_book(ctx, "요한일서"))
    flush(ctx)
    print("[mh] chapters:", ctx.eval("document.getElementById('startCh').children.length"))
    set_range(ctx, 0, 1)
    set_mode(ctx, 2, 0)   # .doc
    if not click_download(ctx):
        print("  !! mh doc download failed"); ok = False
    else:
        text = blob_text(ctx, ctx.eval("__downloads.length") - 1)
        has_bom = text.startswith("\ufeff")
        print("[mh] .doc BOM:", has_bom, "| chars:", len(text), "| head:", text[:60].replace("\n", " "))
        if not has_bom or "<html" not in text:
            print("  !! doc malformed"); ok = False

    # ---------------- 칼빈 율법 조화주석(출애굽기)
    ctx.eval("document.getElementById('backBtn').click()")
    flush(ctx)
    ctx.eval("document.getElementById('backBtn').click()")
    flush(ctx)
    ctx.eval("document.getElementById('commentaryList').children[0].click()")
    flush(ctx)
    feed(ctx, "calvin", "exodus")
    print("[calvin] pick:", pick_book(ctx, "출애굽기"))
    flush(ctx)
    print("[calvin] exodus chapters:", ctx.eval("document.getElementById('startCh').children.length"))
    print("[calvin] source badge:", ctx.eval("""(function(){
      var h=document.getElementById('chapterHead');
      return h.children.map(function(c){return c.textContent}).join(' | ');
    })()"""))
    set_range(ctx, 2, 3)   # 3-4장
    set_mode(ctx, 0, 1)    # md 장별 zip
    if not click_download(ctx):
        print("  !! exodus zip failed"); ok = False
    else:
        raw = blob_text(ctx, ctx.eval("__downloads.length") - 1)
        zp = os.path.join(OUT, "app_calvin_exodus_3-4.zip")
        open(zp, "wb").write(raw)
        with zipfile.ZipFile(zp) as z:
            names = z.namelist()
            print("[calvin] zip:", names)
            txt = z.read(names[0]).decode("utf-8")
            print("[calvin] exodus 3 content head:", txt[:120].replace("\n", " "))
            if "출애굽기 3:1-5" not in txt and "Exodus 3:1-5" not in txt:
                print("  !! harmony section heading missing"); ok = False

    # ---------------- 큰 책(시편 150장) 성능
    ctx.eval("document.getElementById('backBtn').click()")
    flush(ctx)
    feed(ctx, "calvin", "psalms")
    print("[psalms] pick:", pick_book(ctx, "시편"))
    flush(ctx)
    set_range(ctx, 0, 149)
    set_mode(ctx, 0, 0)
    t0 = time.time()
    if not click_download(ctx):
        print("  !! psalms download failed"); ok = False
    else:
        raw = blob_text(ctx, ctx.eval("__downloads.length") - 1)
        p = os.path.join(OUT, "app_calvin_psalms_all.md")
        open(p, "wb").write(raw.encode("utf-8") if isinstance(raw, str) else raw)
        print("[psalms] 150 chapters md bytes:", len(raw), "| %.1fs" % (time.time() - t0))

    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

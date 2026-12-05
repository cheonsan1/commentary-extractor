#!/usr/bin/env python3
"""'직접 PDF 올리기' 흐름 검증 — 가짜 PDF(pdf.js 대체)로 목차 인덱싱·본문 추출·내보내기."""
import json
import os
import sys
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
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    ctx.set("HTML", html)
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


def flush(ctx, n=2000):
    for _ in range(n):
        if not ctx.execute_pending_job():
            break


def blob_bytes(ctx, idx):
    kind = ctx.eval("typeof __downloads[%d].parts[0]" % idx)
    if kind == "string":
        return ctx.eval("__downloads[%d].parts[0]" % idx).encode("utf-8")
    return bytes(json.loads(ctx.eval("JSON.stringify(Array.from(__downloads[%d].parts[0]))" % idx)))


FAKE = r"""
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
    ]},
    {title:'Translation of Habakkuk', dest:[{num:5, gen:0}], items:[
      {title:'Chapter 1', dest:[{num:5, gen:0}], items:[]}
    ]}
  ];
  window.__FAKE_PDF = {
    numPages: 8,
    getOutline: function(){ return Promise.resolve(outline); },
    getDestination: function(){ return Promise.resolve([{num:0, gen:0}]); },
    getPageIndex: function(ref){ return Promise.resolve(ref.num); },
    getPage: function(n){ return Promise.resolve(page(n)); }
  };
  pdfjsLib.getDocument = function(){ return { promise: Promise.resolve(window.__FAKE_PDF) }; };
})();
"""

FAKE_NOOUTLINE = r"""
(function(){
  function page(n, text){
    return { getTextContent: function(){
      return Promise.resolve({items: text.split('\n').map(function(s,i){
        return {str:s, transform:[1,0,0,1,72,700-i*14], width:200, hasEOL:true};
      })});
    }};
  }
  var pages = {
    1: 'COMMENTARY ON JONAH\nPreface\nThe prophet flees.',
    2: 'JONAH 1\nJonah 1:1\nNow the word of the Lord came.',
    3: 'JONAH 1\ncontinued text of chapter one.',
    4: 'JONAH 2\nJonah 2:1\nThen Jonah prayed.',
    5: 'JONAH 3\nJonah 3:1\nAnd the word came again.',
    6: 'JONAH 4\nJonah 4:1\nBut it displeased Jonah.'
  };
  window.__FAKE_PDF2 = {
    numPages: 6,
    getOutline: function(){ return Promise.resolve(null); },
    getPage: function(n){ return Promise.resolve(page(n, pages[n] || '')); }
  };
  pdfjsLib.getDocument = function(){ return { promise: Promise.resolve(window.__FAKE_PDF2) }; };
})();
"""


def main():
    ok = True
    ctx = build_ctx()
    flush(ctx)
    ctx.eval(FAKE)

    # 1) 목차 기반 인덱싱
    ctx.eval("""
      (function(){
        var inp = document.getElementById('fileInput');
        inp.files = [{ name:'habakkuk.pdf', size:1234, lastModified:1, type:'application/pdf',
                       arrayBuffer: function(){ return Promise.resolve(new ArrayBuffer(8)); } }];
        document.getElementById('uploadBtn').click();
        if (inp.onchange) inp.onchange();
      })();
    """)
    flush(ctx)
    title = ctx.eval("document.getElementById('pageTitle').textContent")
    print("[upload] title:", title)
    ot = ctx.eval("""(function(){
      var g=document.getElementById('testamentOT').children[1];
      return g.children.map(function(b){return b.textContent}).join(',');
    })()""")
    print("[upload] books:", ot)
    if "하박국" not in ot:
        print("  !! habakkuk not detected"); ok = False

    # 2) 책 선택 → 장 목록
    ctx.eval("""(function(){
      var g=document.getElementById('testamentOT').children[1];
      for (var i=0;i<g.children.length;i++){ if (g.children[i].textContent.indexOf('하박국')===0) { g.children[i].click(); return; } }
    })()""")
    flush(ctx)
    print("[upload] chapter options:", ctx.eval("document.getElementById('startCh').children.length"))
    print("[upload] labels:", ctx.eval("""(function(){
      var s=document.getElementById('startCh');
      return s.children.map(function(o){return o.textContent}).join(' / ');
    })()"""))

    # 3) 1-2장 Markdown 합본 다운로드
    ctx.eval("""(function(){
      var s=document.getElementById('startCh'), e=document.getElementById('endCh');
      s.value='0'; s.onchange && s.onchange(); e.value='1'; e.onchange && e.onchange();
      var seg=document.getElementById('formatSeg'); seg.children[0].dispatch('click',{target:seg.children[0]});
      var m=document.getElementById('modeSeg'); m.children[0].dispatch('click',{target:m.children[0]});
    })()""")
    flush(ctx)
    ctx.eval("document.getElementById('downloadBtn').click()")
    flush(ctx)
    n = ctx.eval("__downloads.length")
    if not n:
        print("  !! no download"); ok = False
    else:
        raw = blob_bytes(ctx, n - 1)
        open(os.path.join(OUT, "upload_habakkuk.md"), "wb").write(raw)
        text = raw.decode("utf-8")
        print("[upload] md chars:", len(text))
        print(text[:400].replace("\n", " | "))
        if "This is the body of page 1" not in text:
            print("  !! page text missing"); ok = False

    # 4) 목차 없는 PDF → 본문 패턴 인덱싱
    ctx.eval(FAKE_NOOUTLINE)
    ctx.eval("""(function(){
      var inp = document.getElementById('fileInput');
      inp.files = [{ name:'jonah.pdf', size:99, lastModified:2, type:'application/pdf',
                     arrayBuffer: function(){ return Promise.resolve(new ArrayBuffer(8)); } }];
      document.getElementById('uploadBtn').click();
      if (inp.onchange) inp.onchange();
    })()""")
    flush(ctx)
    print("[text-index] title:", ctx.eval("document.getElementById('pageTitle').textContent"))
    ot2 = ctx.eval("""(function(){
      var g=document.getElementById('testamentOT').children[1];
      return g.children.map(function(b){return b.textContent}).join(',');
    })()""")
    print("[text-index] books:", ot2)
    if "요나" not in ot2:
        print("  !! jonah not detected by text"); ok = False

    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

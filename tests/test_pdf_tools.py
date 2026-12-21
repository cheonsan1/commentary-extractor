#!/usr/bin/env python3
"""PDF 개선 검증 — 확장된 장 표제 탐지 · 직접 페이지 범위 나누기 · N쪽 분할 · 스캔 PDF 감지와 OCR.

가짜 PDF(pdf.js 대체)로 브라우저 없이(QuickJS + DOM 스텁) 확인한다.
 1) CE.genericHeading / CE.indexFromText 확장 패턴: 1장 · 제1장 · 제1부 · Chapter 1 · Part 2 · I. · 서론 · 프롤로그 · 부록
 2) CE.indexFromOutline 일반 책 목차 → '_sections' 책
 3) 목차·표제 없는 텍스트 PDF → 'PDF 페이지 직접 나누기' 화면 (막힘 없음)
 4) 직접 범위 입력(1-2, 3-4) → 범위별 장 · 내려받기(.md)
 5) N쪽 단위 분할(2쪽씩)
 6) 스캔(이미지) PDF 감지 → 안내·OCR 선택 범위 실행(가짜 Tesseract) → 글자 추출
"""
import json
import os
import sys

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def build_ctx():
    ctx = quickjs.Context()
    ctx.eval("var window = this; var globalThis = this;")
    ctx.eval("var setTimeout = function(f){ return 0; }; var clearTimeout = function(){};")
    ctx.eval(open(os.path.join(ROOT, 'tests', 'dom_stub.js'), encoding='utf-8').read())
    ctx.set('HTML', open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read())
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
      window.history = { replaceState: function(){} };
      window.location = { pathname: '/commentary-extractor/', search: '', hash: '' };
    """)
    ctx.eval(open(os.path.join(ROOT, 'assets', 'lib.js'), encoding='utf-8').read())
    ctx.set('MAN', open(os.path.join(ROOT, 'data', 'manifest.json'), encoding='utf-8').read())
    ctx.eval("__setFetch('data/manifest.json', MAN);")
    ctx.eval(open(os.path.join(ROOT, 'assets', 'app.js'), encoding='utf-8').read())
    return ctx


def flush(ctx, n=300000):
    for _ in range(n):
        if not ctx.execute_pending_job():
            break


def upload_pdf(ctx, pages, name='test.pdf'):
    ctx.set('PAGES', json.dumps(pages))
    ctx.set('PNAME', json.dumps(name))
    ctx.eval("""
      (function(){
        var P = JSON.parse(PAGES);
        function mkpage(n, lines){
          return {
            getTextContent: function(){
              return Promise.resolve({items: lines.map(function(s,i){
                return {str:s, transform:[1,0,0,1,72,700-i*14], width:200, hasEOL:true};
              })});
            },
            getViewport: function(o){ return {width:600*(o&&o.scale||1), height:800*(o&&o.scale||1)}; },
            render: function(o){ return {promise: Promise.resolve()}; }
          };
        }
        var total = Object.keys(P).length;
        var fake = {
          numPages: total,
          getOutline: function(){ return Promise.resolve(null); },
          getPage: function(n){ return Promise.resolve(mkpage(n, P[n] || [])); }
        };
        pdfjsLib.getDocument = function(){ return { promise: Promise.resolve(fake) }; };
        var inp = document.getElementById('fileInput');
        inp.files = [{ name: JSON.parse(PNAME), size: 1234, lastModified: 5, type: 'application/pdf',
                       arrayBuffer: function(){ return Promise.resolve(new ArrayBuffer(8)); } }];
        document.getElementById('uploadBtn').click();
        if (inp.onchange) inp.onchange();
      })();
    """)
    flush(ctx)


def click_book(ctx, text):
    ctx.set('BTN_TEXT', text)
    return ctx.eval("""(function(){
      var zones=[document.getElementById('testamentOT'), document.getElementById('testamentNT')];
      for (var z=0; z<zones.length; z++){
        var cs = zones[z].children;
        for (var i=0;i<cs.length;i++){
          if (cs[i].classList.contains('bookgrid')) {
            for (var j=0;j<cs[i].children.length;j++){
              var b = cs[i].children[j];
              if (!BTN_TEXT || b.textContent.indexOf(BTN_TEXT) === 0) { b.click(); return b.textContent; }
            }
          }
        }
      }
      return null;
    })()""")


def last_bytes(ctx):
    kind = ctx.eval("typeof __downloads[__downloads.length-1].parts[0]")
    if kind == 'string':
        return ctx.eval("__downloads[__downloads.length-1].parts[0]").encode('utf-8')
    return bytes(json.loads(ctx.eval("JSON.stringify(Array.from(__downloads[__downloads.length-1].parts[0]))")))


def main():
    ok = True
    ctx = build_ctx()
    flush(ctx)

    # 1) 확장 장 표제 패턴
    pats = ['1장. 첫 번째 이야기', '제2장 시작', '제 2 부. 둘째 부분', 'Chapter 7', 'Part 2: Upper Room',
            'I. 로마 숫자 장', '서론', '프롤로그. 시작하며', '부록 1. 실천', '나가는 말']
    ctx.set('PATS', json.dumps(pats))
    got = json.loads(ctx.eval("JSON.stringify(JSON.parse(PATS).map(function(p){ return CE.genericHeading(p) ? true : false; }))"))
    print("[genericHeading]", list(zip(pats, got)))
    if not all(got):
        print("  !! some generic headings not detected"); ok = False
    negs = ['나의 책', '마음을 여는 묵상 질문', '행복한 하루', '바울은 고린도후서 10장에서 말한다']
    ctx.set('NEGS', json.dumps(negs))
    neg = json.loads(ctx.eval("JSON.stringify(JSON.parse(NEGS).map(function(p){ return !!CE.genericHeading(p); }))"))
    if any(neg):
        print("  !! false positive generic heading:", [n for n, v in zip(negs, neg) if v]); ok = False
    # 한국어 책 이름 오인 방지
    ctx.set('BOOKS', json.dumps(['사도행전 2장', '마가복음 1장', '나의 책', '마음을 여는']))
    fbooks = json.loads(ctx.eval("JSON.stringify(JSON.parse(BOOKS).map(function(s){ return CE.findBook(s); }))"))
    print("[findBook]", list(zip(json.loads(ctx.get('BOOKS')), fbooks)))
    if fbooks[:2] != ['acts', 'mark'] or fbooks[2] is not None or fbooks[3] is not None:
        print("  !! Korean book detection wrong"); ok = False

    # 2) indexFromText 일반 책
    pages = {
        "1": ["프롤로그. 시작하며", "첫 문단입니다."],
        "2": ["1장. 첫 번째 장", "본문 2쪽"],
        "3": ["이어지는 본문 3쪽"],
        "4": ["제 2 부. 둘째 부분", "본문 4쪽"],
        "5": ["I. 로마 숫자 장", "본문 5쪽"],
        "6": ["서론", "본문 6쪽"],
    }
    ctx.set('PAGES', json.dumps(pages))
    res = json.loads(ctx.eval("JSON.stringify(CE.indexFromText(Object.keys(JSON.parse(PAGES)).map(function(k){return {page:+k, text:JSON.parse(PAGES)[k].join('\\n')};})))"))
    labels = [c['label'] for b in res for c in b['chapters']]
    print("[indexFromText]", res[0]['id'] if res else None, labels)
    if not res or res[0]['id'] != '_sections' or labels != ['프롤로그. 시작하며', '1장. 첫 번째 장', '제 2 부. 둘째 부분', 'I. 로마 숫자 장', '서론']:
        print("  !! indexFromText generic wrong"); ok = False

    # 2b) indexFromOutline 일반 책 목차
    ctx.set('TOC', json.dumps([[1, '1장. 시작', 1], [1, '2장. 계속', 5], [1, '서론', 9]]))
    res2 = json.loads(ctx.eval("JSON.stringify(CE.indexFromOutline(JSON.parse(TOC)))"))
    print("[indexFromOutline generic]", [(b['id'], [c['label'] for c in b['chapters']]) for b in res2])
    if not res2 or res2[0]['id'] != '_sections' or [c['label'] for c in res2[0]['chapters']] != ['1장. 시작', '2장. 계속', '서론']:
        print("  !! indexFromOutline generic wrong"); ok = False

    # 3) 앱 흐름 — 확장 장 탐지로 자동 인덱싱
    upload_pdf(ctx, pages, 'generic.pdf')
    books = ctx.eval("document.getElementById('testamentOT').textContent")
    print("[app generic] screenBooks hidden:", ctx.eval("document.getElementById('screenBooks').hidden"), "| books:", books[:80])
    if ctx.eval("document.getElementById('screenBooks').hidden") is not False or '찾은 장' not in books:
        print("  !! generic pdf auto index failed"); ok = False
    click_book(ctx, '찾은 장'); flush(ctx)
    labels = ctx.eval("document.getElementById('startCh').children.map(function(o){return o.textContent}).join(' | ')")
    if labels != '프롤로그. 시작하며 | 1장. 첫 번째 장 | 제 2 부. 둘째 부분 | I. 로마 숫자 장 | 서론':
        print("  !! generic pdf chapter labels wrong:", labels); ok = False
    hint = ctx.eval("document.getElementById('fileNameHint').textContent")
    print("[app generic] hint:", hint)
    if 'PDF주석_페이지_1-6.md' not in hint:
        print("  !! generic pdf filename wrong"); ok = False
    ctx.eval("document.getElementById('downloadBtn').click()"); flush(ctx)
    md = last_bytes(ctx).decode('utf-8')
    body = md[md.find('## '):]
    if '## 프롤로그. 시작하며' not in body or '## I. 로마 숫자 장' not in body or '본문 5쪽' not in md:
        print("  !! generic pdf md wrong"); ok = False
    print("[app generic] md:", body[:120].replace('\n', ' | '))

    # 4) 목차·표제 없는 텍스트 PDF → 페이지 나누기 화면
    plain = {
        "1": ["This is a plain document without any chapter headings.", "Page one body."],
        "2": ["Page two body text continues."],
        "3": ["Page three body text."],
        "4": ["Page four body text."],
        "5": ["Page five body text."],
        "6": ["Page six body text."],
    }
    # 한 번 더 ctx 홈으로 (reload 대신 home 복귀)
    ctx.eval("document.getElementById('backBtn').click(); document.getElementById('backBtn').click(); document.getElementById('backBtn').click();")
    flush(ctx)
    upload_pdf(ctx, plain, 'plain.pdf')
    print("[tools] hidden:", ctx.eval("document.getElementById('screenPdfTools').hidden"),
          "| head:", ctx.eval("document.getElementById('screenPdfTools').children[0].children[0].textContent"))
    if ctx.eval("document.getElementById('screenPdfTools').hidden") is not False:
        print("  !! tools screen not shown"); ok = False
    if '목차와 장 표제를 찾지 못했습니다' not in ctx.eval("document.getElementById('screenPdfTools').textContent"):
        print("  !! noindex notice missing"); ok = False
    # 오류: 범위 밖
    ctx.eval("document.getElementById('pdfRangeInput').value='9-12'; document.getElementById('pdfRangeApply').click()")
    flush(ctx)
    err = ctx.eval("document.getElementById('pdfRangeError').textContent")
    if '1~6' not in err:
        print("  !! bounds error wrong:", err); ok = False
    # 정상 범위
    ctx.eval("document.getElementById('pdfRangeInput').value='1-2, 3-4'; document.getElementById('pdfRangeApply').click()")
    flush(ctx)
    if ctx.eval("document.getElementById('screenBooks').hidden") is not False or '페이지 범위' not in ctx.eval("document.getElementById('testamentOT').textContent"):
        print("  !! manual ranges did not reach books"); ok = False
    click_book(ctx, '페이지 범위'); flush(ctx)
    labels = ctx.eval("document.getElementById('startCh').children.map(function(o){return o.textContent}).join(' | ')")
    print("[manual] chapters:", labels)
    if labels != '1–2쪽 | 3–4쪽':
        print("  !! manual range labels wrong"); ok = False
    ctx.eval("""(function(){ var s=document.getElementById('startCh'), e=document.getElementById('endCh');
      s.value='0'; s.onchange&&s.onchange(); e.value='1'; e.onchange&&e.onchange(); })()""")
    ctx.eval("document.getElementById('downloadBtn').click()"); flush(ctx)
    md = last_bytes(ctx).decode('utf-8')
    if '## 1–2쪽' not in md or '## 3–4쪽' not in md or 'This is a plain document' not in md or 'Page four body text' not in md:
        print("  !! manual md wrong:", md[md.find('## '):][:200]); ok = False
    print("[manual] md:", md[md.find('## '):][:120].replace('\n', ' | '))

    # 5) N쪽 단위 분할
    upload_pdf(ctx, plain, 'plain2.pdf')
    ctx.eval("document.getElementById('pdfSplitN').value='2'; document.getElementById('pdfSplitApply').click()")
    flush(ctx)
    click_book(ctx, '페이지 범위'); flush(ctx)
    labels = ctx.eval("document.getElementById('startCh').children.map(function(o){return o.textContent}).join(' | ')")
    print("[split] chapters:", labels)
    if labels != '1–2쪽 | 3–4쪽 | 5–6쪽':
        print("  !! split every N wrong"); ok = False

    # 6) 스캔 PDF 감지 + OCR
    scanned = {"1": [], "2": [], "3": []}
    upload_pdf(ctx, scanned, 'scanned.pdf')
    if ctx.eval("document.getElementById('screenPdfTools').hidden") is not False:
        print("  !! scanned pdf tools not shown"); ok = False
    info = ctx.eval("document.getElementById('screenPdfTools').children[0].children[0].textContent")
    print("[scanned] head:", info)
    if '스캔' not in info:
        print("  !! scanned not detected"); ok = False
    # 스캔 안내문 + OCR 옵션
    txt = ctx.eval("document.getElementById('screenPdfTools').textContent")
    if 'OCR' not in txt or ctx.eval("document.getElementById('pdfOcrLang').children.length") != 3:
        print("  !! OCR panel missing"); ok = False
    # 가짜 canvas·Tesseract 로 OCR 범위 1-2 실행
    ctx.eval("""
      document.createElement = (function(orig){
        return function(tag){
          var e = orig(tag);
          if (String(tag).toLowerCase() === 'canvas') {
            e.getContext = function(){ return { fillStyle:'', fillRect:function(){} }; };
          }
          return e;
        };
      })(document.createElement);
      window.__ocrLangs = []; window.__ocrCalls = 0;
      window.Tesseract = {
        createWorker: function(langs, oem, opts){
          window.__ocrLangs.push(langs);
          var seq = ['1장. 스캔 첫 장\\nOCR 본문 1쪽', '이어지는 OCR 본문 2쪽'];
          return Promise.resolve({
            recognize: function(canvas){ var t = seq[window.__ocrCalls] || ''; window.__ocrCalls++; return Promise.resolve({ data: { text: t } }); },
            terminate: function(){ return Promise.resolve(); }
          });
        }
      };
      document.getElementById('pdfOcrRange').value='1-2';
      document.getElementById('pdfOcrLang').value='kor+eng';
      document.getElementById('pdfOcrBtn').click();
    """)
    flush(ctx)
    print("[ocr] langs:", ctx.eval("JSON.stringify(window.__ocrLangs)"), "calls:", ctx.eval("window.__ocrCalls"),
          "| toast:", ctx.eval("document.getElementById('toast').textContent"))
    if ctx.eval("window.__ocrCalls") != 2 or ctx.eval("document.getElementById('screenBooks').hidden") is not False:
        print("  !! OCR flow did not finish/index"); ok = False
    click_book(ctx, '찾은 장'); flush(ctx)
    labels = ctx.eval("document.getElementById('startCh').children.map(function(o){return o.textContent}).join(' | ')")
    print("[ocr] chapters:", labels)
    if labels != '1장. 스캔 첫 장':
        print("  !! OCR chapter labels wrong"); ok = False
    ctx.eval("document.getElementById('downloadBtn').click()"); flush(ctx)
    md = last_bytes(ctx).decode('utf-8')
    if '1장. 스캔 첫 장' not in md or 'OCR 본문 1쪽' not in md or '이어지는 OCR 본문 2쪽' not in md:
        print("  !! OCR md wrong:", md[md.find('## '):][:200]); ok = False
    print("[ocr] md:", md[md.find('## '):][:150].replace('\n', ' | '))

    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

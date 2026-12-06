#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""성경 본문(역본) 화면 흐름 검증 — DOM 스텁 + QuickJS 로 app.js 를 실행한다.

  · 첫 화면의 '성경 본문' 카드 → 새 화면
  · 본문 입력 감지(창세기/마태복음)에 따른 역본 선택 가능/불가
  · 파일 이름 미리보기 · 비교표 옵션 · 한국어/영어 전환
실제 본문 가져오기(HTML 파싱)는 브라우저 E2E 로 확인한다.
"""
import json
import os
import sys

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

failures = []


def check(cond, msg):
    print(("  ok   " if cond else "  FAIL ") + msg)
    if not cond:
        failures.append(msg)


def build_ctx():
    ctx = quickjs.Context()
    ctx.eval("var window = this; var globalThis = this;")
    ctx.eval("var setTimeout = function(f){ return 0; }; var clearTimeout = function(){};")
    ctx.eval("var __timers = [];")
    ctx.eval("setTimeout = function(f){ __timers.push(f); return 0; };")
    ctx.eval(open(os.path.join(ROOT, "tests", "dom_stub.js"), encoding="utf-8").read())
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    ctx.set("HTML", html)
    ctx.eval("document.body = __dom.parseHTML(HTML)")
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
    ctx.eval(open(os.path.join(ROOT, "assets", "bible.js"), encoding="utf-8").read())
    ctx.set("MAN", open(os.path.join(ROOT, "data", "manifest.json"), encoding="utf-8").read())
    ctx.eval("__setFetch('data/manifest.json', MAN);")
    ctx.eval(open(os.path.join(ROOT, "assets", "app.js"), encoding="utf-8").read())
    return ctx


def flush(ctx, n=300):
    for _ in range(n):
        if not ctx.execute_pending_job():
            break


def js(ctx, code):
    return ctx.eval(code)


def chip_state(ctx, box_id):
    return js(ctx, """(function(){
      var box = document.getElementById('%s');
      return box.children.map(function(l){
        var i = l.children[0];
        return (i.value || '') + (i.disabled ? ':off' : (i.checked ? ':on' : ':free'));
      }).join(' ');
    })()""" % box_id)


def main():
    ctx = build_ctx()
    flush(ctx)
    js(ctx, "__timers.length = 0")

    check(js(ctx, "!!document.getElementById('bibleBtn')"), "첫 화면에 '성경 본문' 카드")
    check(js(ctx, "document.getElementById('screenBible').hidden") is True, "새 화면은 처음에 숨김")

    # 카드 → 성경 본문 화면
    js(ctx, "document.getElementById('bibleBtn').click()")
    flush(ctx)
    check(js(ctx, "document.getElementById('screenBible').hidden") is False, "카드 누르면 성경 본문 화면")
    check(js(ctx, "document.getElementById('screenHome').hidden") is True, "첫 화면은 숨김")
    check(js(ctx, "document.getElementById('pageTitle').textContent") == "성경 본문",
          "화면 제목: " + js(ctx, "document.getElementById('pageTitle').textContent"))
    check(js(ctx, "document.getElementById('biblePassage').value") == "창세기 12",
          "기본 본문: " + js(ctx, "document.getElementById('biblePassage').value"))
    print("   chips:", chip_state(ctx, "bibleVersions"))
    st = chip_state(ctx, "bibleVersions")
    check("BHS:on" in st and "NA28:off" in st, "구약: BHS 선택 가능 · NA28 불가")
    check(js(ctx, "document.getElementById('bibleDetect').textContent").startswith("✓"),
          "입력 감지: " + js(ctx, "document.getElementById('bibleDetect').textContent"))
    hint = js(ctx, "document.getElementById('bibleFileHint').textContent")
    print("   hint:", hint)
    check("01_BHS_Genesis_12.docx" in hint and "외 3개" in hint, "파일 이름 미리보기(4개 역본)")

    # 신약으로 바꾸기
    js(ctx, """(function(){
      var inp = document.getElementById('biblePassage');
      inp.value = '마 1';
      inp.dispatch('input', {target: inp});
    })()""")
    js(ctx, "while(__timers.length) __timers.shift()();")
    flush(ctx)
    st = chip_state(ctx, "bibleVersions")
    print("   chips:", st)
    check("NA28:on" in st and "BHS:off" in st, "신약: NA28 선택 가능 · BHS 불가")
    hint = js(ctx, "document.getElementById('bibleFileHint').textContent")
    names = js(ctx, """(function(){
      var p = BV.parsePassage('마 1','ko').passage;
      return ['ESV','GAE','NA28','SAENEW'].map(function(k){
        return BV.versionFileName(BV.VERSION_BY_KEY[k], p, 'ko');
      }).join(' ');
    })()""")
    print("   names:", names)
    check("03_개역개정_마태복음_1.docx" in names and "04_NA28_마태복음_1.docx" in names,
          "신약 파일 이름: " + names)
    check("마태복음 1" in hint and "외 3개" in hint, "신약 미리보기: " + hint)

    # 절 범위
    js(ctx, """(function(){
      var inp = document.getElementById('biblePassage');
      inp.value = '요 3:16';
      inp.dispatch('input', {target: inp});
    })()""")
    js(ctx, "while(__timers.length) __timers.shift()();")
    flush(ctx)
    hint = js(ctx, "document.getElementById('bibleFileHint').textContent")
    check("요한복음 3:16" in hint and "_3_16.docx" in hint, "절 범위 미리보기: " + hint)

    # 오류 표시
    js(ctx, """(function(){
      var inp = document.getElementById('biblePassage');
      inp.value = 'xyz 3';
      inp.dispatch('input', {target: inp});
    })()""")
    js(ctx, "while(__timers.length) __timers.shift()();")
    flush(ctx)
    det = js(ctx, "document.getElementById('bibleDetect').textContent")
    check(det.startswith("⚠"), "잘못된 책 이름 안내: " + det)

    # 비교표 옵션
    js(ctx, """(function(){
      var cb = document.getElementById('bibleCmp');
      cb.checked = true;
      cb.dispatch('change', {target: cb});
    })()""")
    flush(ctx)
    check(js(ctx, "document.getElementById('bibleCmpBox').hidden") is False, "비교표 선택 상자 열림")
    print("   cmp chips:", chip_state(ctx, "bibleCmpVersions"))
    check(js(ctx, "document.getElementById('bibleCmpCount').textContent").startswith("("),
          "비교표 개수 표시: " + js(ctx, "document.getElementById('bibleCmpCount').textContent"))

    # 영어 모드
    js(ctx, "document.getElementById('langEn').click()")
    flush(ctx)
    check(js(ctx, "document.getElementById('biblePassageLabel').textContent") == "Passage",
          "영어 모드 라벨: " + js(ctx, "document.getElementById('biblePassageLabel').textContent"))
    check(js(ctx, "document.getElementById('bibleMake').textContent") == "Create version files",
          "영어 모드 버튼: " + js(ctx, "document.getElementById('bibleMake').textContent"))
    js(ctx, """(function(){
      var inp = document.getElementById('biblePassage');
      inp.value = '창세기 12';
      inp.dispatch('input', {target: inp});
    })()""")
    js(ctx, "while(__timers.length) __timers.shift()();")
    flush(ctx)
    hint = js(ctx, "document.getElementById('bibleFileHint').textContent")
    check("01_BHS_Genesis_12.docx" in hint and "and 3 more" in hint, "영어 모드 파일 이름: " + hint)

    # 뒤로
    js(ctx, "document.getElementById('backBtn').click()")
    flush(ctx)
    check(js(ctx, "document.getElementById('screenHome').hidden") is False, "뒤로 → 첫 화면")

    print()
    if failures:
        print("RESULT: FAIL (%d)" % len(failures))
        for f in failures:
            print("   - " + f)
        return 1
    print("RESULT: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""EPUB 직접 올리기 검증 — 합성 EPUB(작은 공개 테스트용)으로 모듈·화면 흐름을 확인한다.

1) EPUB2 toc.ncx: 메타데이터·목차 순서·HTML 구조 보존(제목/인용/목록/br/엔티티)
2) EPUB3 nav.xhtml: 중첩 목차·같은 파일 안 앵커 조각내기
3) 목차 없는 EPUB: spine 순서 + <title>/<h1> 제목
4) DRM(encryption.xml AES) 감지 / 글꼴 난독화만 있으면 통과
5) 화면 흐름: 업로드 → 장 체크·전체 선택·범위 선택 → .md/.docx/.doc/장별 ZIP/미리보기
"""
import io
import json
import os
import sys
import zipfile

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# --------------------------------------------------------------- 합성 EPUB
CHAPTERS = {
    's01.xhtml': '''<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter 1: Alpha</title></head>
<body><h1 id="top">Chapter 1: Alpha</h1>
<p>First paragraph of <strong>Alpha</strong> with <em>emphasis</em>.<br/>Second line after a break.</p>
<h2 id="sec2">A sub heading</h2>
<blockquote><p>A quoted sentence.</p></blockquote>
<ul><li>First item</li><li>Second item</li></ul>
<ol><li>Step one</li><li>Step two</li></ol>
<script>var hidden = "SHOULD NOT APPEAR";</script>
<style>.x{color:red}</style>
<p>Last &amp; final &mdash; with entity.</p></body></html>''',
    's02.xhtml': '''<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter 2: Beta</title></head>
<body><h1>Chapter 2: Beta</h1><p>Beta body text.</p></body></html>''',
    's03.xhtml': '''<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>부록: Gamma</title></head>
<body><h1>부록: Gamma</h1><p>감마 부록 본문입니다.</p></body></html>''',
}

CONTAINER = '''<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
 <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>'''

NCX = '''<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head/><docTitle><text>Tiny Test Book</text></docTitle>
<navMap>
<navPoint id="n1" playOrder="1"><navLabel><text>Chapter 1: Alpha</text></navLabel><content src="s01.xhtml"/></navPoint>
<navPoint id="n2" playOrder="2"><navLabel><text>Chapter 2: Beta</text></navLabel><content src="s02.xhtml"/></navPoint>
<navPoint id="n3" playOrder="3"><navLabel><text>부록: Gamma</text></navLabel><content src="s03.xhtml"/></navPoint>
</navMap></ncx>'''


def epub_files(kind='ok'):
    files = {
        'mimetype': 'application/epub+zip',
        'META-INF/container.xml': CONTAINER,
    }
    for n, s in CHAPTERS.items():
        files['OEBPS/' + n] = s
    if kind == 'nav':
        files['OEBPS/content.opf'] = '''<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title>Nav Test Book</dc:title><dc:creator>Test Author</dc:creator>
<dc:language>en</dc:language><dc:identifier id="BookId">urn:isbn:9780000000002</dc:identifier>
<dc:publisher>Test Press</dc:publisher><dc:rights>Public Domain</dc:rights>
<dc:description>A tiny EPUB3 navigation test.</dc:description></metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="s1" href="s01.xhtml" media-type="application/xhtml+xml"/>
<item id="s2" href="s02.xhtml" media-type="application/xhtml+xml"/>
<item id="s3" href="s03.xhtml" media-type="application/xhtml+xml"/>
</manifest>
<spine><itemref idref="s1"/><itemref idref="s2"/><itemref idref="s3"/></spine></package>'''
        files['OEBPS/nav.xhtml'] = '''<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
<nav epub:type="toc"><h1>Contents</h1><ol>
<li><a href="s01.xhtml#top">Chapter 1: Alpha</a>
  <ol><li><a href="s01.xhtml#sec2">A sub heading</a></li></ol></li>
<li><a href="s02.xhtml">Chapter 2: Beta</a></li>
<li><a href="s03.xhtml">부록: Gamma</a></li>
</ol></nav></body></html>'''
    elif kind == 'notoc':
        files['OEBPS/content.opf'] = '''<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="BookId">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title>No TOC Book</dc:title><dc:creator>Test Author</dc:creator>
<dc:language>en</dc:language></metadata>
<manifest>
<item id="s1" href="s01.xhtml" media-type="application/xhtml+xml"/>
<item id="s2" href="s02.xhtml" media-type="application/xhtml+xml"/>
<item id="s3" href="s03.xhtml" media-type="application/xhtml+xml"/>
</manifest>
<spine><itemref idref="s1"/><itemref idref="s2"/><itemref idref="s3"/></spine></package>'''
    else:
        files['OEBPS/content.opf'] = '''<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="BookId">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title>Tiny Test Book</dc:title><dc:creator>Test Author</dc:creator>
<dc:language>en</dc:language><dc:identifier id="BookId">urn:isbn:9780000000001</dc:identifier>
<dc:publisher>Test Press</dc:publisher><dc:rights>Public Domain</dc:rights>
<dc:description>A tiny EPUB2 test book.</dc:description></metadata>
<manifest>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
<item id="s1" href="s01.xhtml" media-type="application/xhtml+xml"/>
<item id="s2" href="s02.xhtml" media-type="application/xhtml+xml"/>
<item id="s3" href="s03.xhtml" media-type="application/xhtml+xml"/>
</manifest>
<spine toc="ncx"><itemref idref="s1"/><itemref idref="s2"/><itemref idref="s3"/></spine></package>'''
        files['OEBPS/toc.ncx'] = NCX
        if kind == 'drm':
            files['META-INF/encryption.xml'] = '''<?xml version="1.0" encoding="utf-8"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
<enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></enc:EncryptedData>
</encryption>'''
        if kind == 'fontobf':
            files['META-INF/encryption.xml'] = '''<?xml version="1.0" encoding="utf-8"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
<enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/></enc:EncryptedData>
</encryption>'''
    return files


def build_ctx():
    ctx = quickjs.Context()
    ctx.eval("var window = this; var globalThis = this;")
    ctx.eval("var setTimeout = function(f){ return 0; }; var clearTimeout = function(){};")
    ctx.eval(open(os.path.join(ROOT, 'tests', 'dom_stub.js'), encoding='utf-8').read())
    html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    ctx.set('HTML', html)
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
    ctx.eval(open(os.path.join(ROOT, 'assets', 'epub.js'), encoding='utf-8').read())
    ctx.eval("""
      var ZMAP = {};
      var MOCKZIP = {
        files: {},
        file: function(p){
          if (!Object.prototype.hasOwnProperty.call(ZMAP, p)) return null;
          return { dir:false, async: function(){ return Promise.resolve(ZMAP[p]); } };
        }
      };
      function __setZip(files){
        ZMAP = files;
        MOCKZIP.files = {};
        for (var k in files) if (Object.prototype.hasOwnProperty.call(files, k)) MOCKZIP.files[k] = { dir:false };
      }
      var JSZip = { loadAsync: function(){ return Promise.resolve(MOCKZIP); } };
    """)
    ctx.set('MAN', open(os.path.join(ROOT, 'data', 'manifest.json'), encoding='utf-8').read())
    ctx.eval("__setFetch('data/manifest.json', MAN);")
    ctx.eval(open(os.path.join(ROOT, 'assets', 'app.js'), encoding='utf-8').read())
    return ctx


def flush(ctx, n=200000):
    for _ in range(n):
        if not ctx.execute_pending_job():
            break


def set_zip(ctx, files):
    ctx.set('ZFILES', json.dumps(files))
    ctx.eval("__setZip(JSON.parse(ZFILES));")


def ep_open(ctx, files):
    set_zip(ctx, files)
    ctx.eval("""
      window.__book = null; window.__err = null; window.__texts = [];
      EP.open(MOCKZIP).then(function(book){
        window.__book = book;
        var chain = Promise.resolve();
        book.chapters.forEach(function(ch, i){
          chain = chain.then(function(){ return book.readText(i).then(function(t){ window.__texts.push(t); }); });
        });
        return chain;
      }).catch(function(e){ window.__err = (e && e.code ? e.code + ':' : '') + (e && e.message ? e.message : String(e)); });
    """)
    flush(ctx)


def last_bytes(ctx):
    kind = ctx.eval("typeof __downloads[__downloads.length-1].parts[0]")
    if kind == 'string':
        return ctx.eval("__downloads[__downloads.length-1].parts[0]").encode('utf-8')
    return bytes(json.loads(ctx.eval("JSON.stringify(Array.from(__downloads[__downloads.length-1].parts[0]))")))


def main():
    ok = True
    ctx = build_ctx()
    flush(ctx)

    # 1) EPUB2 NCX + HTML 구조 보존
    ep_open(ctx, epub_files('ok'))
    if ctx.eval("window.__err"):
        print("  !! ok epub error:", ctx.eval("window.__err")); ok = False
    else:
        meta = json.loads(ctx.eval("JSON.stringify(window.__book.meta)"))
        chs = json.loads(ctx.eval("JSON.stringify(window.__book.chapters)"))
        texts = json.loads(ctx.eval("JSON.stringify(window.__texts)"))
        print("[ncx] meta:", meta['title'], '/', meta['author'], '/', meta['publisher'], '/', meta['rights'])
        print("[ncx] source:", ctx.eval("window.__book.tocSource"), "chapters:", [c['title'] for c in chs])
        if meta['title'] != 'Tiny Test Book' or meta['author'] != 'Test Author' or meta['publisher'] != 'Test Press' or meta['rights'] != 'Public Domain':
            print("  !! metadata wrong"); ok = False
        if ctx.eval("window.__book.tocSource") != 'ncx' or len(chs) != 3:
            print("  !! ncx toc wrong"); ok = False
        t0 = texts[0]
        for needle in ("First paragraph of Alpha with emphasis.\nSecond line after a break.",
                       "### A sub heading", "> A quoted sentence.",
                       "\u2022 First item", "1. Step one", "Last & final \u2014 with entity."):
            if needle not in t0:
                print("  !! structure missing:", repr(needle)); ok = False
        for bad in ("SHOULD NOT APPEAR", "color:red", "Chapter 1: Alpha"):
            if bad in t0:
                print("  !! unexpected in body:", bad); ok = False
        print("[ncx] text0:", t0[:140].replace("\n", " | "))

    # 2) 글꼴 난독화만 있는 EPUB → 통과
    ep_open(ctx, epub_files('fontobf'))
    if ctx.eval("window.__err") or not ctx.eval("window.__book.fontsObfuscated"):
        print("  !! font-obfuscated epub should open:", ctx.eval("window.__err")); ok = False
    else:
        print("[fontobf] opened (fontsObfuscated=true)")

    # 3) DRM → DRM 오류 코드
    ep_open(ctx, epub_files('drm'))
    err = ctx.eval("window.__err") or ''
    print("[drm] err:", err)
    if not err.startswith('DRM'):
        print("  !! DRM not detected"); ok = False

    # 4) EPUB3 nav: 중첩 목차 + 앵커 조각내기
    ep_open(ctx, epub_files('nav'))
    chs = json.loads(ctx.eval("JSON.stringify(window.__book.chapters)"))
    texts = json.loads(ctx.eval("JSON.stringify(window.__texts)"))
    print("[nav] source:", ctx.eval("window.__book.tocSource"), "chapters:", [(c['title'], c['anchor'], c['level']) for c in chs])
    if ctx.eval("window.__book.tocSource") != 'nav' or [c['title'] for c in chs] != ['Chapter 1: Alpha', 'A sub heading', 'Chapter 2: Beta', '부록: Gamma']:
        print("  !! nav chapters/order wrong"); ok = False
    if "First paragraph" not in texts[0] or "A quoted sentence" in texts[0]:
        print("  !! anchor slice of chapter 1 wrong"); ok = False
    if "A quoted sentence" not in texts[1] or "First paragraph" in texts[1]:
        print("  !! anchor slice of sub heading wrong"); ok = False

    # 5) 목차 없는 EPUB → spine 순서 + 본문 제목
    ep_open(ctx, epub_files('notoc'))
    chs = json.loads(ctx.eval("JSON.stringify(window.__book.chapters)"))
    print("[notoc] source:", ctx.eval("window.__book.tocSource"), "chapters:", [c['title'] for c in chs])
    if ctx.eval("window.__book.tocSource") != 'spine' or [c['title'] for c in chs] != ['Chapter 1: Alpha', 'Chapter 2: Beta', '부록: Gamma']:
        print("  !! spine fallback wrong"); ok = False

    # 6) 화면 흐름
    set_zip(ctx, epub_files('ok'))
    ctx.eval("""
      (function(){
        var inp = document.getElementById('fileInput');
        inp.files = [{ name:'tiny.epub', size:2286, lastModified:1, type:'application/epub+zip',
                       arrayBuffer: function(){ return Promise.resolve(new ArrayBuffer(8)); } }];
        document.getElementById('uploadBtn').click();
        if (inp.onchange) inp.onchange();
      })();
    """)
    flush(ctx)
    print("[ui] screenEpub hidden:", ctx.eval("document.getElementById('screenEpub').hidden"),
          "| title:", ctx.eval("document.getElementById('pageTitle').textContent"),
          "| count:", ctx.eval("document.getElementById('epubCount').textContent"))
    if ctx.eval("document.getElementById('screenEpub').hidden") is not False:
        print("  !! epub screen not shown"); ok = False
    if ctx.eval("document.getElementById('pageTitle').textContent") != 'Tiny Test Book':
        print("  !! title wrong"); ok = False
    if ctx.eval("document.getElementById('epubChapters').children.length") != 3:
        print("  !! chapter rows wrong"); ok = False
    labels = ctx.eval("document.getElementById('epubChapters').children.map(function(r){return r.children[2].textContent}).join(' | ')")
    print("[ui] labels:", labels)
    hint0 = ctx.eval("document.getElementById('epubFileHint').textContent")
    print("[ui] hint:", hint0)
    if '3개 장' not in hint0:
        print("  !! hint wrong"); ok = False

    # 전체 선택 해제 → 다시 선택
    ctx.eval("""(function(){ var c=document.getElementById('epubAllChk'); c.checked=false; c.dispatch('change',{target:c}); })()""")
    flush(ctx)
    c0 = ctx.eval("document.getElementById('epubCount').textContent")
    if '0개 선택' not in c0:
        print("  !! deselect all failed:", c0); ok = False
    ctx.eval("""(function(){ var c=document.getElementById('epubAllChk'); c.checked=true; c.dispatch('change',{target:c}); })()""")
    flush(ctx)
    if '3개 선택' not in ctx.eval("document.getElementById('epubCount').textContent"):
        print("  !! select all failed"); ok = False

    # 범위 선택: 2번(인덱스1)~3번(인덱스2)
    ctx.eval("""
      (function(){
        document.getElementById('epubFrom').value='1';
        document.getElementById('epubTo').value='2';
        document.getElementById('epubRangeBtn').click();
      })();
    """)
    flush(ctx)
    cnt = ctx.eval("document.getElementById('epubCount').textContent")
    print("[ui] range count:", cnt)
    if '2개 선택' not in cnt:
        print("  !! range select failed"); ok = False

    # .md 합본
    ctx.eval("document.getElementById('epubDownloadBtn').click()")
    flush(ctx)
    md = last_bytes(ctx).decode('utf-8')
    print("[ui] md head:", md.split("\n")[0], "| has Chapter 2:", "## Chapter 2: Beta" in md, "| has 부록:", "## 부록: Gamma" in md)
    if "# Tiny Test Book" not in md or "## Chapter 2: Beta" not in md or "## 부록: Gamma" not in md or "\ufffd" in md:
        print("  !! md wrong"); ok = False
    if "Chapter 1: Alpha" in md:
        print("  !! unselected chapter exported"); ok = False

    # .docx
    ctx.eval("""(function(){ var seg=document.getElementById('epubFormatSeg'); seg.children[1].click(); document.getElementById('epubDownloadBtn').click(); })()""")
    flush(ctx)
    raw = last_bytes(ctx)
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        doc = z.read('word/document.xml').decode('utf-8')
        print("[ui] docx ok:", z.testzip() is None, "| heading:", "Chapter 2: Beta" in doc, "| hangul:", "감마 부록 본문입니다." in doc)
        if z.testzip() is not None or "Chapter 2: Beta" not in doc or "감마 부록 본문입니다." not in doc or "\ufffd" in doc:
            print("  !! docx wrong"); ok = False

    # .doc
    ctx.eval("""(function(){ var seg=document.getElementById('epubFormatSeg'); seg.children[2].click(); document.getElementById('epubDownloadBtn').click(); })()""")
    flush(ctx)
    html = last_bytes(ctx).decode('utf-8-sig')
    if "<h2>Chapter 2: Beta</h2>" not in html or "감마 부록 본문입니다." not in html:
        print("  !! doc html wrong"); ok = False
    else:
        print("[ui] doc ok:", len(html))

    # 장별 ZIP (.md)
    ctx.eval("""(function(){ var seg=document.getElementById('epubFormatSeg'); seg.children[0].click(); var m=document.getElementById('epubModeSeg'); m.children[1].click(); document.getElementById('epubDownloadBtn').click(); })()""")
    flush(ctx)
    raw = last_bytes(ctx)
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        names = z.namelist()
        print("[ui] zip names:", names)
        if len(names) != 2 or z.testzip() is not None:
            print("  !! zip wrong"); ok = False
        allmd = "\n".join(z.read(n).decode('utf-8') for n in names)
        if "## Chapter 2: Beta" not in allmd or "## 부록: Gamma" not in allmd or "\ufffd" in allmd:
            print("  !! zip md wrong"); ok = False

    # 미리보기
    ctx.eval("document.getElementById('epubPreviewBtn').click()")
    flush(ctx)
    if ctx.eval("document.getElementById('epubPreview').hidden") is not False or ctx.eval("document.getElementById('epubPreview').textContent.length") < 20:
        print("  !! preview wrong"); ok = False
    else:
        print("[ui] preview chars:", ctx.eval("document.getElementById('epubPreview').textContent.length"))

    # 영어 UI
    ctx.eval("document.getElementById('langEn').click()")
    flush(ctx)
    en_ui = ctx.eval("document.getElementById('screenEpub').textContent")
    print("[ui] English labels ok:", "Select all" in en_ui and "Download" in en_ui)
    if "Select all" not in en_ui or "Download" not in en_ui or "전체 선택" in en_ui:
        print("  !! English UI wrong"); ok = False

    # 뒤로 → 홈
    ctx.eval("document.getElementById('backBtn').click()")
    flush(ctx)
    if ctx.eval("document.getElementById('screenHome').hidden") is not False:
        print("  !! back to home failed"); ok = False

    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

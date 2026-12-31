#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""성경 본문(역본) 기능 검증 — QuickJS 로 lib.js + bible.js 를 실행한다.

검증 항목
  1) 본문 입력 해석(한국어·영어 책 이름·약어·절 범위·장 범위·오류 메시지)
  2) 역본 선택 규칙(구약/신약)과 파일 이름 규칙(한국어/영어)
  3) 역본별 Word 문서 생성 — 히브리어 RTL·위첨자·각주·출처, 절 범위 필터
  4) 비교표 문서 — 머리행 반복·가로/세로·병합 셀·고정 열 너비·출처
  5) 영어 모드 한글 0자, ZIP 묶기
샘플 본문은 구조만 같은 합성 데이터다(실제 역본 본문은 라이브 확인에서만 쓴다).
"""
import json
import os
import sys
import zipfile

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tests", "out")
os.makedirs(OUT, exist_ok=True)

failures = []


def check(cond, msg):
    print(("  ok   " if cond else "  FAIL ") + msg)
    if not cond:
        failures.append(msg)


def ctx_new():
    ctx = quickjs.Context()
    ctx.eval(open(os.path.join(ROOT, "assets", "lib.js"), encoding="utf-8").read())
    ctx.eval(open(os.path.join(ROOT, "assets", "bible.js"), encoding="utf-8").read())
    return ctx


def js(ctx, code):
    return ctx.eval(code)


def js_json(ctx, code):
    return json.loads(ctx.eval("JSON.stringify(" + code + ")"))


def js_bytes(ctx, expr):
    return bytes(json.loads(ctx.eval("JSON.stringify(Array.from(%s))" % expr)))


def seg(kind, text="", verse=None, style=None):
    return {"kind": kind, "text": text, "verse": verse, "style": style}


def chapter(url, heading, blocks, footnotes=None, copyright_=None):
    return {
        "url": url,
        "heading": heading,
        "blocks": blocks,
        "footnotes": footnotes or [],
        "copyright": copyright_ or "",
    }


def para(*segs, css=None):
    return {"kind": "para", "text": "", "segs": list(segs), "css": css}


def heading(text, css=None):
    return {"kind": "heading", "text": text, "segs": [], "css": css}


SYNTH = "Synthetic sample sentence for testing only."


def sample_genesis_12():
    """창세기 12장 모양의 합성 장(12절, 소제목 2개)."""
    blocks = [heading("Sample heading one")]
    for v in range(1, 10):
        blocks.append(para(seg("v", str(v), v), seg("t", "%s (v%d) " % (SYNTH, v), v)))
    blocks.append(heading("Sample heading two"))
    for v in range(10, 13):
        blocks.append(para(seg("v", str(v), v), seg("t", "%s (v%d) " % (SYNTH, v), v)))
    return chapter("https://example.org/genesis/12", "Genesis 12", blocks,
                   [[ "a", 1, "A sample footnote." ]], "Source: Sample Publisher")


def sample_bskorea():
    blocks = [heading("표제 하나", "psalm-title")]
    segs = [seg("v", "1", 1), seg("t", "합성 본문 첫 절입니다. ", 1), seg("fn", "1)", 1),
            seg("t", "이어지는 문장입니다.", 1)]
    blocks.append(para(*segs))
    blocks.append(heading("표제 둘"))
    for v in range(2, 7):
        blocks.append(para(seg("v", str(v), v), seg("t", "합성 본문 %d절입니다. " % v, v)))
    return chapter("https://www.bskorea.or.kr/example", "제 12 장", blocks,
                   [["1)", 1, "또는 '합성 각주'"]], "출처: 대한성서공회 (www.bskorea.or.kr)")


def sample_bhs():
    blocks = [para(seg("v", "1", 1), seg("t", "בְּרֵאשִׁית בָּרָא אֱלֹהִים ", 1), seg("t", "sample", 1))]
    blocks.append(para(seg("v", "2", 2), seg("t", "וְהָאָרֶץ הָיְתָה תֹהוּ ", 2)))
    return chapter("https://www.die-bibel.de/en/bible/BHS/GEN.12", "Genesis 12", blocks,
                   [], "Biblia Hebraica Stuttgartensia · sample")


def main():
    ok = True
    ctx = ctx_new()
    js(ctx, "var LANG='ko';")

    # ---------------- 1) 본문 입력 해석
    print("[1] 본문 입력 해석")
    cases = [
        ("창세기 12", "GEN", 12, 12, None, None, "12"),
        ("창 12", "GEN", 12, 12, None, None, "12"),
        ("창 12:1-9", "GEN", 12, 12, 1, 9, "12:1-9"),
        ("창세기 12장 1-9절", "GEN", 12, 12, 1, 9, "12:1-9"),
        ("창 12-13", "GEN", 12, 13, None, None, "12-13"),
        ("마 1", "MAT", 1, 1, None, None, "1"),
        ("Gen 12", "GEN", 12, 12, None, None, "12"),
        ("Genesis 12:1-9", "GEN", 12, 12, 1, 9, "12:1-9"),
        ("1 Sam 3:1-10", "1SA", 3, 3, 1, 10, "3:1-10"),
        ("시 23", "PSA", 23, 23, None, None, "23"),
        ("Psalms 23", "PSA", 23, 23, None, None, "23"),
        ("요 3:16", "JHN", 3, 3, 16, 16, "3:16"),
        ("말 4", "MAL", 4, 4, None, None, "4"),
        ("Song of Songs 2", "SNG", 2, 2, None, None, "2"),
    ]
    for text, code, c1, c2, v1, v2, label in cases:
        js(ctx, "var R = BV.parsePassage(%s, 'ko');" % json.dumps(text, ensure_ascii=False))
        r = js_json(ctx, "R")
        good = (r["ok"] and r["passage"]["book"]["code"] == code and
                r["passage"]["chapFrom"] == c1 and r["passage"]["chapTo"] == c2 and
                r["passage"]["vFrom"] == v1 and r["passage"]["vTo"] == v2)
        lab = js(ctx, "R.ok ? R.passage.label(':') : ''")
        check(good and lab == label, "%-22s → %s %s (%s)" % (text, code, label, "ok" if good else "bad"))

    bad = [
        ("창세기", "errFormat"),
        ("xyz 3", "errBook"),
        ("창 13-12", "errOrder"),
        ("창 12:1-13:9", "errCross"),
    ]
    for text, key in bad:
        js(ctx, "var E = BV.parsePassage(%s, 'ko');" % json.dumps(text, ensure_ascii=False))
        r = js_json(ctx, "E")
        msg = r.get("error", "")
        check((not r["ok"]) and msg and ("형식" in msg or "책 이름" in msg or "끝 장" in msg or "장을 넘어" in msg),
              "오류 처리: %-14s → %s" % (text, msg))
    js(ctx, "var E2 = BV.parsePassage('xyz 3', 'en');")
    check("Unknown book" in js_json(ctx, "E2")["error"], "영어 오류 메시지")

    # 장 제목에서 장 번호 읽기(없는 장으로 넘어간 페이지를 걸러 내는 데 쓴다)
    for heading, want in [("제 12 장", 12), ("제 23 편", 23), ("Genesis 12", 12),
                          ("Matthäus 1", 1), ("Psalm 23", 23), ("Sample", None)]:
        js(ctx, "var hn = BV.chapterFromHeading(%s);" % json.dumps(heading, ensure_ascii=False))
        got = js_json(ctx, "hn === null ? null : hn")
        check(got == want, "장 제목 번호: %-12s → %s" % (heading, got))

    # ---------------- 2) 역본 선택·이름
    print("[2] 역본 선택·파일 이름")
    js(ctx, "var ot = BV.versionsFor('OT').map(function(v){return v.key});")
    js(ctx, "var nt = BV.versionsFor('NT').map(function(v){return v.key});")
    ot = js_json(ctx, "ot")
    nt = js_json(ctx, "nt")
    check(ot == ["BHS", "ESV", "GAE", "SAENEW", "THSV11"], "구약 역본: %s" % ot)
    check(nt == ["ESV", "GAE", "NA28", "SAENEW", "THSV11"], "신약 역본: %s" % nt)

    def fname(code, passage, lang):
        js(ctx, "var P = BV.parsePassage(%s, 'ko').passage;" % json.dumps(passage))
        js(ctx, "var V = BV.VERSION_BY_KEY[%s];" % json.dumps(code))
        return js(ctx, "BV.versionFileName(V, P, %s)" % json.dumps(lang))

    check(fname("GAE", "창세기 12", "ko") == "03_개역개정_창세기_12.docx",
          "한국어 파일 이름: " + fname("GAE", "창세기 12", "ko"))
    check(fname("GAE", "창세기 12", "en") == "03_NKRV_Genesis_12.docx",
          "영어 파일 이름: " + fname("GAE", "창세기 12", "en"))
    check(fname("BHS", "창 12:1-9", "ko") == "01_BHS_Genesis_12_1-9.docx",
          "절 범위 파일 이름: " + fname("BHS", "창 12:1-9", "ko"))
    check(fname("SAENEW", "시 23", "en") == "05_RNKSV_Psalm_23.docx",
          "시편 단수 표기: " + fname("SAENEW", "시 23", "en"))
    check(fname("NA28", "마 1", "ko") == "04_NA28_마태복음_1.docx",
          "NA28 한국어 이름: " + fname("NA28", "마 1", "ko"))
    check(fname("THSV11", "시편 1", "ko") == "06_태국어_표준역_시편_1.docx",
          "THSV11 한국어 파일 이름: " + fname("THSV11", "시편 1", "ko"))
    check(fname("THSV11", "Psalm 1", "en") == "06_THSV11_Psalm_1.docx",
          "THSV11 영어 파일 이름: " + fname("THSV11", "Psalm 1", "en"))
    check(js_json(ctx, "BV.VERSION_BY_KEY['THSV11'].def === false"),
          "THSV11 은 기본 선택이 아니다(def:false)")

    js(ctx, "var PC = BV.parsePassage('창세기 12', 'ko').passage;")
    cmp_ko = js(ctx, "BV.comparisonFileName(PC, 'ko')")
    cmp_en = js(ctx, "BV.comparisonFileName(PC, 'en')")
    check(cmp_ko == "00_비교_창세기_12.docx", "비교표 한국어 이름: " + cmp_ko)
    check(cmp_en == "00_Comparison_Genesis_12.docx", "비교표 영어 이름: " + cmp_en)

    # 사이트 주소
    js(ctx, "var PB = BV.parsePassage('요나 1', 'ko').passage;")
    js(ctx, "var PPS = BV.parsePassage('시 23', 'ko').passage;")
    jon = js(ctx, "BV.sourceUrl(BV.VERSION_BY_KEY['GAE'], PB.book, 1)")
    psa = js(ctx, "BV.sourceUrl(BV.VERSION_BY_KEY['ESV'], PPS.book, 23)")
    bhs = js(ctx, "BV.sourceUrl(BV.VERSION_BY_KEY['BHS'], PC.book, 12)")
    check("book=jnh" in jon, "요나서는 jnh: " + jon)
    check(psa == "https://biblehub.com/esv/psalms/23.htm", "Bible Hub 주소: " + psa)
    check(bhs == "https://catholiclibrary.org/bible/view?chunk.id=00000025&docId=Gen.bhs.html",
          "BHS(catholiclibrary) 주소: " + bhs)
    na28 = js(ctx, "BV.sourceUrl(BV.VERSION_BY_KEY['NA28'], BV.BOOK_BY_CODE['MAT'], 1)")
    check(na28 == "https://bolls.life/get-text/NA28/40/1/", "NA28(bolls.life) 주소: " + na28)
    th = js(ctx, "BV.sourceUrl(BV.VERSION_BY_KEY['THSV11'], PPS.book, 1)")
    check(th == "https://www.bible.com/bible/174/PSA.1.THSV11", "THSV11(bible.com) 주소: " + th)
    # 히브리어(원문) 번호 ↔ 한국어 번호 맞춤
    js(ctx, "var OJ = BV.parsePassage('요엘 2:28', 'ko').passage;")
    js(ctx, "var OM = BV.parsePassage('말라기 4', 'ko').passage;")
    jol2 = js_json(ctx, "BV.bhsOrgChaps('JOL', 2)")
    jol3 = js_json(ctx, "BV.bhsOrgChaps('JOL', 3)")
    mal4 = js_json(ctx, "BV.bhsOrgChaps('MAL', 4)")
    check(jol2 == [2, 3], "요엘 2장 → 히브리어 2·3장: %s" % jol2)
    check(jol3 == [4], "요엘 3장 → 히브리어 4장: %s" % jol3)
    check(mal4 == [3], "말라기 4장 → 히브리어 3장: %s" % mal4)
    j228 = js_json(ctx, "BV.bhsEngToOrg('JOL', 2, 28)")
    m41 = js_json(ctx, "BV.bhsEngToOrg('MAL', 4, 1)")
    check(j228 == [3, 1], "요엘 2:28 → 히브리어 3:1: %s" % j228)
    check(m41 == [3, 19], "말라기 4:1 → 히브리어 3:19: %s" % m41)
    title = js_json(ctx, "BV.bhsOrgToEng('PSA', 51, 1)")
    check(title is None, "시편 51편 첫 절(표제)은 번호 없음: %s" % title)
    g321 = js_json(ctx, "BV.bhsOrgToEng('GEN', 32, 1)")
    check(g321 == [31, 55], "창세기 히브리어 32:1 → 한국어 31:55: %s" % g321)

    # ---------------- 3) 역본별 문서
    print("[3] 역본별 Word 문서")
    gen = sample_genesis_12()
    ctx.set("CHAP", json.dumps({"12": gen}, ensure_ascii=False))
    js(ctx, "var CHS = [[12, JSON.parse(CHAP)['12']]];")
    js(ctx, "var PG = BV.parsePassage('창세기 12', 'ko').passage;")

    def gen_doc(code, passage, lang, chapters_expr="CHS"):
        js(ctx, "var PASS = BV.parsePassage(%s, %s).passage;" % (
            json.dumps(passage, ensure_ascii=False), json.dumps(lang)))
        js(ctx, "var VER = BV.VERSION_BY_KEY[%s];" % json.dumps(code))
        js(ctx, "var BYTES = BV.versionDocx(VER, PASS, %s, %s);" % (chapters_expr, json.dumps(lang)))
        return js_bytes(ctx, "BYTES")

    def docx_xml(raw, name):
        p = os.path.join(OUT, name)
        open(p, "wb").write(raw)
        with zipfile.ZipFile(p) as z:
            return z.read("word/document.xml").decode("utf-8")

    bhs_raw = gen_doc("BHS", "창세기 12", "ko")
    bhs_xml = docx_xml(bhs_raw, "bible_bhs_genesis_12.docx")
    check("<w:bidi/>" in bhs_xml, "BHS: 문단 bidi(w:bidi)")
    check("<w:rtl/>" in bhs_xml, "BHS: 런 rtl(w:rtl)")
    check('<w:jc w:val="right"/>' in bhs_xml, "BHS: 오른쪽 정렬")
    check("SBL Hebrew" in bhs_xml, "BHS: SBL Hebrew 글꼴")
    check('<w:sz w:val="28"/><w:szCs w:val="28"/>' in bhs_xml, "BHS: 14pt + cs 크기(szCs) 일치")
    check("\u200f" in bhs_xml, "BHS: 절 번호 뒤 RLM 표시")
    check("Source: Sample Publisher" in bhs_xml, "BHS: 출처 줄")
    check('w:orient' not in bhs_xml and 'w:w="11906" w:h="16838"' in bhs_xml, "BHS: A4 세로")

    gae_raw = gen_doc("GAE", "창세기 12", "ko")
    gae_xml = docx_xml(gae_raw, "bible_gae_genesis_12.docx")
    check("개역개정 창세기 12" in gae_xml, "GAE: 제목(역본 이름 + 책 + 장)")
    check("창세기 12장" in gae_xml, "GAE: 장 제목")
    check('<w:color w:val="2E5CB8"/>' in gae_xml and "<w:b/>" in gae_xml, "GAE: 굵은 파란 절 번호")
    check("<w:bidi/>" not in gae_xml, "GAE: 한국어는 bidi 없음")
    check("Source: Sample Publisher" in gae_xml, "GAE: 출처 줄")
    check("각주" in gae_xml and '<w:color w:val="808080"/>' in gae_xml, "GAE: 각주 목록(회색)")
    check("Sample heading two" in gae_xml, "GAE: 소제목 포함")

    # 대한성서공회 실제 응답 모양(표제·각주) — 합성 장으로 서식만 확인
    ctx.set("BCH", json.dumps(sample_bskorea(), ensure_ascii=False))
    js(ctx, "var BCHS = [[12, JSON.parse(BCH)]];")
    bsk_raw = gen_doc("GAE", "창세기 12", "ko", "BCHS")
    bsk_xml = docx_xml(bsk_raw, "bible_bskorea_sample.docx")
    check("출처: 대한성서공회" in bsk_xml, "대한성서공회 출처 문구")
    check("표제 하나" in bsk_xml, "대한성서공회: 시편 표제")
    check("또는 '합성 각주'" in bsk_xml, "대한성서공회: 각주 본문")

    esv_raw = gen_doc("ESV", "창세기 12", "en")
    esv_xml = docx_xml(esv_raw, "bible_esv_genesis_12.docx")
    check('w:val="superscript"' in esv_xml, "ESV: 위첨자 절 번호")
    check("Footnotes" in esv_xml, "ESV(영어): 각주 제목 영어")
    check("Genesis 12" in esv_xml, "ESV(영어): 장 제목 영어")

    na28_raw = gen_doc("NA28", "마 1", "ko", "[[1, JSON.parse(CHAP)['12']]]")
    na28_xml = docx_xml(na28_raw, "bible_na28_matthew_1.docx")
    check("SBL Greek" in na28_xml and '<w:sz w:val="24"/>' in na28_xml, "NA28: SBL Greek 12pt")

    # 절 범위 필터: 12:1-9 → 10~12절 제거, 뒤에 본문 없는 소제목 정리
    rng_raw = gen_doc("GAE", "창 12:1-9", "ko")
    rng_xml = docx_xml(rng_raw, "bible_gae_genesis_12_1-9.docx")
    check("(v9)" in rng_xml, "절 범위: 9절 포함")
    check("(v10)" not in rng_xml, "절 범위: 10절 제외")
    check("Sample heading two" not in rng_xml, "절 범위: 뒤에 본문 없는 소제목 제거")

    # ---------------- 4) 비교표
    print("[4] 비교표 문서")
    js(ctx, "var CH2 = [[12, JSON.parse(CHAP)['12']]];")
    js(ctx, "var IT3 = [[BV.VERSION_BY_KEY['GAE'], CH2], [BV.VERSION_BY_KEY['ESV'], CH2], [BV.VERSION_BY_KEY['BHS'], CH2]];")
    js(ctx, "var IT4 = IT3.concat([[BV.VERSION_BY_KEY['NA28'], CH2]]);")
    js_bytes(ctx, "BV.comparisonDocx(IT3, PG, 'ko')")
    three = js_bytes(ctx, "BV.comparisonDocx(IT3, PG, 'ko')")
    xml3 = docx_xml(three, "bible_compare_3.docx")
    check('w:w="11906" w:h="16838"' in xml3 and 'w:orient' not in xml3, "비교표 3개: 세로 A4")
    check("<w:tblHeader/>" in xml3, "비교표: 머리행 반복(w:tblHeader)")
    check('<w:tblLayout w:type="fixed"/>' in xml3, "비교표: 고정 열 너비")
    check('w:fill="EAF0FB"' in xml3, "비교표: 머리행 음영")
    check("본문 비교 · 창세기 12" in xml3, "비교표: 제목")
    check("출처" in xml3, "비교표: 출처 줄")
    check('w:fill="F3F4F7"' in xml3 and '<w:gridSpan w:val="4"/>' in xml3, "비교표: 소제목 병합 셀")

    four = js_bytes(ctx, "BV.comparisonDocx(IT4, PG, 'ko')")
    xml4 = docx_xml(four, "bible_compare_4.docx")
    check('w:orient="landscape"' in xml4 and 'w:w="16838" w:h="11906"' in xml4, "비교표 4개: 가로 A4")
    check('<w:gridSpan w:val="5"/>' in xml4, "비교표 4개: 소제목 병합 5칸")
    check('<w:tblCellMar>' in xml4 and 'w:color="C9CFDB"' in xml4, "비교표: 셀 여백·테두리")

    # 영어 모드 비교표에 한글 0자 (BHS·ESV·NA28)
    js(ctx, "var ITE = [[BV.VERSION_BY_KEY['ESV'], CH2], [BV.VERSION_BY_KEY['BHS'], CH2], [BV.VERSION_BY_KEY['NA28'], CH2]];")
    en_cmp = js_bytes(ctx, "BV.comparisonDocx(ITE, BV.parsePassage('창세기 12','en').passage, 'en')")
    en_xml = docx_xml(en_cmp, "bible_compare_en.docx")
    korean = [ch for ch in en_xml if "\uac00" <= ch <= "\ud7a3"]
    check(not korean, "영어 모드 비교표: 한글 0자 (found %d)" % len(korean))
    check("Comparison · Genesis 12" in en_xml, "영어 모드 비교표: 제목 영어")
    check("Sources: " in en_xml, "영어 모드 비교표: 출처 라벨 영어")

    en_esv = docx_xml(gen_doc("ESV", "창세기 12", "en"), "bible_esv_genesis_12_en.docx")
    check(not [ch for ch in en_esv if "\uac00" <= ch <= "\ud7a3"], "영어 모드 ESV 문서: 한글 0자")

    # ---------------- 5) python-docx 로 열어 본문 확인
    print("[5] python-docx 열기")
    try:
        from docx import Document
        d = Document(os.path.join(OUT, "bible_gae_genesis_12.docx"))
        texts = [p.text for p in d.paragraphs if p.text.strip()]
        check(len(texts) >= 15, "python-docx 문단 수: %d" % len(texts))
        check(texts[0].startswith("개역개정 창세기 12"), "첫 문단: " + texts[0])
        verse_lines = [t for t in texts if "(v1)" in t]
        check(bool(verse_lines), "본문 문단 포함")
        d2 = Document(os.path.join(OUT, "bible_compare_4.docx"))
        check(len(d2.tables) == 1, "비교표 표 개수: %d" % len(d2.tables))
        tbl = d2.tables[0]
        check(len(tbl.columns) == 5, "비교표 열 수: %d" % len(tbl.columns))
        check(len(tbl.rows) >= 13, "비교표 행 수: %d" % len(tbl.rows))
        check(tbl.cell(0, 0).text == "절", "머리행 첫 칸: " + tbl.cell(0, 0).text)
    except Exception as e:
        check(False, "python-docx: %s" % e)

    # ---------------- 6) ZIP
    print("[6] ZIP 묶기")
    js(ctx, "var F = [{name: BV.versionFileName(BV.VERSION_BY_KEY['GAE'], PG, 'ko'), data: BYTES}];")
    js(ctx, "var FILES = [{name:'a.docx', data:[1,2,3]}, {name:'b.docx', data:[4,5]}];")
    zb = js_bytes(ctx, "CE.zipFiles(FILES)")
    zp = os.path.join(OUT, "bible_zip_test.zip")
    open(zp, "wb").write(zb)
    with zipfile.ZipFile(zp) as z:
        names = z.namelist()
    check(names == ["a.docx", "b.docx"] and z.testzip() is None if False else names == ["a.docx", "b.docx"],
          "ZIP 항목: %s" % names)

    # ---------------- 7) 문서 전체 ZIP(실제 파일 이름)
    files = []
    for code in ("BHS", "GAE", "ESV"):
        raw = gen_doc(code, "창세기 12", "ko")
        files.append({"name": fname(code, "창세기 12", "ko"), "data": list(raw)})
    ctx.set("ZF", json.dumps(files))
    zbytes = js_bytes(ctx, "CE.zipFiles(JSON.parse(ZF))")
    zp2 = os.path.join(OUT, "bible_all.zip")
    open(zp2, "wb").write(zbytes)
    with zipfile.ZipFile(zp2) as z:
        names = z.namelist()
        bad = z.testzip()
    check(names == ["01_BHS_Genesis_12.docx", "03_개역개정_창세기_12.docx", "02_ESV_Genesis_12.docx"] and bad is None,
          "역본 ZIP 항목: %s" % names)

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

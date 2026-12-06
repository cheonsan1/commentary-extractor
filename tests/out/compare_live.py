#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""라이브 앱이 만든 역본 문서를 원본 파이썬 프로그램 산출물과 대조한다.

- 라이브 문서: /workspace/downloads/*.docx (브라우저에서 실제 생성·내려받은 것)
- 원본 산출물: tests/out/bible_html/ 에 저장한 같은 Jina HTML 을 원본 파이프라인에 넣어 생성
"""
import os
import re
import sys
import zipfile

from docx import Document

ROOT = "/workspace/work/commentary-extractor"
HTML = os.path.join(ROOT, "tests", "out", "bible_html")
DOWN = "/workspace/downloads"
OUT = os.path.join(ROOT, "tests", "out", "orig")
os.makedirs(OUT, exist_ok=True)

sys.path.insert(0, "/workspace/work/bible-version-gen/Bible_Version_Generation")
import fetchers  # noqa: E402
import books  # noqa: E402
import versions as V  # noqa: E402
import docwriter  # noqa: E402

VERSE_COLOR = "2E5CB8"


def verse_map_from_docx(path):
    """{(장,절): 본문} — 절 번호 런(파란색) 뒤에 오는 본문 런을 모은다."""
    doc = Document(path)
    out = {}
    cur = None
    chap = None
    for p in doc.paragraphs:
        t = p.text.strip()
        if re.match(r"^(각주|Footnote|출처|Source|https?://)", t):
            cur = None
            continue
        if re.match(r"^제?\s*\d+\s*[장편]$", t):
            chap = int(re.search(r"\d+", t).group())
            cur = None
            continue
        runs = p.runs
        for r in runs:
            txt = r.text
            color = None
            try:
                color = str(r.font.color.rgb) if r.font.color and r.font.color.rgb else None
            except Exception:
                color = None
            if color == VERSE_COLOR:
                m = re.match(r"^\s*(\d+)\s*$", txt.replace("\u00a0", " "))
                if m:
                    cur = int(m.group(1))
                    if cur not in out:
                        out[cur] = ""
                    continue
            if cur is not None:
                out[cur] = out.get(cur, "") + txt.replace("\u200f", "")
    return out


def norm(s):
    return re.sub(r"\s+", "", s or "")


def orig_docx(key, passage_text, html_file, out_name):
    passage = books.parse_passage(passage_text)
    v = next(x for x in V.VERSIONS if x["key"] == key)
    html = open(os.path.join(HTML, html_file), encoding="utf-8").read()
    if v["site"] == "bskorea":
        ch = fetchers.fetch_bskorea(v["code"], passage.book, passage.chap_from, html=html)
    elif v["site"] == "biblehub":
        ch = fetchers.fetch_biblehub(v["code"], passage.book, passage.chap_from, html=html)
    else:
        ch = fetchers.fetch_diebibel(v["code"], passage.book, passage.chap_from, html=html)
    path = os.path.join(OUT, out_name)
    docwriter.build_document(v, passage, [(passage.chap_from, ch)], path)
    return path


def main():
    cases = [
        # (라이브 파일, 역본 key, 본문, Jina HTML, 기대 절 수)
        ("01_BHS_Genesis_12.docx", "BHS", "창세기 12", "bhs_gen12.html", 20),
        ("02_ESV_Genesis_12.docx", "ESV", "창세기 12", "esv_gen12.html", 20),
        ("03_개역개정_창세기_12.docx", "GAE", "창세기 12", "gae_gen12.html", 20),
        ("05_새번역_창세기_12.docx", "SAENEW", "창세기 12", None, 20),
        ("01_BHS_Psalm_23.docx", "BHS", "시 23", None, 6),
        ("02_ESV_Psalm_23.docx", "ESV", "시 23", "esv_psa23.html", 6),
        ("03_개역개정_시편_23.docx", "GAE", "시 23", None, 6),
        ("05_새번역_시편_23.docx", "SAENEW", "시 23", "sae_psa23.html", 6),
        ("04_NA28_마태복음_1.docx", "NA28", "마 1", "na28_mat1.html", 25),
        ("02_ESV_Matthew_1.docx", "ESV", "마 1", None, 25),
        ("02_ESV_John_3_16.docx", "ESV", "요 3:16", "esv_john3.html", 1),
        ("03_개역개정_요한복음_3_16.docx", "GAE", "요 3:16", None, 1),
        ("04_NA28_요한복음_3_16.docx", "NA28", "요 3:16", None, 1),
    ]
    bad = 0
    for fname, key, passage, htmlf, expect in cases:
        path = os.path.join(DOWN, fname)
        if not os.path.exists(path):
            print("SKIP (없음)", fname)
            continue
        vm = verse_map_from_docx(path)
        nums = sorted(vm.keys())
        base = 16 if "John_3_16" in fname or "요한복음_3_16" in fname else 1
        okcount = (len(nums) == expect and nums == list(range(base, base + expect)))
        with zipfile.ZipFile(path) as z:
            xml = z.read("word/document.xml").decode()
        rtl = ("<w:bidi/>" in xml, "<w:rtl/>" in xml)
        line = "%-28s 절 %2d개 (기대 %2d) %s | bidi=%s rtl=%s" % (
            fname, len(nums), expect, "OK" if okcount else "!!", rtl[0], rtl[1])
        if not okcount:
            bad += 1
            line += " nums=%s" % nums[:30]
        print(line)
        if htmlf:
            orig = orig_docx(key, passage, htmlf, "orig_" + fname)
            om = verse_map_from_docx(orig)
            diffs = []
            for v in sorted(set(list(om.keys()) + list(vm.keys()))):
                a = norm(vm.get(v, ""))
                b = norm(om.get(v, ""))
                if a != b:
                    diffs.append((v, a[:40], b[:40], len(a), len(b)))
            if diffs:
                bad += 1
                print("   !! 원본과 다름 %d절" % len(diffs))
                for d in diffs[:4]:
                    print("      v%d 라이브[%d]=%r ..." % (d[0], d[3], d[1]))
                    print("         원본[%d]=%r" % (d[4], d[2]))
            else:
                chars = sum(len(norm(x)) for x in vm.values())
                print("      원본 프로그램과 일치 (%d절, 공백제외 %d자)" % (len(vm), chars))
    print()
    print("RESULT:", "PASS" if bad == 0 else "FAIL (%d)" % bad)
    return 0 if bad == 0 else 1


if __name__ == "__main__":
    sys.exit(main())

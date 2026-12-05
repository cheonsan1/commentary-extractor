#!/usr/bin/env python3
"""
성경 주석 PDF → 웹앱 데이터(JSON) 추출 스크립트

- 칼빈 주석(45권 합본, 16,461쪽)과 카일·델리치 구약주석(11,702쪽)에서
  책 → 장 단위 본문을 뽑아 data/ 아래 JSON 으로 저장한다.
- 칼빈의 「율법 조화주석」·「복음서 조화주석」은 절·구절 제목을 성경 책/장으로
  되돌려(출애굽기·레위기·민수기·신명기 / 마태·마가·누가복음) 배치한다.

사용법:
    python3 scripts/build_data.py            # 전체 생성
    python3 scripts/build_data.py calvin     # 칼빈만
    python3 scripts/build_data.py kd         # 카일·델리치만
"""
from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
from collections import OrderedDict, defaultdict

import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORKSPACE = os.path.dirname(os.path.dirname(ROOT))  # /workspace
ATT = os.path.join(WORKSPACE, "attachments", "2026-12-05")
CAL_PDF = os.path.join(ATT, "01.Calvins Commentaries - Complete (John Calvin)allvols-84c116ae089244c19b4c973a6d4b5950.pdf")
KD_PDF = os.path.join(ATT, "02.Commentary-on-the-Old-Testament-_C.-F.-Keil-Franz-Delitzsch-_Keil-etc._-9ab540bdb33a452f8dc86670a0079966.pdf")
DATA = os.path.join(ROOT, "data")

# ---------------------------------------------------------------- 성경 66권
# (id, 한글, 영문, 약칭, 정경 장수, testament)
BIBLE = [
    ("genesis", "창세기", "Genesis", "창", 50, "ot"),
    ("exodus", "출애굽기", "Exodus", "출", 40, "ot"),
    ("leviticus", "레위기", "Leviticus", "레", 27, "ot"),
    ("numbers", "민수기", "Numbers", "민", 36, "ot"),
    ("deuteronomy", "신명기", "Deuteronomy", "신", 34, "ot"),
    ("joshua", "여호수아", "Joshua", "수", 24, "ot"),
    ("judges", "사사기", "Judges", "삿", 21, "ot"),
    ("ruth", "룻기", "Ruth", "룻", 4, "ot"),
    ("1samuel", "사무엘상", "1 Samuel", "삼상", 31, "ot"),
    ("2samuel", "사무엘하", "2 Samuel", "삼하", 24, "ot"),
    ("1kings", "열왕기상", "1 Kings", "왕상", 22, "ot"),
    ("2kings", "열왕기하", "2 Kings", "왕하", 25, "ot"),
    ("1chronicles", "역대상", "1 Chronicles", "대상", 29, "ot"),
    ("2chronicles", "역대하", "2 Chronicles", "대하", 36, "ot"),
    ("ezra", "에스라", "Ezra", "스", 10, "ot"),
    ("nehemiah", "느헤미야", "Nehemiah", "느", 13, "ot"),
    ("esther", "에스더", "Esther", "에", 10, "ot"),
    ("job", "욥기", "Job", "욥", 42, "ot"),
    ("psalms", "시편", "Psalms", "시", 150, "ot"),
    ("proverbs", "잠언", "Proverbs", "잠", 31, "ot"),
    ("ecclesiastes", "전도서", "Ecclesiastes", "전", 12, "ot"),
    ("song", "아가", "Song of Solomon", "아", 8, "ot"),
    ("isaiah", "이사야", "Isaiah", "사", 66, "ot"),
    ("jeremiah", "예레미야", "Jeremiah", "렘", 52, "ot"),
    ("lamentations", "예레미야애가", "Lamentations", "애", 5, "ot"),
    ("ezekiel", "에스겔", "Ezekiel", "겔", 48, "ot"),
    ("daniel", "다니엘", "Daniel", "단", 12, "ot"),
    ("hosea", "호세아", "Hosea", "호", 14, "ot"),
    ("joel", "요엘", "Joel", "욜", 3, "ot"),
    ("amos", "아모스", "Amos", "암", 9, "ot"),
    ("obadiah", "오바댜", "Obadiah", "옵", 1, "ot"),
    ("jonah", "요나", "Jonah", "욘", 4, "ot"),
    ("micah", "미가", "Micah", "미", 7, "ot"),
    ("nahum", "나훔", "Nahum", "나", 3, "ot"),
    ("habakkuk", "하박국", "Habakkuk", "합", 3, "ot"),
    ("zephaniah", "스바냐", "Zephaniah", "습", 3, "ot"),
    ("haggai", "학개", "Haggai", "학", 2, "ot"),
    ("zechariah", "스가랴", "Zechariah", "슥", 14, "ot"),
    ("malachi", "말라기", "Malachi", "말", 4, "ot"),
    ("matthew", "마태복음", "Matthew", "마", 28, "nt"),
    ("mark", "마가복음", "Mark", "막", 16, "nt"),
    ("luke", "누가복음", "Luke", "눅", 24, "nt"),
    ("john", "요한복음", "John", "요", 21, "nt"),
    ("acts", "사도행전", "Acts", "행", 28, "nt"),
    ("romans", "로마서", "Romans", "롬", 16, "nt"),
    ("1corinthians", "고린도전서", "1 Corinthians", "고전", 16, "nt"),
    ("2corinthians", "고린도후서", "2 Corinthians", "고후", 13, "nt"),
    ("galatians", "갈라디아서", "Galatians", "갈", 6, "nt"),
    ("ephesians", "에베소서", "Ephesians", "엡", 6, "nt"),
    ("philippians", "빌립보서", "Philippians", "빌", 4, "nt"),
    ("colossians", "골로새서", "Colossians", "골", 4, "nt"),
    ("1thessalonians", "데살로니가전서", "1 Thessalonians", "살전", 5, "nt"),
    ("2thessalonians", "데살로니가후서", "2 Thessalonians", "살후", 3, "nt"),
    ("1timothy", "디모데전서", "1 Timothy", "딤전", 6, "nt"),
    ("2timothy", "디모데후서", "2 Timothy", "딤후", 4, "nt"),
    ("titus", "디도서", "Titus", "딛", 3, "nt"),
    ("philemon", "빌레몬서", "Philemon", "몬", 1, "nt"),
    ("hebrews", "히브리서", "Hebrews", "히", 13, "nt"),
    ("james", "야고보서", "James", "약", 5, "nt"),
    ("1peter", "베드로전서", "1 Peter", "벧전", 5, "nt"),
    ("2peter", "베드로후서", "2 Peter", "벧후", 3, "nt"),
    ("1john", "요한일서", "1 John", "요일", 5, "nt"),
    ("2john", "요한이서", "2 John", "요이", 1, "nt"),
    ("3john", "요한삼서", "3 John", "요삼", 1, "nt"),
    ("jude", "유다서", "Jude", "유", 1, "nt"),
    ("revelation", "요한계시록", "Revelation", "계", 22, "nt"),
]
BIBLE_BY_ID = {b[0]: b for b in BIBLE}
ORDER = {b[0]: i for i, b in enumerate(BIBLE)}
CHAPTERS = {b[0]: b[4] for b in BIBLE}

# ------------------------------------------------------------- 텍스트 정리
WS_RE = re.compile(r"[ \t\u00a0]+")
EN_STOP = {
    "the", "and", "of", "to", "that", "in", "he", "shall", "his", "with", "for",
    "not", "unto", "them", "they", "which", "was", "were", "is", "are", "as",
    "by", "but", "or", "it", "this", "be", "from", "you", "all", "will", "so",
    "we", "us", "our", "your", "their", "him", "her", "she", "have", "has",
    "had", "do", "does", "did", "if", "then", "than", "when", "who", "what",
    "how", "why", "where", "there", "these", "those", "may", "must", "can",
    "would", "should", "upon", "into", "out", "up", "no", "on", "at", "my",
    "me", "also", "therefore", "because", "yet", "such", "same", "own", "more",
    "most", "other", "any", "some", "one", "two", "man", "men", "god", "lord",
    "christ", "church", "faith", "sin", "law", "grace", "spirit", "word",
}
LATIN_MARK = {
    "et", "quod", "non", "cum", "sed", "qui", "quae", "quia", "enim", "autem",
    "ergo", "sunt", "esse", "fuit", "erat", "haec", "hoc", "huius", "vero",
    "nec", "vel", "deus", "dominus", "eius", "suum", "suam", "ejus", "illum",
    "illa", "ipse", "ipsa", "tamen", "igitur", "itaque", "nisi", "quam",
    "quando", "quoniam", "propter", "inter", "ante", "post", "apud", "contra",
    "atque", "quidem", "quo", "qua", "istos", "iste", "ista", "nobis", "vobis",
    "meus", "tuus", "suus", "sua", "eorum", "earum", "hunc", "hanc", "his",
    "ac", "ad", "ex", "ut", "si", "per", "pro", "sub", "super", "ab", "ob",
    "ne", "an", "at", "aut", "dum", "iam", "jam", "tum", "tunc", "sic",
    "ita", "ait", "hic", "hinc", "inde", "magis", "minus", "modo", "multa",
    "multum", "nihil", "nunc", "olim", "omnis", "omnes", "paulo", "plane",
    "postea", "praeter", "primum", "proinde", "quid", "quis", "quomodo",
    "satis", "sicut", "simul", "tantum", "totus", "unde", "utinam", "verum",
    "esse", "esset", "bonum", "malum", "homo", "homines", "verbum", "verba",
    "lex", "fides", "gratia", "peccatum", "spiritus", "sanctus", "sancti",
    "caelum", "coelum", "terra", "aqua", "ignis", "dies", "nox", "anima",
    "corpus", "mens", "vita", "mors", "lux", "tenebrae", "populus", "regnum",
    "rex", "propheta", "apostolus", "ecclesia", "evangelium", "scriptura",
    "domini", "deo", "deum", "dei", "christus", "christi", "jesus", "iesus",
}
WORD_RE = re.compile(r"[A-Za-z][A-Za-z'’\-]*")


def is_latin_only(line: str) -> bool:
    words = [w.lower().strip("'’-") for w in WORD_RE.findall(line)]
    if not words:
        return False
    en = sum(1 for w in words if w in EN_STOP)
    la = sum(1 for w in words if w in LATIN_MARK)
    if en >= 1:
        return False
    # 영어 불용어가 하나도 없고 라틴어 표지가 두 개 이상이면 라틴어 행으로 본다
    return la >= 2 or (la >= 1 and len(words) >= 5)


def clean_para(text: str) -> str:
    text = text.replace("\u00a0", " ")
    text = re.sub(r"-\s*\n\s*(?=[a-z])", "", text)  # 줄바꿈 하이픈 복원
    text = re.sub(r"\s*\n\s*", " ", text)
    text = WS_RE.sub(" ", text)
    return text.strip()


HEADER_RE = re.compile(r"^(John Calvin\b|Comm on\b|Calvin's Commentaries)")
PAGENO_RE = re.compile(r"^\d{1,5}$")



SENT_END = ".!?:;”\"')]"


def merge_paragraphs(paras):
    """PDF 블록이 문장 중간에서 끊긴 경우 앞 문단에 이어 붙인다."""
    out = []
    for p in paras:
        if out and p:
            prev = out[-1]
            if prev and prev[-1] not in SENT_END and (p[0].islower() or p[0] in "([“‘"):
                out[-1] = prev + " " + p
                continue
        out.append(p)
    return out


def assemble(paras, strip_chapter=False):
    paras = merge_paragraphs([x for x in paras if x])
    text = "\n\n".join(paras)
    if strip_chapter:
        text = re.sub(r"^CHAPTER \d+\s+", "", text, count=1)
    return text


KO_NAMES = []
for _b in BIBLE:
    KO_NAMES.append((_b[2], _b[1]))
KO_NAMES += [("Psalms", "시편"), ("Psalm", "시편"), ("Song of Solomon", "아가"),
             ("1 Samuel", "사무엘상"), ("2 Samuel", "사무엘하"), ("1 Kings", "열왕기상"),
             ("2 Kings", "열왕기하"), ("1 Chronicles", "역대상"), ("2 Chronicles", "역대하"),
             ("1 Corinthians", "고린도전서"), ("2 Corinthians", "고린도후서"),
             ("1 Thessalonians", "데살로니가전서"), ("2 Thessalonians", "데살로니가후서"),
             ("1 Timothy", "디모데전서"), ("2 Timothy", "디모데후서"),
             ("1 Peter", "베드로전서"), ("2 Peter", "베드로후서"),
             ("1 John", "요한일서"), ("2 John", "요한이서"), ("3 John", "요한삼서")]
KO_NAMES.sort(key=lambda x: len(x[0]), reverse=True)


def ko_title(title):
    """'Leviticus 19:36,37; 20:8' → '레위기 19:36,37; 20:8'"""
    out = title
    for en, ko in KO_NAMES:
        out = re.sub(r"(?<![A-Za-z])" + re.escape(en) + r"(?![A-Za-z])", ko, out)
    return out


def trim_to_ref(paras, refs, limit=4):
    """절 머리글('EXODUS 3 …')이 나오기 전의 앞 장 꼬리를 잘라낸다."""
    if not refs:
        return paras
    names = sorted({BIBLE_BY_ID[b][2] for b, _ in refs if b in BIBLE_BY_ID}, key=len, reverse=True)
    if not names:
        return paras
    pats = []
    for b, ch in refs:
        for nm in [BIBLE_BY_ID[b][2]] if b in BIBLE_BY_ID else []:
            pats.append(re.compile(r"^\s*" + re.escape(nm) + r"\s*" + str(ch) + r"\b", re.I))
    for i, para in enumerate(paras[:limit]):
        for pat in pats:
            if pat.match(para):
                # 머리글만 있는 짧은 문단은 소제목과 겹치므로 버린다
                return paras[i + 1:] if len(para) < 80 else paras[i:]
    return paras


def page_paragraphs(page, clip_top=52, clip_bottom=736, drop_latin=True):
    """한 페이지에서 문단 목록을 뽑는다.

    - 머리글(John Calvin / Comm on …)·쪽번호·라틴어 인용행은 버린다.
    - CCEL 판본은 성구 인용 부분만 라틴어(오른쪽)·영어(왼쪽) 두 단으로 되어 있어,
      같은 높이에 영어 단(끝 x<=305)과 짝을 이루는 오른쪽 단 행을 라틴어로 보고 버린다.
    """
    data = page.get_text("dict")
    lines = []
    for b in data["blocks"]:
        if b.get("type") != 0:
            continue
        for ln in b["lines"]:
            x0, y0, x1, y1 = ln["bbox"]
            if y1 < clip_top or y0 > clip_bottom:
                continue
            text = "".join(sp["text"] for sp in ln["spans"]).strip()
            if not text:
                continue
            lines.append({"x0": x0, "y0": y0, "x1": x1, "text": text, "block": b.get("number", 0)})
    # 오른쪽 단(라틴어) 판별
    left = [l for l in lines if l["x1"] <= 306]
    right_ids = set()
    if drop_latin:
        for l in lines:
            if l["x0"] >= 300:
                if any(abs(l2["y0"] - l["y0"]) < 3 for l2 in left):
                    right_ids.add(id(l))
    paras = []
    cur_block = None
    buf = []
    for l in lines:
        if id(l) in right_ids:
            continue
        t = l["text"]
        if PAGENO_RE.match(t):
            continue
        if HEADER_RE.match(t) and len(t) < 60:
            continue
        if drop_latin and is_latin_only(t):
            continue
        if cur_block is not None and l["block"] != cur_block and buf:
            paras.append(clean_para("\n".join(buf)))
            buf = []
        cur_block = l["block"]
        buf.append(t)
    if buf:
        paras.append(clean_para("\n".join(buf)))
    return [p for p in paras if p]


# ================================================================= 칼빈 주석
CAL_VOLUMES = {
    # volume_no: [(book_id, anchor_title_of_commentary_start_or_None), ...]
    1: [("genesis", None)],
    2: [("genesis", None)],
    7: [("joshua", None)],
    8: [("psalms", None)],
    9: [("psalms", None)],
    10: [("psalms", None)],
    11: [("psalms", None)],
    12: [("psalms", None)],
    13: [("isaiah", None)],
    14: [("isaiah", None)],
    15: [("isaiah", None)],
    16: [("isaiah", None)],
    17: [("jeremiah", None)],
    18: [("jeremiah", None)],
    19: [("jeremiah", None)],
    20: [("jeremiah", None)],
    21: [("jeremiah", None), ("lamentations", "Commentary on Lamentations")],
    22: [("ezekiel", None)],
    23: [("ezekiel", None)],
    24: [("daniel", None)],
    25: [("daniel", None)],
    26: [("hosea", None)],
    27: [("joel", None), ("amos", "Commentary on Amos"), ("obadiah", "Commentary on Obadiah")],
    28: [("jonah", None), ("micah", "Commentary on Micah"), ("nahum", "Commentary on Nahum")],
    29: [("habakkuk", None), ("zephaniah", "Commentary on Zephaniah"), ("haggai", "Commentary on Haggai")],
    30: [("zechariah", None), ("malachi", "Commentary on Malachi")],
    34: [("john", None)],
    35: [("john", None)],
    36: [("acts", None)],
    37: [("acts", None)],
    38: [("romans", None)],
    39: [("1corinthians", None)],
    40: [("1corinthians", None), ("2corinthians", "Commentary on 2 Corinthians")],
    41: [("galatians", None), ("ephesians", "Commentary on Ephesians")],
    42: [("philippians", None), ("colossians", "Commentary on Colossians"),
         ("1thessalonians", "Commentary on First Thessalonians"),
         ("2thessalonians", "Commentary on Second Thessalonians")],
    43: [("1timothy", None), ("2timothy", "Commentary on Second Timothy"),
         ("titus", "Commentary on Titus"), ("philemon", "Commentary on Philemon")],
    44: [("hebrews", None)],
    45: [("1peter", None), ("1john", "Commentary on First John"), ("james", "Commentary on James"),
         ("2peter", "Commentary on Second Peter"), ("jude", "Commentary on Jude")],
}
CAL_HARMONY_LAW = [3, 4, 5, 6]
CAL_HARMONY_GOSPEL = [31, 32, 33]

STOP_RE = re.compile(
    r"^(Indexes|Index of |Scripture Translations$|Calvin's Scripture Translations|Translation of |"
    r"A Translation of |Addenda|Tables and Indices|Notes and Comments$|Dissertations$|"
    r"List of Major Interpreters|Ancient Versions and Codexes|Analysis of Daniel|"
    r"Ancient Codexes and Versions|List of Commentators on Daniel|The Sun-Dial of Ahaz|"
    r"Appendix of Additional Notations|Translations?$)"
)
CH_RE = re.compile(r"^Chapter (\d+)$")
PS_RE = re.compile(r"^Psalm (\d+)( \(cont\.\))?$")


class Calvin:
    def __init__(self, path):
        self.doc = pymupdf.open(path)
        self.toc = self.doc.get_toc()
        self._vols = [(i, t) for i, t in enumerate(self.toc) if t[0] == 1 and t[1].startswith("calcom")]
        self.vol_range = {}
        for k, (i, t) in enumerate(self._vols):
            no = int(t[1][6:8])
            end = self._vols[k + 1][0] if k + 1 < len(self._vols) else len(self.toc)
            self.vol_range[no] = (i + 1, end, t[2])

    def entries(self, no):
        s, e, _ = self.vol_range[no]
        return self.toc[s:e]

    def body_end(self, no):
        """본문이 끝나는 쪽(색인·번역·부록 시작)."""
        _, _, start = self.vol_range[no]
        first_ch = None
        for lvl, title, page in self.entries(no):
            if lvl == 2 and (CH_RE.match(title) or PS_RE.match(title)):
                first_ch = page
                break
        best = None
        for lvl, title, page in self.entries(no):
            if lvl <= 3 and STOP_RE.match(title):
                if first_ch is not None and page <= first_ch:
                    continue
                if best is None or page < best:
                    best = page
        return best

    def paras(self, p0, p1):
        """TOC 쪽번호(1부터) 기준으로 p0~p1 쪽의 문단을 모은다."""
        out = []
        for p in range(max(1, p0), min(p1 + 1, self.doc.page_count + 1)):
            out.extend(page_paragraphs(self.doc[p - 1]))
        return out

    # ---- 일반 주석 권
    def segments(self):
        """(book_id, vol, start_page, stop_page) 목록"""
        segs_out = []
        for vol, segs in CAL_VOLUMES.items():
            end = self.body_end(vol)
            _, _, vstart = self.vol_range[vol]
            bounds = []
            for book, anchor in segs:
                page = vstart
                if anchor:
                    for lvl, title, pg in self.entries(vol):
                        if lvl == 2 and title == anchor:
                            page = pg
                            break
                    else:
                        raise SystemExit(f"anchor not found: {vol} {anchor}")
                bounds.append((page, book))
            bounds.sort()
            for bi, (page, book) in enumerate(bounds):
                stop = bounds[bi + 1][0] if bi + 1 < len(bounds) else (end or 10 ** 9)
                segs_out.append((book, vol, page, stop))
        return segs_out

    def standard_books(self):
        books = defaultdict(list)  # book_id -> [(chapter_no, page)]
        for vol, segs in CAL_VOLUMES.items():
            end = self.body_end(vol)
            _, _, vstart = self.vol_range[vol]
            bounds = []
            for book, anchor in segs:
                page = vstart
                if anchor:
                    for lvl, title, pg in self.entries(vol):
                        if lvl == 2 and title == anchor:
                            page = pg
                            break
                    else:
                        raise SystemExit(f"anchor not found: {vol} {anchor}")
                bounds.append((page, book))
            bounds.sort()
            for bi, (page, book) in enumerate(bounds):
                stop = bounds[bi + 1][0] if bi + 1 < len(bounds) else (end or 10 ** 9)
                seen = set()
                for lvl, title, pg in self.entries(vol):
                    if not (page <= pg < stop):
                        continue
                    m = CH_RE.match(title) or PS_RE.match(title)
                    if not m:
                        continue
                    n = int(m.group(1))
                    if n in seen:
                        continue
                    seen.add(n)
                    books[book].append((n, pg, vol, stop))
        return books

    def build_by_refs(self, book_id, vol, start, stop):
        """'Chapter N' 표제가 없는 책(요나·미가·나훔·빌레몬)은 구절 참조로 나눈다."""
        ents = [(l, t, p) for l, t, p in self.entries(vol) if start <= p < stop and l >= 3]
        units = []
        for i, (l, t, p) in enumerate(ents):
            refs = [(b, 1 if CHAPTERS[book_id] == 1 else c) for b, c in refs_in(t) if b == book_id]
            if not refs:
                continue
            has_child = False
            j = i + 1
            while j < len(ents) and ents[j][0] > l:
                if any(r[0] == book_id for r in refs_in(ents[j][1])):
                    has_child = True
                    break
                j += 1
            if has_child:
                continue
            units.append({"title": t, "start": p, "refs": refs})
        pages = sorted({u["start"] for u in units})
        nxt = {p: (pages[i + 1] if i + 1 < len(pages) else stop) for i, p in enumerate(pages)}
        by_ch = defaultdict(list)
        for u in units:
            text = assemble(trim_to_ref(self.paras(u["start"], max(u["start"], nxt[u["start"]] - 1)), u["refs"]))
            if not text.strip():
                continue
            for book, ch in u["refs"]:
                by_ch[ch].append({"title": ko_title(u["title"]), "text": text})
        chapters = []
        for ch in sorted(by_ch):
            secs = by_ch[ch]
            chapters.append({
                "n": ch,
                "label": f"{BIBLE_BY_ID[book_id][2]} {ch}",
                "sections": secs,
                "text": "\n\n".join(f"### {x['title']}\n{x['text']}" for x in secs),
            })
        return chapters

    def ref_page(self, book_id, n, vols):
        """목차의 구절 표제(예: 'Amos 2:1-3')에서 그 장이 시작하는 쪽을 찾는다."""
        best = None
        for vol in vols:
            for lvl, title, page in self.entries(vol):
                if (book_id, n) in refs_in(title):
                    if best is None or page < best[0]:
                        best = (page, vol)
        return best

    def build_standard(self, out_books):
        books = self.standard_books()
        segs = self.segments()
        for book_id, chs in books.items():
            segs_list = []
            for n, pg, vol, stop in chs:
                segs_list.append({"n": n, "start": pg, "vol": vol, "stop": stop})
            # 표제가 빠진 장을 구절 표제로 보충한다(예: 칼빈 아모스 2장)
            have = {x["n"] for x in segs_list}
            vols = [v for (b, v, _, _) in segs if b == book_id]
            for n in range(1, CHAPTERS[book_id] + 1):
                if n in have:
                    continue
                found = self.ref_page(book_id, n, vols)
                if found:
                    segs_list.append({"n": n, "start": found[0], "vol": found[1],
                                      "stop": self.body_end(found[1]) or 10 ** 9})
                    have.add(n)
            segs_list.sort(key=lambda x: (x["start"], x["n"]))
            # 각 구간의 끝 쪽
            for i, sg in enumerate(segs_list):
                nxt = None
                for j in range(i + 1, len(segs_list)):
                    if segs_list[j]["start"] > sg["start"]:
                        nxt = segs_list[j]["start"]
                        break
                end_page = (nxt - 1) if nxt else (min(sg["stop"], self.body_end(sg["vol"]) or sg["start"] + 5) - 1)
                sg["end"] = max(sg["start"], end_page)
            merged = OrderedDict()
            for sg in segs_list:
                text = assemble(self.paras(sg["start"], sg["end"]), strip_chapter=True)
                merged.setdefault(sg["n"], []).append(text)
            chapters = []
            for n in sorted(merged):
                chapters.append({
                    "n": n,
                    "label": f"{BIBLE_BY_ID[book_id][2]} {n}",
                    "text": "\n\n".join(t for t in merged[n] if t),
                })
            out_books[book_id] = chapters

        for book_id, vol, start, stop in segs:
            if book_id in out_books and out_books[book_id]:
                continue
            chapters = self.build_by_refs(book_id, vol, start, stop)
            if chapters:
                out_books[book_id] = chapters

    # ---- 조화주석 공통: 구절 참조를 가진 가장 깊은 항목을 절 단위로 삼는다
    def harmony_units(self, vols, part_prefix):
        units = []
        for vol in vols:
            end = self.body_end(vol) or 10 ** 9
            ents = [(l, t, p) for l, t, p in self.entries(vol) if l >= 2 and p < end]
            start_i = 0
            for i, (l, t, p) in enumerate(ents):
                if t.startswith(part_prefix):
                    start_i = i + 1
                    break
            ents = ents[start_i:]
            context = ""
            last_book = None
            for i, (l, t, p) in enumerate(ents):
                if l == 2:
                    context = t
                    continue
                if l < 3:
                    continue
                refs = refs_in(t)
                if not refs:
                    m = re.match(r"^Chapter (\d+)$", t)
                    if m and last_book:
                        refs = [(last_book, int(m.group(1)))]
                if not refs:
                    continue
                # 자식 항목에도 구절 참조가 있으면 부모는 건너뛴다
                has_child = False
                j = i + 1
                while j < len(ents) and ents[j][0] > l:
                    if refs_in(ents[j][1]):
                        has_child = True
                        break
                    j += 1
                if has_child:
                    last_book = refs[0][0]
                    continue
                last_book = refs[0][0]
                units.append({"title": t, "start": p, "refs": refs, "context": context, "vol": vol})
        # 같은 쪽에서 시작하는 항목은 같은 본문 범위를 나눠 갖는다(권별로 계산)
        for vol in vols:
            vu = [u for u in units if u["vol"] == vol]
            pages = sorted({u["start"] for u in vu})
            body_end = self.body_end(vol) or 10 ** 9
            nxt = {p: (pages[i + 1] if i + 1 < len(pages) else body_end) for i, p in enumerate(pages)}
            for u in vu:
                u["end"] = max(u["start"], nxt[u["start"]] - 1)
        return units

    def build_harmony(self, vols, part_prefix, allow_books):
        units = self.harmony_units(vols, part_prefix)
        by_book = defaultdict(lambda: defaultdict(list))
        cache = {}
        for u in units:
            by_book_units = [r for r in u["refs"] if r[0] in allow_books]
            if not by_book_units:
                continue
            key = (u["start"], u["end"])
            if key not in cache:
                cache[key] = assemble(trim_to_ref(self.paras(u["start"], u["end"]), u["refs"]))
            text = cache[key]
            if not text.strip():
                continue
            for book, ch in by_book_units:
                by_book[book][ch].append({"title": ko_title(u["title"]), "text": text,
                                          "context": u["context"], "page": u["start"]})
        out = {}
        for book, chmap in by_book.items():
            chapters = []
            for ch in sorted(chmap):
                secs = chmap[ch]
                chapters.append({
                    "n": ch,
                    "label": f"{BIBLE_BY_ID[book][2]} {ch}",
                    "source": part_prefix.split(",")[0],
                    "sections": secs,
                    "text": "\n\n".join(f"### {s['title']}\n{s['text']}" for s in secs),
                })
            if chapters:
                out[book] = chapters
        return out


GOSPEL_BOOKS = {"matthew": "matthew", "mark": "mark", "luke": "luke"}
# 제목에서 성경 참조 추출: "Matthew 5:1-12;Luke 6:20-26"
REF_RE = re.compile(
    r"(1|2|3)?\s*(Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|"
    r"Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|"
    r"Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|"
    r"Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|"
    r"Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|"
    r"John|Jude|Revelation)\s*(\d+)?"
)
REF_SIMPLE = re.compile(r"([1-3]?\s?[A-Z][A-Za-z ]{2,20}?)\s+(\d+)[:.](\d+)")
NAME_MAP = [
    ("1 Samuel", "1samuel"), ("2 Samuel", "2samuel"), ("1 Kings", "1kings"), ("2 Kings", "2kings"),
    ("1 Chronicles", "1chronicles"), ("2 Chronicles", "2chronicles"),
    ("1 Corinthians", "1corinthians"), ("2 Corinthians", "2corinthians"),
    ("1 Thessalonians", "1thessalonians"), ("2 Thessalonians", "2thessalonians"),
    ("1 Timothy", "1timothy"), ("2 Timothy", "2timothy"),
    ("1 Peter", "1peter"), ("2 Peter", "2peter"), ("1 John", "1john"), ("2 John", "2john"),
    ("3 John", "3john"), ("Song of Solomon", "song"), ("Psalms", "psalms"), ("Psalm", "psalms"),
    ("Genesis", "genesis"), ("Exodus", "exodus"), ("Leviticus", "leviticus"), ("Numbers", "numbers"),
    ("Deuteronomy", "deuteronomy"), ("Joshua", "joshua"), ("Judges", "judges"), ("Ruth", "ruth"),
    ("Ezra", "ezra"), ("Nehemiah", "nehemiah"), ("Esther", "esther"), ("Job", "job"),
    ("Proverbs", "proverbs"), ("Ecclesiastes", "ecclesiastes"), ("Isaiah", "isaiah"),
    ("Jeremiah", "jeremiah"), ("Lamentations", "lamentations"), ("Ezekiel", "ezekiel"),
    ("Daniel", "daniel"), ("Hosea", "hosea"), ("Joel", "joel"), ("Amos", "amos"),
    ("Obadiah", "obadiah"), ("Jonah", "jonah"), ("Micah", "micah"), ("Nahum", "nahum"),
    ("Habakkuk", "habakkuk"), ("Zephaniah", "zephaniah"), ("Haggai", "haggai"),
    ("Zechariah", "zechariah"), ("Malachi", "malachi"), ("Matthew", "matthew"), ("Mark", "mark"),
    ("Luke", "luke"), ("John", "john"), ("Acts", "acts"), ("Romans", "romans"),
    ("Galatians", "galatians"), ("Ephesians", "ephesians"), ("Philippians", "philippians"),
    ("Colossians", "colossians"), ("Titus", "titus"), ("Philemon", "philemon"),
    ("Hebrews", "hebrews"), ("James", "james"), ("Jude", "jude"), ("Revelation", "revelation"),
]
REF_FIND = re.compile(
    r"((?:[123]\s)?(?:Song of Solomon|Chronicles|Thessalonians|Corinthians|Timothy|Samuel|Kings|"
    r"Peter|John|Psalms?|Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Ezra|"
    r"Nehemiah|Esther|Job|Proverbs|Ecclesiastes|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|"
    r"Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|"
    r"Matthew|Mark|Luke|Acts|Romans|Galatians|Ephesians|Philippians|Colossians|Titus|Philemon|"
    r"Hebrews|James|Jude|Revelation))\s*(\d+)"
)


def refs_in(text: str):
    """제목에서 (책, 장) 목록을 뽑는다."""
    found = []
    for m in REF_FIND.finditer(text):
        name, ch = m.group(1), int(m.group(2))
        book = None
        for k, v in NAME_MAP:
            if name == k:
                book = v
                break
        if book:
            if not found or found[-1] != (book, ch):
                found.append((book, ch))
    return found


def build_calvin():
    cal = Calvin(CAL_PDF)
    books = {}
    cal.build_standard(books)

    # ---- 율법 조화주석(출·레·민·신) / 복음서 조화주석(마·막·눅)
    law = cal.build_harmony(CAL_HARMONY_LAW, "Harmony of the Law, Part",
                            {"exodus", "leviticus", "numbers", "deuteronomy"})
    gos = cal.build_harmony(CAL_HARMONY_GOSPEL, "Harmony of the Evangelists",
                            {"matthew", "mark", "luke"})
    books.update(law)
    books.update(gos)
    return books



# ============================================================ 카일·델리치
KD_NAMES = {
    "Genesis": "genesis", "Exodus": "exodus", "Leviticus": "leviticus", "Numbers": "numbers",
    "Deuteronomy": "deuteronomy", "Joshua": "joshua", "Judges": "judges", "Ruth": "ruth",
    "1 Samuel": "1samuel", "2 Samuel": "2samuel", "1 Kings": "1kings", "2 Kings": "2kings",
    "1 Chronicles": "1chronicles", "2 Chronicles": "2chronicles", "Ezra": "ezra",
    "Nehemiah": "nehemiah", "Esther": "esther", "Job": "job", "Psalms": "psalms",
    "Proverbs": "proverbs", "Ecclesiastes": "ecclesiastes", "Song of Solomon": "song",
    "Isaiah": "isaiah", "Jeremiah": "jeremiah", "Lamentations": "lamentations",
    "Ezekiel": "ezekiel", "Daniel": "daniel", "Hosea": "hosea", "Joel": "joel", "Amos": "amos",
    "Obadiah": "obadiah", "Jonah": "jonah", "Micah": "micah", "Nahum": "nahum",
    "Habakkuk": "habakkuk", "Zephaniah": "zephaniah", "Haggai": "haggai",
    "Zechariah": "zechariah", "Malachi": "malachi",
}


def build_kd():
    doc = pymupdf.open(KD_PDF)
    toc = doc.get_toc()
    books = OrderedDict()
    for lvl, title, page in toc:
        if lvl == 1:
            book = KD_NAMES.get(title)
            if not book:
                raise SystemExit(f"unknown book: {title}")
            books[book] = {"start": page, "items": []}
        elif lvl == 2:
            books[list(books)[-1]]["items"].append((title, page))
    keys = list(books)
    for i, book in enumerate(keys):
        stop = books[keys[i + 1]]["start"] if i + 1 < len(keys) else doc.page_count + 1
        pages = OrderedDict()
        for title, page in books[book]["items"]:
            if title.startswith("Introduction"):
                pages[0] = page
            else:
                m = re.search(r"(\d+)$", title)
                if m and int(m.group(1)) not in pages:
                    pages[int(m.group(1))] = page
        # 목차에 빠진 장을 본문 머리글("2 Chronicles 22")로 보충
        en = BIBLE_BY_ID[book][2]
        canon = CHAPTERS[book]
        for n in range(1, canon + 1):
            if n in pages:
                continue
            lo = max([p for k, p in pages.items() if k < n] or [books[book]["start"]])
            hi = min([p for k, p in pages.items() if k > n] or [stop])
            for pg in range(lo, hi):
                head = [l.strip() for l in doc[pg - 1].get_text("text").split("\n")[:4]]
                if any(re.match(r"^" + re.escape(en) + r"\s+" + str(n) + r"\b", h) for h in head):
                    pages[n] = pg
                    break
        ordered = sorted(pages.items(), key=lambda kv: kv[1])
        chapters = []
        for j, (n, page) in enumerate(ordered):
            end = ordered[j + 1][1] if j + 1 < len(ordered) else stop
            paras = []
            for p in range(page, max(page, end)):
                paras.extend(page_paragraphs(doc[p - 1], clip_top=40, clip_bottom=765, drop_latin=False))
            chapters.append({"n": n, "label": "Introduction" if n == 0 else f"{en} {n}",
                             "text": assemble(paras)})
        chapters.sort(key=lambda c: c["n"])
        books[book]["chapters"] = chapters
    return {b: v["chapters"] for b, v in books.items()}


# ============================================================= 매튜 헨리
MH_IDS = {
    "gen": "genesis", "exo": "exodus", "lev": "leviticus", "num": "numbers", "deu": "deuteronomy",
    "jos": "joshua", "jdg": "judges", "rut": "ruth", "1sa": "1samuel", "2sa": "2samuel",
    "1ki": "1kings", "2ki": "2kings", "1ch": "1chronicles", "2ch": "2chronicles", "ezr": "ezra",
    "neh": "nehemiah", "est": "esther", "job": "job", "psa": "psalms", "pro": "proverbs",
    "ecc": "ecclesiastes", "sng": "song", "isa": "isaiah", "jer": "jeremiah", "lam": "lamentations",
    "eze": "ezekiel", "dan": "daniel", "hos": "hosea", "jol": "joel", "amo": "amos",
    "oba": "obadiah", "jon": "jonah", "mic": "micah", "nah": "nahum", "hab": "habakkuk",
    "zep": "zephaniah", "hag": "haggai", "zec": "zechariah", "mal": "malachi", "mat": "matthew",
    "mrk": "mark", "luk": "luke", "jhn": "john", "act": "acts", "rom": "romans",
    "1co": "1corinthians", "2co": "2corinthians", "gal": "galatians", "eph": "ephesians",
    "php": "philippians", "col": "colossians", "1th": "1thessalonians", "2th": "2thessalonians",
    "1ti": "1timothy", "2ti": "2timothy", "tit": "titus", "phm": "philemon", "heb": "hebrews",
    "jas": "james", "1pe": "1peter", "2pe": "2peter", "1jn": "1john", "2jn": "2john",
    "3jn": "3john", "jud": "jude", "rev": "revelation",
}


def tidy_wrapped(text):
    """고정 폭으로 끊긴 줄을 문단 단위로 다시 이어 붙인다(매튜 헨리 원본용)."""
    out = []
    for para in re.split(r"\n\s*\n", text.strip()):
        lines = [ln.strip() for ln in para.split("\n")]
        buf = ""
        for ln in lines:
            if not ln:
                continue
            if not buf:
                buf = ln
            elif re.search(r"[A-Za-z]-$", buf) and ln[:1].islower():
                buf = buf[:-1] + ln
            else:
                buf += " " + ln
        if buf:
            out.append(buf)
    return "\n\n".join(out)


def build_mh():
    src = os.path.join(ROOT, "scripts", "_mh_raw")
    books = OrderedDict()
    for old, book in MH_IDS.items():
        d = json.load(open(os.path.join(src, f"{old}.json"), encoding="utf-8"))
        chs = []
        for k in sorted(d["chapters"], key=lambda x: int(x)):
            text = tidy_wrapped(d["chapters"][k])
            chs.append({"n": int(k), "label": f"{BIBLE_BY_ID[book][2]} {k}", "text": text})
        books[book] = chs
    return books


def write_json(path, obj, indent=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":") if indent is None else None,
                  indent=indent)


def write_books(commentary, books, stats, meta):
    total_chars = 0
    for book_id, chapters in sorted(books.items(), key=lambda kv: ORDER[kv[0]]):
        chapters.sort(key=lambda c: c["n"])
        obj = {
            "id": f"{commentary}/{book_id}",
            "commentary": commentary,
            "book": book_id,
            "name": BIBLE_BY_ID[book_id][1],
            "nameEn": BIBLE_BY_ID[book_id][2],
            "abbr": BIBLE_BY_ID[book_id][3],
            "testament": BIBLE_BY_ID[book_id][5],
            "chapters": chapters,
        }
        write_json(os.path.join(DATA, commentary, f"{book_id}.json"), obj)
        chars = sum(len(c["text"]) for c in chapters)
        total_chars += chars
        note = ""
        if commentary == "calvin" and BIBLE_BY_ID[book_id][5] != "harmony":
            srcs = {c.get("source", "") for c in chapters} - {""}
            if srcs:
                note = "  (" + ", ".join(sorted(srcs)) + ")"
        print(f"{commentary}/{book_id:16s} 장 {len(chapters):3d}자 {chars:9,d}{note}")
        stats.setdefault(commentary, {})[book_id] = {
            "chapters": len(chapters),
            "chars": chars,
            "nums": sorted(c["n"] for c in chapters),
        }
    print(f"{commentary} 합계: {total_chars:,d}자")
    return total_chars


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    sp = os.path.join(ROOT, "scripts", "_stats.json")
    stats = json.load(open(sp, encoding="utf-8")) if os.path.exists(sp) else {}
    for name, fn in (("calvin", build_calvin), ("kd", build_kd), ("mh", build_mh)):
        if which not in ("all", name):
            continue
        books = fn()
        write_books(name, books, stats, {})
    json.dump(stats, open(os.path.join(ROOT, "scripts", "_stats.json"), "w"),
              ensure_ascii=False, indent=1)
    build_manifest()




# ------------------------------------------------------------- manifest.json
COMMENTARY_META = {
    "calvin": {
        "name": "칼빈 주석",
        "full": "Calvin's Commentaries",
        "lang": "영문",
        "note": "45권 합본 전체에서 추출. 출애굽기·레위기·민수기·신명기는 「율법 조화주석」에서, 마태·마가·누가복음은 「복음서 조화주석」에서 가져왔습니다.",
        "source": "01.Calvins Commentaries - Complete (John Calvin)allvols.pdf · 16,461쪽",
    },
    "kd": {
        "name": "카일·델리치 구약주석",
        "full": "Keil & Delitzsch Commentary on the Old Testament",
        "lang": "영문",
        "note": "구약 39권 전체. 각 권 서론(Introduction)은 ‘서론’으로 함께 들어 있습니다.",
        "source": "02.Commentary-on-the-Old-Testament (Keil & Delitzsch).pdf · 11,702쪽",
    },
    "mh": {
        "name": "매튜 헨리 주석",
        "full": "Matthew Henry's Commentary on the Whole Bible",
        "lang": "영문",
        "note": "구약·신약 66권 전체.",
        "source": "03.Unabridged-Matthew-Henry's Commentary (Matthew Henry).pdf",
    },
}


# --------------------------------------------------- 표지·저작권(서지) 정보
# 출처: 01.Calvins ... PDF 의 각 권 'About this book' 페이지(46권 전부)와
#       02.Commentary-on-the-Old-Testament PDF 1~7쪽, 36.Matthew-Henrys PDF 2쪽,
#       35.Calvin_Commentary on Philippians PDF 2·7쪽(CCEL 저작권 안내문).
# 원문 추출본: scripts/calvin_volumes.json
CCEL_TERMS = (
    "This PDF file is copyrighted by the Christian Classics Ethereal Library. "
    "It may be freely copied for non-commercial purposes as long as it is not modified. "
    "All other rights are reserved. Written permission is required for commercial use."
)

COMP_COVER = {
    "calvin": {
        "title": "Calvin's Commentaries",
        "subtitle": "Complete — from the Calvin Translation Society edition",
        "author": "John Calvin (1509–1564)",
        "publisher": "Grand Rapids, MI: Christian Classics Ethereal Library",
        "edition": "Calvin Translation Society English edition",
        "source": "Christian Classics Ethereal Library (ccel.org) · 45권 합본 16,461쪽",
        "url": "https://www.ccel.org/ccel/calvin",
        "rights": "Copyright Christian Classics Ethereal Library",
        "terms": CCEL_TERMS,
        "note": "본문은 CCEL 전자본(calcom01–45)을 그대로 옮긴 영문입니다. "
                "원저는 칼빈의 라틴어 주석을 Calvin Translation Society가 영역한 판본입니다.",
    },
    "kd": {
        "title": "Commentary on the Old Testament",
        "subtitle": "구약 39권 전체",
        "author": "C. F. Keil and Franz Delitzsch",
        "publisher": "19세기 독일 원저의 영역본 — 이 PDF에는 출판사·저작권 표시가 없습니다",
        "edition": "영역본(19세기 후반)",
        "source": "02.Commentary-on-the-Old-Testament (Keil & Delitzsch).pdf · 11,702쪽",
        "url": "",
        "rights": "공유 영역(Public Domain)",
        "terms": "카일·델리치의 구약주석은 19세기에 출판된 뒤 저작권 보호 기간이 끝난 "
                 "공유 영역 문헌입니다. 이 PDF에는 별도의 저작권 페이지가 없습니다.",
        "note": "원저 표지: “Commentary on the Old Testament — C. F. Keil and Franz Delitzsch” "
                "(PDF 2쪽). 저자: Carl Friedrich Keil (1807–1888), Franz Delitzsch (1813–1890).",
    },
    "mh": {
        "title": "Unabridged Matthew Henry's Commentary on the Whole Bible",
        "subtitle": "구약·신약 66권 전체",
        "author": "Matthew Henry (1662–1714)",
        "publisher": "공유 영역(Public Domain) — 원저 1706–1721년 출간",
        "edition": "Unabridged (전문판)",
        "source": "03.Unabridged-Matthew-Henry's Commentary (Matthew Henry).pdf · 66권",
        "url": "",
        "rights": "Public Domain",
        "terms": "매튜 헨리(1662–1714)의 『An Exposition of the Old and New Testament』(1706–1721)을 "
                 "저본으로 한 공유 영역 자료입니다. 저작권 제한 없이 인용·배포할 수 있습니다.",
        "note": "원본 표지: “MATTHEW HENRY'S COMPLETE COMMENTARY ON THE WHOLE BIBLE” "
                "(36.Matthew-Henrys-Philippians PDF 2쪽).",
    },
}

CALVIN_VOL_META = {
    1: dict(title='Commentary on Genesis - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom01.html', rights='Copyright Christian Classics Ethereal Library', firstPublished='1578', publicationHistory='1847 (Calvin Society)', printBasis='Baker, 1996'),
    2: dict(title='Commentary on Genesis - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom02.html', rights='Copyright Christian Classics Ethereal Library', firstPublished='1578', publicationHistory='1847 (Calvin Society)', printBasis='Baker, 1996'),
    3: dict(title='Harmony of the Law - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom03.html', rights='Copyright Christian Classics Ethereal Library'),
    4: dict(title='Harmony of the Law - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom04.html', rights='Copyright Christian Classics Ethereal Library'),
    5: dict(title='Harmony of the Law - Volume 3', url='http://www.ccel.org/ccel/calvin/calcom05.html', rights='Copyright Christian Classics Ethereal Library'),
    6: dict(title='Harmony of the Law - Volume 4', url='http://www.ccel.org/ccel/calvin/calcom06.html', rights='Copyright Christian Classics Ethereal Library'),
    7: dict(title='Commentary on Joshua', url='http://www.ccel.org/ccel/calvin/calcom07.html', rights='Copyright Christian Classics Ethereal Library'),
    8: dict(title='Commentary on Psalms - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom08.html', rights='Copyright Christian Classics Ethereal Library'),
    9: dict(title='Commentary on Psalms - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom09.html', rights='Copyright Christian Classics Ethereal Library'),
    10: dict(title='Commentary on Psalms - Volume 3', url='http://www.ccel.org/ccel/calvin/calcom10.html', rights='Copyright Christian Classics Ethereal Library'),
    11: dict(title='Commentary on Psalms - Volume 4', url='http://www.ccel.org/ccel/calvin/calcom11.html', rights='Copyright Christian Classics Ethereal Library'),
    12: dict(title='Commentary on Psalms - Volume 5', url='http://www.ccel.org/ccel/calvin/calcom12.html', rights='Copyright Christian Classics Ethereal Library'),
    13: dict(title='Commentary on Isaiah - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom13.html', rights='Copyright Christian Classics Ethereal Library'),
    14: dict(title='Commentary on Isaiah - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom14.html', rights='Copyright Christian Classics Ethereal Library'),
    15: dict(title='Commentary on Isaiah - Volume 3', url='http://www.ccel.org/ccel/calvin/calcom15.html', rights='Copyright Christian Classics Ethereal Library'),
    16: dict(title='Commentary on Isaiah - Volume 4', url='http://www.ccel.org/ccel/calvin/calcom16.html', rights='Copyright Christian Classics Ethereal Library'),
    17: dict(title='Commentary on Jeremiah and Lamentations - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom17.html', rights='Copyright Christian Classics Ethereal Library'),
    18: dict(title='Commentary on Jeremiah and Lamentations - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom18.html', rights='Copyright Christian Classics Ethereal Library'),
    19: dict(title='Commentary on Jeremiah and Lamentations - Volume 3', url='http://www.ccel.org/ccel/calvin/calcom19.html', rights='Copyright Christian Classics Ethereal Library'),
    20: dict(title='Commentary on Jeremiah and Lamentations - Volume 4', url='http://www.ccel.org/ccel/calvin/calcom20.html', rights='Copyright Christian Classics Ethereal Library'),
    21: dict(title='Commentary on Jeremiah and Lamentations - Volume 5', url='http://www.ccel.org/ccel/calvin/calcom21.html', rights='Copyright Christian Classics Ethereal Library'),
    22: dict(title='Commentary on Ezekiel - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom22.html', rights='Copyright Christian Classics Ethereal Library'),
    23: dict(title='Commentary on Ezekiel - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom23.html', rights='Copyright Christian Classics Ethereal Library'),
    24: dict(title='Commentary on Daniel - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom24.html', rights='Copyright Christian Classics Ethereal Library'),
    25: dict(title='Commentary on Daniel - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom25.html', rights='Copyright Christian Classics Ethereal Library'),
    26: dict(title='Commentary on Hosea', url='http://www.ccel.org/ccel/calvin/calcom26.html', rights='Copyright Christian Classics Ethereal Library'),
    27: dict(title='Commentary on Joel, Amos, Obadiah', url='http://www.ccel.org/ccel/calvin/calcom27.html', rights='Copyright Christian Classics Ethereal Library'),
    28: dict(title='Commentary on Jonah, Micah, Nahum', url='http://www.ccel.org/ccel/calvin/calcom28.html', rights='Copyright Christian Classics Ethereal Library'),
    29: dict(title='Commentary on Habakkuk, Zephaniah, Haggai', url='http://www.ccel.org/ccel/calvin/calcom29.html', rights='Copyright Christian Classics Ethereal Library'),
    30: dict(title='Commentary on Zechariah, Malachi', url='http://www.ccel.org/ccel/calvin/calcom30.html', rights='Copyright Christian Classics Ethereal Library'),
    31: dict(title='Commentary on Matthew, Mark, Luke - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom31.html', rights='Copyright Christian Classics Ethereal Library'),
    32: dict(title='Commentary on Matthew, Mark, Luke - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom32.html', rights='Copyright Christian Classics Ethereal Library'),
    33: dict(title='Commentary on Matthew, Mark, Luke - Volume 3', url='http://www.ccel.org/ccel/calvin/calcom33.html', rights='Copyright Christian Classics Ethereal Library'),
    34: dict(title='Commentary on John - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom34.html', rights='Copyright Christian Classics Ethereal Library'),
    35: dict(title='Commentary on John - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom35.html', rights='Copyright Christian Classics Ethereal Library'),
    36: dict(title='Commentary on Acts - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom36.html', rights='Copyright Christian Classics Ethereal Library'),
    37: dict(title='Commentary on Acts - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom37.html', rights='Copyright Christian Classics Ethereal Library'),
    38: dict(title='Commentary on Romans', url='http://www.ccel.org/ccel/calvin/calcom38.html', rights='Copyright Christian Classics Ethereal Library'),
    39: dict(title='Commentary on Corinthians - Volume 1', url='http://www.ccel.org/ccel/calvin/calcom39.html', rights='Copyright Christian Classics Ethereal Library'),
    40: dict(title='Commentary on Corinthians - Volume 2', url='http://www.ccel.org/ccel/calvin/calcom40.html', rights='Copyright Christian Classics Ethereal Library'),
    41: dict(title='Commentary on Galatians and Ephesians', url='http://www.ccel.org/ccel/calvin/calcom41.html', rights='Copyright Christian Classics Ethereal Library'),
    42: dict(title='Commentary on Philippians, Colossians, and Thessalonians', url='http://www.ccel.org/ccel/calvin/calcom42.html', rights='Copyright Christian Classics Ethereal Library'),
    43: dict(title='Commentary on Timothy, Titus, Philemon', url='http://www.ccel.org/ccel/calvin/calcom43.html', rights='Copyright Christian Classics Ethereal Library'),
    44: dict(title='Commentary on Hebrews', url='http://www.ccel.org/ccel/calvin/calcom44.html', rights='Copyright Christian Classics Ethereal Library'),
    45: dict(title='Commentaries on the Catholic Epistles', url='http://www.ccel.org/ccel/calvin/calcom45.html', rights='Copyright Christian Classics Ethereal Library'),
}

# 책 → 그 책이 실린 칼빈 주석 권 번호(빌드 규칙과 같은 표에서 만든다)
CAL_BOOK_VOLS = defaultdict(list)
for _vol, _segs in CAL_VOLUMES.items():
    for _book, _anchor in _segs:
        if _vol not in CAL_BOOK_VOLS[_book]:
            CAL_BOOK_VOLS[_book].append(_vol)
for _vol in CAL_HARMONY_LAW:
    for _book in ("exodus", "leviticus", "numbers", "deuteronomy"):
        if _vol not in CAL_BOOK_VOLS[_book]:
            CAL_BOOK_VOLS[_book].append(_vol)
for _vol in CAL_HARMONY_GOSPEL:
    for _book in ("matthew", "mark", "luke"):
        if _vol not in CAL_BOOK_VOLS[_book]:
            CAL_BOOK_VOLS[_book].append(_vol)
for _book in CAL_BOOK_VOLS:
    CAL_BOOK_VOLS[_book].sort()

VOL_SUFFIX_RE = re.compile(r"\s*-\s*Volume\s+(\d+)\s*$")


def book_volume(cid, book_id):
    """책 한 권의 서지 정보(원래 권명·URL·저작권)를 돌려준다."""
    if cid == "calvin":
        vols = CAL_BOOK_VOLS.get(book_id) or []
        metas = [CALVIN_VOL_META[v] for v in vols if v in CALVIN_VOL_META]
        if not metas:
            return None
        if len(metas) == 1:
            title = metas[0]["title"]
        else:
            bases = set(VOL_SUFFIX_RE.sub("", m["title"]) for m in metas)
            numbers = [VOL_SUFFIX_RE.search(m["title"]) for m in metas]
            if len(bases) == 1 and all(numbers):
                nums = sorted(int(n.group(1)) for n in numbers)
                title = next(iter(bases)) + " — Vol. %d" % nums[0]
                title += ("–%d" % nums[-1]) if nums[-1] != nums[0] else ""
            else:
                title = " / ".join(m["title"] for m in metas)
        out = {
            "codes": ["calcom%02d" % v for v in vols],
            "title": title,
            "url": metas[0].get("url", ""),
            "rights": metas[0].get("rights", ""),
        }
        if len(metas) > 1:
            out["volumeTitles"] = [m["title"] for m in metas]
        for k_src, k_dst in (("firstPublished", "firstPublished"),
                             ("publicationHistory", "publicationHistory"),
                             ("printBasis", "printBasis")):
            if metas[0].get(k_src):
                out[k_dst] = metas[0][k_src]
        return out
    cover = COMP_COVER[cid]
    return {"codes": [], "title": cover["title"], "url": cover.get("url", ""),
            "rights": cover["rights"]}


def build_manifest():
    out = {
        "version": 1,
        "bible": {b[0]: {"name": b[1], "nameEn": b[2], "abbr": b[3], "chapters": b[4],
                         "testament": b[5]} for b in BIBLE},
        "order": [b[0] for b in BIBLE],
        "commentaries": [],
    }
    for cid in ("calvin", "kd", "mh"):
        d = os.path.join(DATA, cid)
        if not os.path.isdir(d):
            continue
        meta = dict(COMMENTARY_META[cid])
        meta["cover"] = dict(COMP_COVER[cid])
        books = []
        for fn in sorted(os.listdir(d)):
            if not fn.endswith(".json"):
                continue
            obj = json.load(open(os.path.join(d, fn), encoding="utf-8"))
            book_id = obj["book"]
            srcs = {c.get("source", "") for c in obj["chapters"]} - {""}
            books.append({
                "id": book_id,
                "nums": [c["n"] for c in obj["chapters"]],
                "chars": sum(len(c["text"]) for c in obj["chapters"]),
                "source": sorted(srcs)[0] if srcs else None,
                "file": f"data/{cid}/{book_id}.json",
                "volume": book_volume(cid, book_id),
            })
        books.sort(key=lambda b: ORDER[b["id"]])
        meta["id"] = cid
        meta["books"] = books
        meta["totalChars"] = sum(b["chars"] for b in books)
        out["commentaries"].append(meta)
    write_json(os.path.join(DATA, "manifest.json"), out, indent=1)
    print("manifest.json books:", {c["id"]: len(c["books"]) for c in out["commentaries"]})


if __name__ == "__main__":
    main()

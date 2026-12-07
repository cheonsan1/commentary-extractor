#!/usr/bin/env python3
"""Illustrated manual PDFs (KO / EN) for the commentary-extractor app."""
import os, re, sys
import pymupdf

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"
FONT_KO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts", "Noto-ko.otf")
FONT_EN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts", "Noto-en.otf")
W, H = 595.28, 841.89
M = 46.0
CW = W - 2 * M

INK   = (0.09, 0.15, 0.19)
GRAY  = (0.36, 0.40, 0.43)
GREEN = (0.11, 0.31, 0.24)
GREEN2= (0.20, 0.47, 0.35)
PALE  = (0.84, 0.90, 0.85)
MINT  = (0.925, 0.955, 0.925)
CREAM = (0.972, 0.962, 0.932)
LINE  = (0.80, 0.83, 0.79)
WHITE = (1, 1, 1)


class Manual:
    def __init__(self, lang):
        self.lang = lang
        self.doc = pymupdf.open()
        self.fontfile = FONT_KO if lang == "ko" else FONT_EN
        self.font = pymupdf.Font(fontfile=self.fontfile)
        self.page = None
        self.y = 0
        self.idx = 0
        self.ends = []

    # ---------- basics ----------
    def tw(self, s, size):
        return self.font.text_length(s, size)

    def text(self, x, y, s, size, color=INK, bold=False, white_stroke=False):
        if not s:
            return
        if bold:
            self.page.insert_text((x, y), s, fontname="noto", fontsize=size, color=color,
                                  render_mode=2, border_width=min(0.11, 0.05 + size * 0.003))
        else:
            self.page.insert_text((x, y), s, fontname="noto", fontsize=size, color=color)

    def new_page(self, cream=False, footer=True):
        self.page = self.doc.new_page(width=W, height=H)
        self.page.insert_font(fontname="noto", fontfile=self.fontfile)
        if cream:
            self.page.draw_rect(pymupdf.Rect(0, 0, W, H), color=None, fill=CREAM)
        self.y = M + 6
        if footer:
            self.idx += 1
        return self.page

    def footer(self, label):
        self.ends.append((self.idx, round(self.y, 1)))
        p = self.page
        p.draw_line((M, H - 46), (W - M, H - 46), color=LINE, width=0.7)
        self.text(M, H - 32, label, 8, GRAY)
        num = f"{self.idx} / 7"
        self.text(W - M - self.tw(num, 8), H - 32, num, 8, GRAY)

    # ---------- rich text ----------
    def tokens(self, rich):
        out = []
        for i, seg in enumerate(rich.split("**")):
            bold = (i % 2 == 1)
            for w in re.split(r"(\s+)", seg):
                if w:
                    out.append((w, bold))
        return out

    def wrap(self, rich, size, width):
        lines, cur, curw = [], [], 0.0
        for word, bold in self.tokens(rich):
            w = self.tw(word, size)
            if cur and curw + w > width:
                while cur and cur[-1][0].isspace():
                    cur.pop()
                lines.append(cur)
                cur, curw = [], 0.0
                if word.isspace():
                    continue
            if w > width and not word.isspace():
                for ch in word:
                    cw = self.tw(ch, size)
                    if cur and curw + cw > width:
                        lines.append(cur)
                        cur, curw = [], 0.0
                    cur.append((ch, bold))
                    curw += cw
            else:
                cur.append((word, bold))
                curw += w
        if cur:
            while cur and cur[-1][0].isspace():
                cur.pop()
            lines.append(cur)
        return lines

    def para(self, rich, size=10.2, x=M, w=CW, color=INK, lh=1.58, gap=0, bold=False):
        lines = self.wrap(rich, size, w)
        y = self.y
        for line in lines:
            baseline = y + size * 0.92
            cx = x
            for word, b in line:
                if word.strip():
                    self.text(cx, baseline, word, size, color, b or bold)
                cx += self.tw(word, size)
            y += size * lh
        self.y = y + gap
        return y

    def h2(self, text):
        self.y += 4
        self.text(M, self.y + 20, text, 21.5, GREEN, bold=True)
        self.y += 33
        self.page.draw_line((M, self.y), (M + 42, self.y), color=GREEN2, width=2.4)
        self.y += 12

    def h3(self, text, gap_top=13):
        self.y += gap_top
        self.text(M, self.y + 11, text, 12.3, GREEN, bold=True)
        self.y += 21

    def step(self, n, title, body):
        x0 = M
        cy = self.y + 11
        self.page.draw_circle((x0 + 11, cy), 11, color=None, fill=GREEN)
        num = str(n)
        self.text(x0 + 11 - self.tw(num, 10.5) / 2, cy + 3.8, num, 10.5, WHITE, bold=True)
        self.text(x0 + 31, cy + 4.4, title, 11.8, INK, bold=True)
        self.y = cy + 13
        self.para(body, size=9.6, x=x0 + 31, w=CW - 31, color=GRAY, lh=1.5, gap=6)

    def figure(self, img, width, caption=None, gap=12):
        path = os.path.join(HERE, "img", img)
        pix = pymupdf.Pixmap(path)
        iw, ih = pix.width, pix.height
        h = width * ih / iw
        x = M + (CW - width) / 2
        rect = pymupdf.Rect(x, self.y, x + width, self.y + h)
        self.page.insert_image(rect, filename=path)
        self.page.draw_rect(rect, color=LINE, width=0.6)
        self.y += h + 6
        if caption:
            self.para(caption, size=8.0, color=GRAY, lh=1.4)
        self.y += gap

    def note(self, rich, size=9.2, gap_top=6):
        self.y += gap_top
        lines = self.wrap(rich, size, CW - 26)
        h = len(lines) * size * 1.55 + 14
        self.page.draw_rect(pymupdf.Rect(M, self.y, M + CW, self.y + h), color=None, fill=MINT)
        self.page.draw_rect(pymupdf.Rect(M, self.y, M + 3, self.y + h), color=None, fill=GREEN2)
        y = self.y + 7
        for line in lines:
            baseline = y + size * 0.92
            cx = M + 14
            for word, b in line:
                if word.strip():
                    self.text(cx, baseline, word, size, INK if b else (0.25, 0.33, 0.29), b)
                cx += self.tw(word, size)
            y += size * 1.55
        self.y += h + 6

    def chip(self, s, size=9.2, color=GREEN):
        w = self.tw(s, size) + 16
        h = size + 10
        self.page.draw_rect(pymupdf.Rect(M, self.y, M + w, self.y + h), color=LINE,
                            fill=WHITE, width=0.7, radius=0.45)
        self.text(M + 8, self.y + h - 6.2, s, size, color)
        self.y += h

    def bullets(self, items, size=9.9):
        for it in items:
            self.page.draw_circle((M + 3.5, self.y + size * 0.62), 2.1, color=None, fill=GREEN2)
            self.para(it, size=size, x=M + 15, w=CW - 15, color=GRAY, lh=1.55, gap=4)
        self.y += 2

    def table(self, rows, widths, size=8.9, header=True):
        pad = 6
        x = M
        data = []
        for ri, row in enumerate(rows):
            cells, maxh = [], 0
            for ci, cell in enumerate(row):
                lines = self.wrap(cell, size, widths[ci] - 2 * pad)
                h = len(lines) * size * 1.42 + 2 * pad
                cells.append((lines, h))
                maxh = max(maxh, h)
            data.append((cells, maxh))
        top = self.y
        for ri, (cells, rh) in enumerate(data):
            if header and ri == 0:
                fill, tcol, tb = GREEN, WHITE, True
            else:
                fill = MINT if ri % 2 == 0 else WHITE
                tcol, tb = INK, False
            self.page.draw_rect(pymupdf.Rect(x, self.y, x + sum(widths), self.y + rh), color=None, fill=fill)
            cx = x
            for ci, (lines, _) in enumerate(cells):
                ty = self.y + pad + size * 0.92
                for line in lines:
                    lx = cx + pad
                    for word, b in line:
                        if word.strip():
                            self.text(lx, ty, word, size, tcol, b or tb)
                        lx += self.tw(word, size)
                    ty += size * 1.42
                cx += widths[ci]
            self.y += rh
            if ri < len(data) - 1:
                self.page.draw_line((x, self.y), (x + sum(widths), self.y), color=LINE, width=0.5)
        # verticals + border
        cx = x
        for w in widths[:-1]:
            cx += w
            self.page.draw_line((cx, top), (cx, self.y), color=LINE, width=0.5)
        self.page.draw_rect(pymupdf.Rect(x, top, x + sum(widths), self.y), color=LINE, width=0.6)
        self.y += 10


# ------------------------------------------------------------------ content
def build(lang):
    m = Manual(lang)
    ko = lang == "ko"

    # ---------------- page 1: cover
    p = m.new_page(cream=True)
    p.draw_rect(pymupdf.Rect(0, 0, W, 330), color=None, fill=GREEN)
    m.idx = 1
    m.text(M, 66, "CHEONSAN CENTRAL CHURCH · " + ("사용 안내" if ko else "USER GUIDE"), 7.8, PALE)
    if ko:
        m.text(M, 132, "성경 주석과 성경 본문,", 30, CREAM)
        m.text(M, 172, "한 곳에서", 30, CREAM)
        m.y = 212
        m.para("주석 3종과 성경 5역본에서 원하는 부분만 골라 Word · Markdown 파일로 저장하는 무료 웹앱입니다.",
               size=10.4, w=470, color=PALE, lh=1.6)
    else:
        m.text(M, 118, "Commentary and", 30, CREAM)
        m.text(M, 156, "Bible text,", 30, CREAM)
        m.text(M, 194, "in one place", 30, CREAM)
        m.y = 228
        m.para("A free web app that extracts the chapters you need from three commentaries and five Bible versions — saved as Word or Markdown files.",
               size=10.0, w=470, color=PALE, lh=1.55)

    m.y = 364
    url = "cheonsan1.github.io/commentary-extractor/" + ("" if ko else "?lang=en")
    m.chip(url, size=9.6)

    m.y = 408
    x = M
    pills = ["무료", "설치 없음", "로그인 없음", "휴대폰 · 태블릿 · 컴퓨터"] if ko else \
            ["Free", "Nothing to install", "No sign-in", "Phone · tablet · computer"]
    for s in pills:
        w = m.tw(s, 8.8) + 16
        p.draw_rect(pymupdf.Rect(x, m.y, x + w, m.y + 22), color=LINE, fill=CREAM, width=0.7, radius=0.5)
        m.text(x + 8, m.y + 15.4, s, 8.8, GREEN)
        x += w + 6

    # QR card
    qr = os.path.join(HERE, "img", "qr-ko.png" if ko else "qr-en.png")
    qs = 118
    qx, qy = W - M - qs, 350
    p.draw_rect(pymupdf.Rect(qx - 8, qy - 8, qx + qs + 8, qy + qs + 8), color=LINE, fill=WHITE, width=0.7, radius=0.06)
    p.insert_image(pymupdf.Rect(qx, qy, qx + qs, qy + qs), filename=qr)
    cap = "카메라로 스캔" if ko else "Scan with your camera"
    m.text(qx + qs / 2 - m.tw(cap, 8) / 2, qy + qs + 20, cap, 8, GRAY)

    # two tool boxes
    bw = (CW - 12) / 2
    b1 = ("① " + ("주석 내려받기" if ko else "Commentaries"),
          "칼빈 · 카일·델리치 · 매튜 헨리에서 책과 장을 골라 저장" if ko else "Calvin, Keil & Delitzsch, Matthew Henry")
    b2 = ("② " + ("성경 본문 만들기" if ko else "Bible text"),
          "BHS · ESV · 개역개정 · NA28 · 새번역을 Word와 비교표로" if ko else "BHS · ESV · NKRV · NA28 · RNKSV as Word files")
    for i, (t, s) in enumerate((b1, b2)):
        bx = M + i * (bw + 12)
        by = 545
        p.draw_rect(pymupdf.Rect(bx, by, bx + bw, by + 74), color=LINE, fill=WHITE, width=0.7, radius=0.05)
        m.text(bx + 12, by + 26, t, 10.6, INK, bold=True)
        m.y = by + 38
        m.para(s, size=8.6, x=bx + 12, w=bw - 24, color=GRAY, lh=1.45)

    m.y = 700
    m.footer("2026년 12월 · 한국어판" if ko else "December 2026 · English edition")

    # ---------------- page 2: at a glance
    m.new_page()
    if ko:
        m.h2("한눈에 보기")
        m.para("앱을 열면 맨 위에 **성경 본문**, 그 아래에 **주석 3종**, 맨 아래에 **PDF 올리기**가 있습니다.")
        m.figure("home-ko.png", 380, "첫 화면 — 성경 본문 · 칼빈 · 카일·델리치 · 매튜 헨리 · PDF 올리기", gap=10)
        rows = [["메뉴", "무엇을 하나요"],
                ["성경 본문", "본문을 입력해 5개 역본의 Word 파일과 절별 비교표를 만듭니다."],
                ["칼빈 주석", "칼빈의 주석 48권(율법·복음서 조화주석 포함)에서 책·장을 골라 저장합니다."],
                ["카일·델리치", "구약 39권 전체를 다룬 주석에서 골라 저장합니다."],
                ["매튜 헨리", "성경 66권 전체를 다룬 주석에서 골라 저장합니다."],
                ["PDF 올리기", "내가 가진 PDF 주석을 올려 책·장을 인덱싱하고 필요한 장만 뽑습니다."]]
        m.table(rows, [88, CW - 88])
        m.note("**모두 브라우저 안에서 만들어집니다.** 올린 PDF는 서버로 전송되지 않고, 내려받은 파일은 이 기기의 ‘다운로드’ 폴더에 저장됩니다.")
        m.footer("한눈에 보기")
    else:
        m.h2("At a glance")
        m.para("When the app opens, **Bible text** is at the top, the **three commentaries** below it, and **Upload a commentary PDF** at the bottom.")
        m.figure("home-en.png", 380, "Home — Bible text · Calvin · Keil & Delitzsch · Matthew Henry · Upload a PDF", gap=10)
        rows = [["Menu", "What it does"],
                ["Bible text", "Type a passage and get Word files for five versions plus a verse-by-verse comparison."],
                ["Calvin", "Extract books and chapters from Calvin’s 48-volume set (including the Harmony of the Law and Gospels)."],
                ["Keil & Delitzsch", "Extract from the commentary covering all 39 Old Testament books."],
                ["Matthew Henry", "Extract from the commentary covering all 66 books of the Bible."],
                ["Upload a PDF", "Upload your own commentary PDF, index it, and extract only what you need."]]
        m.table(rows, [94, CW - 94])
        m.note("**Everything is created in your browser.** Uploaded PDFs are never sent to a server, and downloads are saved to your device’s Downloads folder.")
        m.footer("At a glance")

    # ---------------- page 3: commentaries
    m.new_page()
    if ko:
        m.h2("주석 내려받기 — 세 단계")
        m.step(1, "주석을 고릅니다", "첫 화면에서 칼빈 · 카일·델리치 · 매튜 헨리 중 하나를 누릅니다.")
        m.step(2, "책을 고릅니다", "**회색 책**은 그 주석에 없는 책입니다. **‘조화’ 표시**는 칼빈의 율법 조화주석(출애굽기~신명기)과 복음서 조화주석(마태~누가)에서 가져온 책입니다.")
        m.figure("books-ko-crop.png", 330, "파란 테두리 = 선택 가능 · 회색 = 수록 없음 · ‘조화’ = 칼빈의 조화주석", gap=8)
        m.step(3, "장 범위와 형식을 고르고 내려받습니다", "시작 장·끝 장을 고르거나 **전체 · 처음 1장 · 첫 5장**을 누릅니다. 형식은 **Markdown · Word .docx · Word .doc**, 묶음은 **합본 1개** 또는 **장별 ZIP** 중에서 고릅니다. **표지 포함**을 켜 두면 책의 표지·저작권 정보가 맨 앞장에 들어갑니다.")
        m.figure("chapter-ko-crop.png", 330, "장 범위 → 빠른 선택 → 형식 → 묶음 → 표지 → 내려받기", gap=6)
        m.note("**미리보기 · 복사** 버튼으로 저장 전에 내용을 확인할 수 있습니다. iPhone·iPad에서는 **파일 앱 → 다운로드** 폴더에서 파일을 엽니다.")
        m.footer("주석 내려받기")
    else:
        m.h2("Commentaries — three steps")
        m.step(1, "Choose a commentary", "On the home screen, tap Calvin, Keil & Delitzsch, or Matthew Henry.")
        m.step(2, "Choose a book", "**Greyed-out books** are not covered by that commentary. A **‘Harmony’** badge means the text comes from Calvin’s Harmony of the Law (Exodus–Deuteronomy) or Harmony of the Gospels (Matthew–Luke).")
        m.figure("books-en-crop.png", 330, "Blue outline = available · grey = not included · ‘Harmony’ = Calvin’s harmony volumes", gap=8)
        m.step(3, "Pick chapters and format, then download", "Set **From chapter** and **To chapter**, or use **All · First chapter · First 5**. Choose **Markdown · Word .docx · Word .doc**, and **Combined single file** or **Per-chapter ZIP**. With **Include cover & copyright** on, the book’s cover and copyright page are placed first.")
        m.figure("chapter-en-crop.png", 330, "Chapter range → quick picks → format → files → cover → download", gap=6)
        m.note("**Preview** and **Copy** let you check the text before saving. On iPhone or iPad, open the file from **Files → Downloads**.")
        m.footer("Commentaries")

    # ---------------- page 4: Bible text
    m.new_page()
    if ko:
        m.h2("성경 본문 만들기 — 네 단계")
        m.step(1, "본문을 입력합니다", "**창세기 12** · **창 12:1-9** · **창 12-13** · **마 1** · **Gen 12** · **1 Sam 3:1-10**처럼 입력합니다. 입력하는 동안 책과 장, 구약/신약이 자동으로 표시됩니다.")
        m.figure("bible-passage-ko.png", 300, "‘✓ 창세기 12 (구약)’처럼 인식 결과가 바로 나옵니다.", gap=4)
        m.step(2, "역본을 고릅니다", "**BHS**(히브리어·구약) · **ESV**(영어) · **개역개정** · **NA28**(헬라어·신약) · **새번역**. 구약 본문이면 NA28이, 신약 본문이면 BHS가 자동으로 꺼집니다.")
        m.step(3, "비교표를 고릅니다 (선택)", "**비교표 파일도 만들기**를 켜고 2~5개 역본을 고르면, 절마다 나란히 놓인 비교 문서를 만듭니다. 3개까지는 세로, 4개부터는 가로 A4로 나옵니다.")
        m.figure("bible-compare-ko.png", 290, "비교표는 2~5개 역본까지. 4개(원어·한국어·영어)가 가장 읽기 좋습니다.", gap=4)
        m.step(4, "만들고 내려받습니다", "**역본 파일 만들기**를 누르면 역본별 Word 파일과 비교표가 만들어집니다. 파일별로 **내려받기** 하거나 **ZIP으로 모두 받기**를 누릅니다.")
        m.figure("bible-results-ko-crop.png", 250, "파일 이름 예: 03_개역개정_창세기_12.docx · 00_비교_창세기_12.docx", gap=4)
        m.note("**인터넷이 필요합니다.** 본문은 각 출판사의 사이트에서 실시간으로 가져옵니다. 같은 와이파이에서 여러 명이 동시에 만들면 잠시 제한될 수 있으니, 성공한 역본은 그대로 두고 잠시 뒤 다시 눌러 주세요.")
        m.footer("성경 본문 만들기")
    else:
        m.h2("Bible text — four steps")
        m.step(1, "Type a passage", "For example **Genesis 12** · **Gen 12:1-9** · **Gen 12-13** · **Matt 1** · **1 Sam 3:1-10**. The book, chapter and testament are recognised as you type.")
        m.figure("bible-passage-en.png", 300, "“✓ Genesis 12 (Old Testament)” confirms what the app understood.", gap=4)
        m.step(2, "Choose versions", "**BHS** (Hebrew, Old Testament) · **ESV** (English) · **NKRV** (Korean) · **NA28** (Greek, New Testament) · **RNKSV** (Korean). For an Old Testament passage NA28 is switched off; for a New Testament passage BHS is.")
        m.step(3, "Add a comparison table (optional)", "Turn on **Also create a comparison file** and choose 2–5 versions to get a document with the versions side by side, verse by verse. Up to 3 versions print in portrait; 4 or more in landscape A4.")
        m.figure("bible-compare-en.png", 290, "2–5 versions. Four (original, Korean, English) reads best.", gap=4)
        m.step(4, "Create and download", "Press **Create version files**. Word files for each version and the comparison are created. Download them one by one, or press **Download all as ZIP**.")
        m.figure("bible-results-en.png", 250, "File names, e.g. 03_NKRV_Genesis_12.docx · 00_Comparison_Genesis_12.docx", gap=4)
        m.note("**An internet connection is needed.** Text is fetched live from each publisher’s website. If many people on the same Wi-Fi create files at once, the service may pause briefly — successful versions stay cached, so just press again a little later.")
        m.footer("Bible text")

    # ---------------- page 5: offline
    m.new_page()
    if ko:
        m.h2("오프라인으로 쓰기")
        m.para("인터넷이 없는 선교지·출장·비행기에서도 주석을 펼칠 수 있습니다. 두 가지 방법이 있습니다.")
        m.step(1, "앱에 저장하기 (PWA)", "첫 화면 아래 **오프라인 저장** 옆의 **앱으로 설치**를 누릅니다. iPhone·iPad는 사파리 **공유 → 홈 화면에 추가**를 사용합니다.")
        m.step(2, "주석을 저장합니다", "**오프라인 저장**에서 필요한 주석을 누르거나 **전체 저장 (약 120MB)**을 누릅니다. 저장이 끝나면 비행기 모드에서도 열립니다. 저장한 데이터는 그 브라우저에만 남고, 브라우저 저장 공간을 비우면 함께 지워집니다.")
        m.figure("offline-ko.png", 360, "오프라인 저장 — 필요한 주석만 또는 전체 저장", gap=8)
        m.h3("또는 오프라인 HTML 파일로")
        m.para("**cheonsan1.github.io/commentary-offline/** 에서 **오프라인판 내려받기**(ZIP 약 42MB)를 받아 압축을 풉니다. 칼빈(59MB)·카일·델리치(26MB)·매튜 헨리(39MB) 중 필요한 것만 따로 받을 수도 있습니다. HTML 파일을 더블클릭하면 윈도우·맥 어디서나 인터넷 없이 열립니다. 설치가 필요 없습니다.")
        rows = [["", "앱에 저장 (PWA)", "오프라인 HTML"],
                ["쓰는 곳", "휴대폰 · 태블릿 · 컴퓨터", "컴퓨터 (윈도우 · 맥)"],
                ["준비", "홈 화면에 추가 → 오프라인 저장", "ZIP을 받아 압축 풀기"],
                ["용량", "주석별 25~57MB · 전체 약 120MB", "ZIP 42MB (칼빈 59 · KD 26 · MH 39)"],
                ["업데이트", "앱을 열면 자동", "새 파일을 다시 받기"]]
        m.table(rows, [58, (CW - 58) / 2, (CW - 58) / 2])
        m.note("**성경 본문(역본)은 인터넷이 필요합니다.** 출판사 사이트에서 실시간으로 가져오기 때문입니다. PDF 주석 올리기도 온라인 앱에서만 됩니다. 오프라인에는 주석 3종이 들어 있습니다.")
        m.footer("오프라인으로 쓰기")
    else:
        m.h2("Using it offline")
        m.para("In a mission field, on a flight, or anywhere without internet, you can still open the commentaries — two ways.")
        m.step(1, "Save in the app (PWA)", "Tap **Install app** next to **Offline** at the bottom of the home screen. On iPhone or iPad, use Safari **Share → Add to Home Screen**.")
        m.step(2, "Save the commentaries", "Under **Offline**, tap a commentary or **Save all (about 120 MB)**. When it finishes, the app opens in airplane mode. Saved data stays in that browser; clearing the browser’s site data removes it.")
        m.figure("offline-en.png", 360, "Offline save — choose a commentary, or save all", gap=8)
        m.h3("Or download the offline HTML files")
        m.para("Go to **cheonsan1.github.io/commentary-offline/** and download the offline edition (ZIP, about 42 MB), then unzip it. You can also download only what you need: Calvin (59 MB), Keil & Delitzsch (26 MB), or Matthew Henry (39 MB). Double-click the HTML file — no install, and it works on Windows and macOS without internet.")
        rows = [["", "Save in the app (PWA)", "Offline HTML"],
                ["Where", "Phone · tablet · computer", "Computer (Windows · macOS)"],
                ["Prepare", "Add to Home Screen → Offline save", "Download the ZIP and unzip"],
                ["Size", "25–57 MB per commentary · about 120 MB for all", "ZIP 42 MB (Calvin 59 · KD 26 · MH 39)"],
                ["Updates", "Automatic when you open the app", "Download the new files"]]
        m.table(rows, [62, (CW - 62) / 2, (CW - 62) / 2])
        m.note("**Bible text still needs internet.** The versions are fetched live from the publishers’ websites. Uploading your own PDF is available in the online app only. The offline editions contain the three commentaries.")
        m.footer("Using it offline")

    # ---------------- page 6: PDF + FAQ
    m.new_page()
    if ko:
        m.h2("내 PDF 올리기 · 자주 묻는 질문")
        m.h3("내 PDF 주석 올리기", gap_top=2)
        m.para("첫 화면 맨 아래 **PDF 주석 올리기**를 누르고 PDF를 고르면, 내장 목차를 읽어 책·장을 1초 만에 인덱싱합니다. 이후에는 내장 주석과 똑같이 책 → 장을 골라 저장하면 됩니다. 목록은 이 브라우저에 남아 다음에 다시 열 수 있습니다.")
        m.h3("자주 묻는 질문")
        rows = [["상황", "이렇게 하세요"],
                ["책이 회색이에요", "그 주석에는 그 책이 없습니다. 다른 주석을 고르거나 PDF로 올려 주세요."],
                ["내려받기가 안 돼요", "브라우저의 다운로드를 허용하고, iPhone·iPad는 **파일 앱 → 다운로드**를 확인하세요."],
                ["역본 하나가 실패해요", "출판사 사이트가 잠시 응답하지 않은 것입니다. 잠시 뒤 다시 누르면 성공한 역본은 건너뛰고 실패한 것만 다시 가져옵니다."],
                ["장이 많아 느려요", "역본 × 장마다 가져오기 때문에 시간이 걸립니다. 필요한 장만 골라 만드는 편이 빠릅니다."],
                ["영어로 쓰고 싶어요", "오른쪽 위 **English**를 누르면 화면·파일 이름·문서 제목까지 영어로 바뀝니다. 성경 본문 자체는 그대로입니다."],
                ["Word에서 열리지 않아요", ".docx는 Word·한글·구글 문서에서 열립니다. 휴대폰에서는 파일 앱에서 ‘Word’로 열기를 선택하세요."],
                ["인터넷이 없어요", "앱의 **오프라인 저장**으로 필요한 주석을 미리 받아 두거나, **오프라인 HTML**(cheonsan1.github.io/commentary-offline)을 내려받아 더블클릭으로 여세요."]]
        m.table(rows, [96, CW - 96])
        m.h3("이렇게 쓰면 좋습니다")
        m.bullets(["**설교 준비** — 원어(BHS·NA28)와 한국어·영어를 비교표로 한눈에 놓고 읽습니다.",
                   "**주해 노트** — 주석 장을 Markdown으로 받아 메모 앱·노션에 붙입니다.",
                   "**나눔·교육** — 필요한 장만 Word로 저장해 인쇄하거나 단톡방에 공유합니다."])
        m.note("**브라우저 저장 공간**을 비우면 ‘올린 PDF 목록’도 사라집니다. 파일 자체는 사라지지 않으니 같은 PDF를 다시 올리면 됩니다.")
        m.footer("PDF 올리기 · FAQ")
    else:
        m.h2("Your own PDF · FAQ")
        m.h3("Upload your own commentary", gap_top=2)
        m.para("Tap **Upload a commentary PDF** at the bottom of the home screen and choose a PDF. The app reads its built-in outline and indexes books and chapters in a second. After that, use it just like a built-in commentary — book → chapters → download. The list stays in this browser for next time.")
        m.h3("Frequently asked questions")
        rows = [["Situation", "What to do"],
                ["A book is grey", "That commentary does not cover it. Choose another commentary, or upload it as a PDF."],
                ["Download does not start", "Allow downloads in your browser. On iPhone/iPad, check **Files → Downloads**."],
                ["One version fails", "The publisher’s site did not respond for a moment. Press again shortly; versions that already succeeded are skipped."],
                ["Many chapters are slow", "The app fetches each version × chapter separately. Making only the chapters you need is faster."],
                ["I want English output", "Tap **English** at the top right. The screen, file names and document titles become English; the Bible text itself stays as it is."],
                ["Word will not open it", ".docx opens in Word, Hangul, or Google Docs. On a phone, choose “Open in Word” from the Files app."],
                ["No internet", "Save the commentaries you need with **Offline save**, or download the **offline HTML** (cheonsan1.github.io/commentary-offline) and double-click it."]]
        m.table(rows, [104, CW - 104])
        m.h3("Good ways to use it")
        m.bullets(["**Sermon preparation** — read the original languages (BHS · NA28) beside Korean and English in one comparison table.",
                   "**Study notes** — download commentary chapters as Markdown and paste them into your notes app or Notion.",
                   "**Teaching and sharing** — save the chapters you need as Word files to print or share."])
        m.note("**Browser storage:** clearing your browser’s site data also clears the list of uploaded PDFs. Your files are not deleted — just upload the same PDF again.")
        m.footer("Your own PDF · FAQ")

    # ---------------- page 7: copyright
    m.new_page()
    if ko:
        m.h2("저작권과 나눔")
        m.h3("주석", gap_top=2)
        m.para("칼빈 · 카일·델리치 · 매튜 헨리의 주석 원문은 퍼블릭 도메인이며, 전자본은 각 출처(Christian Classics Ethereal Library 등)의 이용 조건을 따릅니다. 앱의 표지·저작권 안내에 출처가 함께 들어갑니다.")
        m.h3("성경 본문")
        m.para("BHS · ESV · 개역개정 · NA28 · 새번역의 본문은 각 출판사의 저작권입니다. 이 앱은 본문을 저장하지 않고 그때그때 출판사 사이트에서 가져오며, **개인 설교 준비와 주해용**으로 쓰도록 만들어졌습니다. 내려받은 본문을 출판·재배포하지 마세요.")
        m.h3("나눔")
        m.para("이 앱은 링크만 있으면 누구나 무료로 쓸 수 있습니다. 교회·선교지·스터디 모임에 **주소와 QR 코드**를 그대로 나눠 주세요.")
        m.y += 8
        m.chip("cheonsan1.github.io/commentary-extractor/", size=9.6)
        m.h3("문의 · 수정")
        m.para("사용 중 막히는 부분이나 필요한 기능이 있으면 박재덕 목사님께 알려 주세요. 화면과 안내서는 계속 다듬어 갑니다.")
        m.note("**안내서 버전** 2026년 12월 · 한국어판. 영어판 안내서는 같은 주소의 **manual/en.html**에서 볼 수 있습니다.")
        m.footer("저작권과 나눔")
    else:
        m.h2("Copyright and sharing")
        m.h3("Commentaries", gap_top=2)
        m.para("The original texts of Calvin, Keil & Delitzsch and Matthew Henry are in the public domain; electronic editions follow the terms of their sources (such as the Christian Classics Ethereal Library). The app includes the source and copyright notice on each cover page.")
        m.h3("Bible text")
        m.para("BHS, ESV, NKRV, NA28 and RNKSV are copyrighted by their publishers. This app does not store the text — it fetches it live from the publishers’ websites and is intended for **personal sermon preparation and study**. Please do not republish or redistribute downloaded text.")
        m.h3("Sharing")
        m.para("Anyone can use this app for free with just the link. Share the address and QR code with your church, mission field, or study group.")
        m.y += 8
        m.chip("cheonsan1.github.io/commentary-extractor/?lang=en", size=9.6)
        m.h3("Questions · changes")
        m.para("If something is unclear or you need a feature, please let Pastor Park Jae-deok know. The app and this guide keep improving.")
        m.note("**Guide version** December 2026 · English edition. The Korean guide is at **manual/ko.html** on the same site.")
        m.footer("Copyright and sharing")

    out = os.path.join(HERE, "manual-ko.pdf" if ko else "manual-en.pdf")
    m.doc.set_metadata({"title": "성경 주석 · 본문 추출 사용 안내" if ko else "Commentary & Bible Text User Guide",
                        "author": "천산중앙교회 · 박재덕" if ko else "Cheonsan Central Church",
                        "subject": "commentary-extractor manual",
                        "creator": "Pickle"})
    pass
    m.doc.save(out, garbage=4, deflate=True)
    print(out, "pages:", m.doc.page_count, "ends:", m.ends)
    m.doc.close()


if __name__ == "__main__":
    build("ko")
    build("en")

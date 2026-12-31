# 성경 주석 범위 추출 (Commentary Extractor)

천산중앙교회 박재덕 목사님을 위한 웹앱. 주석에서 **책 → 장(범위)** 을 고르면
**Markdown(.md)** 과 **Word(.docx / .doc)** 로 내려받는 정적 웹앱입니다.

- 기존 앱(`commentary-extract-cheonsan.vercel.app`)에서 빠져 있던
  **칼빈의 율법 조화주석(출애굽기·레위기·민수기·신명기)** 과
  **복음서 조화주석(마태·마가·누가복음)** 을 정식 책으로 넣었습니다.
- 내장 주석 3종: 칼빈(48권) · 카일·델리치 구약(39권) · 매튜 헨리(66권).
- 「직접 파일 올리기 (PDF · EPUB)」: PDF와 EPUB을 모두 이 브라우저 안에서만 처리합니다
  (올린 파일은 서버로 전송하지 않습니다).
  - **PDF**: 내장 목차(outline) → 없으면 본문 전체에서 확장된 장 표제(`제1장`·`1장`·`제 1 부`·
    `Chapter 1`·`Part 2`·`I.`·`서론`·`프롤로그`·`부록` 등) 탐지 → 둘 다 없으면
    **페이지 범위 직접 입력(`1-20, 21-40`) / N쪽 단위 분할** 화면으로 막힘 없이 이어집니다.
    텍스트가 거의 없는 스캔(이미지) PDF는 자동 감지해 **OCR(한국어·English)** 을
    버튼으로 실행한 페이지 범위만 읽습니다(tesseract.js는 버튼을 누를 때만 CDN에서 내려받음).
    내려받을 때 **선택한 장의 페이지만** 읽습니다(16,000쪽 PDF도 가능).
  - **EPUB**: 로컬 `vendor/jszip.min.js`로 압축을 풀고 `container.xml → content.opf`에서
    제목·저자·출판사·저작권·spine을 읽습니다. 목차는 `toc.ncx`(navMap)와
    EPUB3 `nav.xhtml`(`epub:type="toc"`)을 모두 지원하고, 없으면 spine 순서대로
    `<title>`/`<h1>`/`<h2>`로 장을 만듭니다. DRM(`META-INF/encryption.xml`의 AES 등)은
    친절한 안내로 멈추고, 글꼴 난독화만 있으면 본문을 그대로 읽습니다.
    장별 체크·전체 선택·범위 선택 후 `.md` / `.docx` / `.doc` / 합본 / 장별 ZIP /
    클립보드 복사·미리보기를 기존 `CE` 내보내기 함수로 만듭니다.
    HTML→텍스트는 `<p>`, `<h1>~<h4>`(`###`), `<blockquote>`(`> `), `<ul>/<ol>/<li>`(`•`/`1.`),
    `<br>`을 살리고 `<script>/<style>`와 엔티티를 정리합니다.
  - PDF 인덱싱 결과는 IndexedDB에 남겨 다음 방문 때 다시 쓸 수 있습니다(파일만 다시 연결).

## 표지·저작권(출처) 맨 앞장

장을 내려받으면 **그 책의 원래 표지·저작권 정보가 맨 앞장**에 함께 들어갑니다.
(화면의 **표지 · 출처(표지·저작권) 맨 앞장 포함** 체크박스, 기본 켜짐)

- **`.docx` / `.doc`**: 표지 페이지(권명·저자·출판·전자본·원문 주소·저작권·이용 조건·인용 범위)를
  넣고 **페이지 나누기** 후 본문 1장이 2쪽부터 시작합니다. 장별 ZIP의 각 파일에도 같은 표지가 들어갑니다.
- **`.md`**: 문서 맨 앞에 표지 블록과 구분선(`---`)을 넣고 본문이 이어집니다.
- **책별 서지**: `data/manifest.json` 의 `commentaries[].cover`(주석 공통)와
  `commentaries[].books[].volume`(책별 원래 권명·CCEL 권 코드·URL·저작권)에서 가져옵니다.
  - 칼빈: PDF 각 권의 `About this book` 페이지에서 뽑은 46권 서지 — 예) 빌립보서는
    `Commentary on Philippians, Colossians, and Thessalonians`(calcom42),
    출애굽기는 `Harmony of the Law` Vol. 1–4(calcom03–06).
  - 카일·델리치: `Commentary on the Old Testament` / C. F. Keil and Franz Delitzsch / 공유 영역.
  - 매튜 헨리: `Unabridged Matthew Henry's Commentary on the Whole Bible` /
    Matthew Henry (1662–1714) / Public Domain.
- **직접 올린 PDF**는 앞 8쪽까지 읽어 본문이 시작되기 전의 표지·서지·저작권 페이지를
  자동으로 골라(목차 페이지는 제외, 최대 4쪽) 표지에 원문 그대로 넣고,
  제목·저자·출판사·저작권 문장을 함께 추정해 보여 줍니다.

## 성경 본문(역본) — 첫 화면의 ‘성경 본문’ 카드

주석 추출과 별도로, **본문을 입력하면 역본별 Word 파일**을 만들어 줍니다.
(원본: 사용자가 보낸 `Bible_Version_Generation` 파이썬 프로그램의 핵심 5역본에 태국어 표준역(THSV11)을 더해 6역본으로 웹에 옮김)

| 번호 | 역본 | 사이트 | 범위 |
|---|---|---|---|
| 01 | BHS (히브리어) | catholiclibrary.org (BHS) → 막힌 곳은 bolls.life (WLC) | 구약 |
| 02 | ESV | biblehub.com | 전체 |
| 03 | 개역개정 NKRV | bskorea.or.kr (대한성서공회) | 전체 |
| 04 | NA28 (헬라어) | bolls.life (JSON 직접 호출) | 신약 |
| 05 | 새번역 RNKSV | bskorea.or.kr (대한성서공회) | 전체 |
| 06 | 태국어 표준역 THSV11 | bible.com / YouVersion | 전체 |

- **본문 입력**: `창세기 12` · `창 12:1-9` · `창 12-13` · `마 1` · `Gen 12` · `1 Sam 3:1-10` · `시 23` · `Song of Songs 2`.
  입력하는 동안 책·장·구약/신약을 바로 알아보고, 구약이면 NA28, 신약이면 BHS 를 선택할 수 없게 합니다.
- **파일 이름**: 한국어 `03_개역개정_창세기_12.docx` · `00_비교_창세기_12.docx`,
  영어 `03_NKRV_Genesis_12.docx` · `00_Comparison_Genesis_12.docx` (원본 `i18n.py` 규칙 그대로).
  영어 모드에서도 한국어 본문 글자는 그대로 둡니다(역본 본문은 번역하지 않음).
- **비교표**: 고른 역본 2~5개를 절 단위로 나란히(구약은 NA28, 신약은 BHS 가 꺼져 있어 한 본문에서 실제로는 최대 5개). 3개까지는 세로, 4개부터는 가로 A4,
  머리행 반복·소제목 회색 띠(병합 셀)·고정 열 너비.
- **내려받기**: 파일별 버튼 + ‘ZIP으로 모두 받기’(iPad 사파리에서도 개별 다운로드 가능).
- **문서 서식**: A4, 여백 2.2/2.0cm, 맑은 고딕 11pt·줄간격 1.3, 제목 16pt, 장 제목 13pt,
  절 번호는 파란 위첨자(한국어 역본은 굵은 파란 번호), 각주 목록 회색, 출처·원문 주소.
  히브리어는 문단 `w:bidi`·런 `w:rtl`·오른쪽 정렬·SBL Hebrew 14pt, 헬라어는 SBL Greek 12pt, 태국어는 Tahoma 12pt.

### 데이터 경로 (왜 Jina Reader 를 거치나)

정적 앱이라 출판사 사이트를 직접 `fetch` 하면 CORS 에 막힙니다. 그래서
**Jina Reader**(`https://r.jina.ai/<원본 URL>`, 헤더 `X-Return-Format: html`)를 통해
원본 HTML 을 받아 브라우저에서 파싱합니다. Jina 는 원 사이트 DOM 을 그대로 돌려주므로
파서는 원본 파이썬 프로그램과 같은 규칙(대한성서공회 `#tdBible1`, Bible Hub `div.chap`,
bible.com(YouVersion) `data-usfm`)을 씁니다. bolls.life(NA28 · WLC)는 CORS 가 열려 있어
JSON 을 Jina 없이 바로 받습니다.

- 원본 URL
  - 대한성서공회 `…/korbibReadpage.php?version=GAE|SAENEW&book=<USFM 소문자>&chap=N&sec=1` (요나서는 `jnh`)
  - Bible Hub `https://biblehub.com/esv/<book>/<chap>.htm`
  - BHS `https://catholiclibrary.org/bible/view?chunk.id=<8자리>&docId=<책>.bhs.html` (장이 하나 늘 때마다 chunk.id 가 2씩 커짐 — 책별 문서 이름과 첫 chunk.id 는 `CATHLIB` 표)
  - WLC 폴백 `https://bolls.life/get-text/WLC/<1~39>/<장>/`
  - NA28 `https://bolls.life/get-text/NA28/<40~66>/<장>/` (직접 호출)
  - THSV11 `https://www.bible.com/bible/174/<USFM>.<장>.THSV11`
- 요청 시작 간격 1.2초 이상, 동시 3개, 실패 시 4초 뒤 1회 재시도(한도 초과 429 면 12초 뒤),
  60초에 Jina 요청 16회까지만 보냄, (역본×장) 결과는 세션 캐시.
- **BHS 소스**: catholiclibrary.org 의 BHS 를 먼저 쓰고, 그 사이트에서 본문이 비거나 잘못
  나오는 곳(전도서 · 아가 · 말라기 — 어느 장을 열어도 같은 장만 돌려줌 — 과 빠져 있는 2대하 36장)은
  bolls.life 의 WLC 로 대신 받습니다. 출처 줄은 실제로 받은 쪽(catholiclibrary.org 또는 bolls.life WLC)을 적습니다.
- **BHS 장·절 번호**: 히브리어 원문의 장·절 번호를 한국어(개신교) 번호에 맞춰 보여 줍니다
  (`BHS_MAP`; Copenhagen Alliance versification-specification `eng → org`, CC BY-SA 4.0).
  한국어 성경에만 있는 절(느 7:68 · 시 13:6 · 사 64:1 — 히브리어에서는 앞 절에 합쳐짐)은 그 절이 빠지고,
  히브리어에만 있는 절(시편 표제 등)은 번호 없이 제목 줄로 들어갑니다.
- **NA28**: bolls.life 본문의 비평 기호(`<sup>⸀</sup>` 등)는 빼고, 단어를 묶는 대괄호 `[ ]`는 그대로 둡니다.
- 사이트 구조가 바뀌면 그 역본만 실패하고 화면에 사유가 나옵니다.
- 본문은 어디에도 저장하지 않습니다(실시간 요청만, 저장소에 본문 데이터 없음).

### 알려진 한계 (v1)

- **외국어 17역본(dthc.org) 미지원**: 그 사이트는 POST 전용이라 브라우저 경로로는 받을 수 없습니다.
  `assets/bible.js` 의 `sourceUrl()`·`parseChapter()` 에 확장 지점만 남겨 두었습니다.
- **Jina 무료 한도**(대략 20회/분): 장이 많은 본문을 한꺼번에 만들면 일부 역본이 실패할 수 있습니다.
  잠시 뒤 다시 누르면 캐시된 것은 건너뛰고 실패한 것만 다시 가져옵니다.
- 히브리어 본문은 한국어 성경의 장·절 번호에 맞춰 보여 줍니다(위 `BHS_MAP`). BHS 는 39권의 장 범위를 넘는 장 번호를 넣으면 그 역본만 "장을 찾지 못했습니다"로 실패합니다.
- 각 역본 본문의 저작권은 출판사에 있습니다. 개인 설교 준비·주해용으로만 쓰십시오.

## 한국어 / English 이중언어

화면 최상단의 **한국어 | English** 토글로 언어를 바꿉니다. 선택은 `localStorage`에 저장되고,
공유 링크로는 `?lang=en` / `?lang=ko` 를 쓸 수 있습니다.

- **한국어**: 지금까지와 똑같이 한국어 책명·장 표기·표지 라벨·파일 이름으로 내려받습니다.
- **English**: 화면 UI, 책 이름(Genesis·Exodus …), 표지·저작권 라벨(Author · Publisher ·
  Edition · Electronic Edition · Source · Copyright · Terms of Use · Extracted Scope · Downloaded),
  장 제목(`## Philippians Chapter 1`), 파일 이름(`Calvin_Philippians_Ch1-4.docx`,
  `Keil-Delitzsch_Genesis_Ch1.md`)이 모두 영어입니다. 칼빈 조화주석 본문에 섞여 있는
  한글 소제목(`### 출애굽기 3:1-5`)도 `### Exodus 3:1-5` 로 바뀌어, 추출물에 한글이 남지 않습니다.
- 검증: `python3 tests/test_i18n.py` — 토글·`?lang=en`·localStorage, 화면 한글 0자,
  칼빈 출애굽기 3장·빌립보서 1-4장, 카일·델리치 창세기 1장, 매튜 헨리 요한복음 1장의
  `.md` / `.docx` / `.doc` 결과에 한글(가-힣) 0자를 확인합니다.

## 실행

정적 파일이라 서버만 있으면 됩니다. `fetch`·Web Worker 때문에 `file://` 로는
동작하지 않습니다.

```bash
cd work/commentary-extractor
python3 serve.py            # http://localhost:8000
```

배포는 폴더 전체를 그대로 올리면 됩니다(GitHub Pages / Vercel / Netlify).
`.nojekyll` 이 있어 GitHub Pages 에서도 `vendor/`, `data/` 가 그대로 서빙됩니다.

## 폴더 구조

```
index.html              화면 뼈대
assets/style.css        스타일
assets/lib.js           공용 로직(문서 생성·목차 인덱싱·텍스트 정리) — DOM 의존 없음
assets/bible.js         성경 본문: 본문 해석·역본 5종·출판사 HTML 파서·역본/비교표 문서·실시간 가져오기
assets/app.js           화면 동작(fetch·IndexedDB·pdf.js·성경 본문 화면·PDF 페이지 나누기·OCR·EPUB)
assets/epub.js          EPUB 읽기(container·OPF·NCX/nav·spine) · HTML→구조 보존 텍스트 · DRM 감지
vendor/pdf.min.js       pdf.js 3.11.174 (UMD)
vendor/pdf.worker.min.js
vendor/jszip.min.js     JSZip 3.10.1 (EPUB 압축 해제용, 로컬 번들 — CDN 의존 없음)
data/manifest.json      주석 3종의 책·장 목록(첫 화면에서 바로 사용)
data/calvin/*.json      칼빈 주석 48권 (책별 1파일)
data/kd/*.json          카일·델리치 39권 (0장 = 각 권 서론)
data/mh/*.json          매튜 헨리 66권
scripts/build_data.py   PDF → data/*.json 추출 스크립트
scripts/calvin_volumes.json  칼빈 46권 'About this book' 서지 원문 추출본
scripts/fetch_mh.py     매튜 헨리 원본 JSON 내려받기
tests/                  검증 스크립트(아래 참고)
```

### 책별 JSON 형식

```json
{
  "id": "calvin/exodus", "commentary": "calvin", "book": "exodus",
  "name": "출애굽기", "nameEn": "Exodus", "abbr": "출", "testament": "ot",
  "chapters": [
    { "n": 3, "label": "Exodus 3", "text": "### Exodus 3:1-5\n…본문…" }
  ]
}
```

- `n` 은 장 번호(카일·델리치의 `0` 은 권 서론).
- 조화주석에서 가져온 장은 `"source": "Harmony of the Law"` 처럼 표시가 붙습니다.
- `text` 안의 `### 소제목` 줄은 Word 에서 소제목으로, Markdown 에서 `###` 로 나갑니다.

## 데이터 다시 만들기

```bash
python3 scripts/build_data.py            # calvin + kd + mh + manifest 전체
python3 scripts/build_data.py calvin     # 하나만
python3 scripts/build_data.py manifest   # manifest 만 다시
```

- 입력 PDF: `attachments/2026-12-05/` 의 칼빈 합본(16,461쪽)과 카일·델리치(11,702쪽).
- **칼빈**: 권별 목차에서 `Chapter N` / `Psalm N` 표제를 장으로 삼고, 표제가 빠진
  장(아모스 2장 등)은 구절 표제(`Amos 2:1-3`)로 보충합니다.
  율법·복음서 조화주석은 절 제목의 성경 참조를 읽어 해당 책·장에 배치합니다.
- **카일·델리치**: 권별 `Introduction` + `Book N` 표제. 목차에 빠진 장
  (역대하 22장)은 본문 머리글을 찾아 보충합니다.
- **매튜 헨리**: 원본 PDF(132MB)는 런타임 다운로드 한도(64MB)를 넘어 직접 받을 수
  없어, 기존 앱이 공개한 장별 JSON 을 `scripts/fetch_mh.py` 로 받아 변환합니다
  (줄바꿈만 문단 단위로 정리).

### 네 번째 주석을 넣으려면

1. `scripts/build_data.py` 에 빌더 함수를 하나 추가하고 `main()` 의 목록에 넣습니다.
   (책 이름 → 장 시작쪽을 뽑아 `{"n", "label", "text"}` 목록만 만들면 됩니다.)
2. `COMMENTARY_META` 에 이름·설명을 추가합니다.
3. `python3 scripts/build_data.py 내이름` → `data/manifest.json` 이 자동 갱신됩니다.

앱 코드는 manifest 만 읽으므로 화면은 고칠 필요가 없습니다.

## 검증

브라우저 없이도 앱 로직을 그대로 돌려 확인합니다(QuickJS + 작은 DOM 스텁).

```bash
python3 tests/verify_data.py     # 3종 주석의 책·장 수를 정경과 대조, 빈 본문 확인
python3 tests/test_lib.py        # 실제 PDF 목차 인덱싱, .md/.doc/.docx/.zip 생성
python3 tests/test_app.py        # 화면 흐름: 주석→책→장→내려받기(칼빈 창세기)
python3 tests/test_flows.py      # 3종 주석·조화주석·.doc·큰 책(시편 150장)
python3 tests/test_upload.py     # '직접 PDF 올리기'(목차 있음/없음)
python3 tests/test_pdf_tools.py  # 확장 장 표제 · 페이지 범위 나누기 · N쪽 분할 · 스캔 감지/OCR
python3 tests/test_epub.py       # EPUB: NCX/nav/spine 목차 · 구조 보존 · DRM · .md/.docx/.doc/ZIP
python3 tests/test_cover.py      # 표지·저작권 맨 앞장(서지 정보·.md/.doc/.docx·옵션·업로드)
python3 tests/test_bible.py      # 성경 본문: 입력 해석·역본 문서·비교표·파일 이름·영어 모드·ZIP
python3 tests/test_bible_ui.py   # 성경 본문 화면 흐름(카드→본문 입력→역본 선택→언어 전환)
```

산출물은 `tests/out/` 에 남습니다. `.docx` 는 `python-docx` 로 다시 열어
문단·한글 제목이 살아 있는지 확인합니다.

## 알려진 한계

- **스캔 PDF OCR**은 사용자가 버튼을 누를 때만 `tesseract.js`를 CDN에서 내려받습니다
  (초기 로딩 시 네트워크 필요, 한 번에 30쪽까지). OCR을 실행하지 않으면 저장소에 OCR
  엔진·학습 데이터는 들어 있지 않습니다.
- EPUB은 DRM이 없는 파일만 본문을 추출합니다. 텍스트 대신 그림만 있는 쪽(앞표지·
  판권지 등)은 그림 설명(`alt`)을 본문으로 씁니다.

- **칼빈 주석에 없는 책**: 사사기·룻기·사무엘상하·열왕기상하·역대상하·에스라·
  느헤미야·에스더·욥기·잠언·전도서·아가·요한이서·요한삼서·요한계시록.
  화면에서 회색으로 표시되며, 해당 구약은 카일·델리치로 볼 수 있습니다.
- **칼빈 에스겔은 1–20장까지**입니다(원저가 20장에서 끝남).
- 복음서 조화주석의 **성구 대조표**는 원본이 여러 단으로 인쇄되어 있어, 절 본문
  인용 부분은 단이 섞여 나올 수 있습니다. 해설 본문은 정상입니다.
- 매튜 헨리 원본에는 각 장 첫머리에 권 표제가 함께 들어 있습니다.
- 텍스트는 모두 **영문**입니다(국역 주석 PDF를 넣으면 그대로 추출됩니다).

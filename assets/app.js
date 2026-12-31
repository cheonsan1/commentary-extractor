/* ============================================================================
 * 성경 주석 범위 추출 — 화면/동작 (한국어 · English)
 *  - 최상단 언어 토글(한국어 / English) · ?lang=en · localStorage 기억
 *  - 영어 모드에서는 화면·파일 이름·추출물이 모두 영어로 만들어진다
 * ========================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var S = {
    lang: 'ko',
    manifest: null,
    commentary: null,     /* manifest 의 주석 객체 */
    bookId: null,
    bookMeta: null,
    chapters: [],         /* [{n,label,start,end}] */
    source: 'builtin',    /* builtin | upload */
    cache: {},            /* bookId -> chapters JSON */
    upload: { file: null, pdf: null, index: null, key: null, front: null, ocr: null, stats: null },
    epub: { file: null, book: null, selected: null },
    pdfTools: { stats: null, reason: null, lastOcrRange: '', busy: false },
    format: 'md',
    mode: 'one',
    cover: true,
    start: 1,
    end: 1,
    started: false,
    offline: { busy: false, done: 0, total: 0, errors: 0 },
    /* 성경 본문(역본) 화면 상태 */
    bible: {
      passage: null,      /* BV Passage */
      passageText: '',
      keys: null,         /* null 이면 기본값 */
      cmpOn: false,
      cmpKeys: null,
      files: [],          /* [{name, bytes}] */
      busy: false
    }
  };

  var DB_NAME = 'commentary-extractor';
  var DB_STORE = 'indexes';
  var LANG_KEY = 'commentary-extractor-lang';
  var APP_CACHE = 'ce-app-v1';
  var DATA_CACHE = 'ce-data-v1';

  /* ------------------------------------------------------- 화면 문자열 */
  var UI = {
    ko: {
      back: '뒤로',
      appTitle: '성경 주석 범위 추출',
      appSub: '주석에서 원하는 책·장만 골라 Markdown · Word로 저장합니다',
      uploadKicker: '직접 파일 올리기 (PDF · EPUB)',
      uploadName: '주석·도서 PDF·EPUB 올리기',
      uploadMeta: 'PDF는 목차·본문에서 장을 찾고, EPUB은 목차에서 바로 뽑습니다',
      dropHint: '여기로 파일을 끌어다 놓아도 됩니다 (PDF · EPUB)',
      footnote: '모든 문서는 이 브라우저 안에서 만들어집니다. 올린 PDF·EPUB은 서버로 전송되지 않습니다.',
      manual: '사용 안내서 보기',
      booksHint: '회색 책은 이 주석에 없는 책입니다. ‘조화’ 표시가 있는 책은 칼빈의 조화주석(율법·복음서)에서 가져온 것입니다.',
      startLabel: '시작 장',
      endLabel: '끝 장',
      formatLabel: '형식',
      modeLabel: '묶음',
      coverLabel: '표지',
      fmtMd: 'Markdown',
      fmtDocx: 'Word .docx',
      fmtDoc: 'Word .doc',
      modeOne: '합본 1개',
      modeEach: '장별 파일',
      coverText: '출처(표지·저작권) 맨 앞장 포함',
      btnDownload: '내려받기',
      btnCopy: '복사',
      btnPreview: '미리보기',
      quickAll: '전체',
      quickFirst1: '처음 1장',
      quickFirst5: '첫 5장',
      ot: '구약 39권',
      nt: '신약 27권',
      otShort: '구약',
      ntShort: '신약',
      other: '기타 (목차에서 찾은 구분)',
      noBook: '수록 없음',
      harmony: '조화',
      badgeCalvin: '율법·복음서 조화주석 포함',
      badgeKd: '구약 39권 전체',
      badgeMh: '66권 전체',
      booksCount: '{n}권',
      chCount: '{n}장',
      itemsCount: '{n}개 항목',
      intro: '서론',
      chLabel: '{n}장',
      chooseBook: ' — 책 선택',
      uploadIndexed: '목차에서 찾은 {n}권',
      foundChapters: '장 {n}개를 찾았습니다. 책을 고르세요.',
      harmonyLaw: '율법 조화주석',
      harmonyGospel: '복음서 조화주석',
      open: '열기',
      remove: '삭제',
      savedMeta: '{books}권 · 장 {chapters}개 · {size} · {date}',
      busyLoad: '본문을 불러오는 중…',
      busyDoc: '문서를 만드는 중…',
      busyCopy: '복사할 내용을 준비하는 중…',
      busyPreview: '미리보기를 만드는 중…',
      busyPdf: 'PDF를 여는 중…',
      busyOutline: '목차를 읽는 중…',
      busyOutlineN: '목차 {n}개 읽는 중…',
      busyNoOutline: '목차가 없어 본문에서 장을 찾는 중…',
      busyPages: '본문 {page} / {total} 쪽 보는 중…',
      busyRead: '{done} / {total} 쪽 읽는 중…',
      busyFront: '표지·저작권 앞부분을 읽는 중…',
      busyReady: '준비 중…',
      toastRemoved: '목록에서 지웠습니다.',
      toastLoadFail: '본문을 불러오지 못했습니다: {msg}',
      toastSaved: '내려받았습니다. 파일 앱 → 다운로드에서 확인하세요.',
      toastZip: '{n}개 파일을 ZIP으로 저장했습니다.',
      toastMakeFail: '문서를 만들지 못했습니다: {msg}',
      toastCopied: '본문을 복사했습니다. 붙여넣기 하세요.',
      toastCopyBlocked: '복사가 막혀 있습니다.',
      toastCopyFail: '복사 실패: {msg}',
      toastPreviewFail: '미리보기 실패: {msg}',
      toastPickChapters: '장을 선택해 주세요.',
      toastPdfOnly: 'PDF · EPUB 파일만 올릴 수 있습니다.',
      toastEpubEngine: 'EPUB 엔진을 불러오지 못했습니다. 새로고침 해 주세요.',
      toastEpubDrm: '이 EPUB은 DRM/암호화로 보호되어 있어 본문을 추출할 수 없습니다. 암호가 없는(DRM-free) EPUB을 올려 주세요.',
      toastEpubInvalid: 'EPUB 파일이 아닙니다. container.xml·OPF를 찾지 못했습니다.',
      toastEpubEmpty: 'EPUB에서 읽을 수 있는 장을 찾지 못했습니다.',
      toastEpubFail: 'EPUB을 열지 못했습니다: {msg}',
      busyEpub: 'EPUB을 여는 중…',
      busyEpubRead: 'EPUB 본문을 읽는 중… ({i}/{n})',
      busyScan: '본문 전체를 살펴보는 중…',
      busyScanPage: '본문 {page} / {total} 쪽 살펴보는 중…',
      busyManual: '페이지 범위를 준비하는 중…',
      busyOcr: 'OCR로 글자를 읽는 중…',
      busyOcrPage: 'OCR {page} / {total} 쪽 읽는 중…',
      pdfToolsTitle: 'PDF 페이지 직접 나누기',
      pdfToolsSub: '{name} · {pages}쪽',
      pdfScannedTitle: '스캔(이미지) PDF로 보입니다',
      pdfScannedNotice: '텍스트가 거의 없는 스캔/이미지 PDF입니다. (전체 {pages}쪽 · 글자 {chars}자) 아래에서 OCR로 글자를 읽거나 페이지 범위를 직접 나누어 내려받을 수 있습니다.',
      pdfNoIndexTitle: '목차와 장 표제를 찾지 못했습니다',
      pdfNoIndexNotice: '그래도 막히지 않습니다. 아래에서 페이지 범위를 직접 입력하거나 {n}쪽 단위로 나누면 바로 내려받을 수 있습니다.',
      pdfManualTitle: '페이지 범위로 직접 나누기',
      pdfManualNotice: '페이지를 원하는 범위로 잘라 장처럼 내려받을 수 있습니다.',
      pdfRangeLabelInput: '페이지 범위',
      pdfRangePlaceholder: '예: 1-20, 21-40',
      pdfRangeApply: '이 범위로 나누기',
      pdfRangeHint: '쉼표나 줄바꿈으로 여러 범위를 넣을 수 있습니다. 예: 1-20, 21-40',
      pdfRangeFormatError: '범위 형식이 맞지 않습니다. 예: 1-20, 21-40',
      pdfRangeBoundsError: '쪽 번호는 1~{pages} 사이여야 합니다.',
      pdfRangeEmptyError: '페이지 범위를 입력해 주세요.',
      pdfSplitLabel: '쪽 단위로 나누기',
      pdfSplitUnit: '쪽씩',
      pdfSplitApply: '나누기',
      pdfSplitError: '1~{pages} 사이의 숫자를 넣어 주세요.',
      pdfCustomSections: '페이지 범위',
      pdfDetectedSections: '찾은 장',
      pdfRangeLabel: '{from}–{to}쪽',
      pdfRangeSingle: '{from}쪽',
      pdfRangeMulti: '{first} 외 {n}개',
      pdfManualGo: '페이지 범위로 직접 나누기',
      pdfOcrTitle: '스캔 글자 읽기 (OCR)',
      pdfOcrDesc: '버튼을 누를 때만 인터넷에서 OCR 엔진(한국어·영어)을 내려받아 선택한 페이지 범위만 읽습니다. 페이지가 많을수록 오래 걸립니다.',
      pdfOcrLangLabel: '언어',
      pdfOcrLangBoth: '한국어 + English',
      pdfOcrLangKo: '한국어',
      pdfOcrLangEn: 'English',
      pdfOcrRangeLabel: '읽을 페이지 범위',
      pdfOcrRangePlaceholder: '예: 1-5',
      pdfOcrBtn: '선택 범위 OCR 실행',
      pdfOcrDownloading: 'OCR 엔진을 내려받는 중…',
      pdfOcrLoading: 'OCR 엔진 준비 중…',
      pdfOcrPreparing: '{page}쪽 그림 준비 중…',
      pdfOcrStatus: 'OCR {page} / {total} 쪽 읽는 중…',
      pdfOcrDoneIndexed: 'OCR로 {pages}쪽을 읽어 {n}개 장을 찾았습니다.',
      pdfOcrDoneManual: 'OCR로 {pages}쪽 글자를 읽었습니다. 아래 페이지 범위로 나누면 OCR 글자로 내려받습니다.',
      pdfOcrFail: 'OCR을 하지 못했습니다: {msg}',
      pdfOcrTooMany: '한 번에 {max}쪽까지 OCR할 수 있습니다. 범위를 나누어 실행해 주세요.',
      pdfOcrEngineFail: 'OCR 엔진을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.',
      epubMetaLine: '{author} · {publisher} · {n}개 항목',
      epubIndexed: '목차에서 찾은 {n}개 항목',
      epubRightsLine: '저작권: {rights}',
      epubSourceNcx: '목차 (NCX)',
      epubSourceNav: '목차 (EPUB3 nav)',
      epubSourceSpine: '목차 없음 — 본문 제목으로 만든 장',
      epubSelectAll: '전체 선택',
      epubSelectedCount: '{n}개 선택 / 전체 {total}개',
      epubFromLabel: '시작 항목',
      epubToLabel: '끝 항목',
      epubRangeSelect: '범위 선택',
      epubSectionN: '부분 {n}',
      epubNoTitle: '제목 없는 책',
      epubCoverNote: 'EPUB 메타데이터에서 읽은 서지입니다.',
      epubCoverSubtitle: 'EPUB · {n}개 항목',
      epubDescLabel: '설명',
      epubFontsObfuscated: '글꼴만 난독화된 EPUB입니다. 본문은 그대로 읽힙니다.',
      toastBigFile: '큰 파일({size})입니다. 인덱싱까지 조금 걸릴 수 있습니다.',
      toastNoIndex: '책·장을 찾지 못했습니다. 이 PDF는 목차도 장 표제도 없습니다.',
      toastPdfFail: 'PDF를 열지 못했습니다: {msg}',
      toastPickSame: '「{name}」 파일을 다시 선택해 주세요.',
      toastOtherFile: '목록을 만들 때와 다른 파일입니다. 같은 파일을 선택해 주세요.',
      toastNoPdf: 'PDF가 연결되어 있지 않습니다. 파일을 다시 선택해 주세요.',
      toastPdfEngine: 'PDF 엔진을 불러오지 못했습니다. 새로고침 해 주세요.',
      toastDataFail: '데이터를 불러오지 못했습니다: {msg}',
      previewHead: '미리보기 ({n}자)',
      previewCut: '… (미리보기는 여기까지)',
      pdfCommentary: 'PDF 주석',
      uploadedPdf: '직접 올린 PDF',
      zipHint: '장별 파일 {n}개를 ZIP 하나로 묶어 {name} 로 저장합니다.',
      fileHint: '{name} · {n}개 장',
      frontNoteRead: '표지·저작권 정보는 올린 PDF 앞부분에서 자동으로 읽어 넣었습니다. 원문 그대로 확인하세요.',
      frontNoteNone: '올린 PDF 앞 8쪽에서는 표지·저작권 페이지를 찾지 못해 파일 이름만 표지로 넣었습니다.',
      commentaryLabel: '주석',
      scopeLabel: '범위',
      sourceLabel: '출처',
      downloadedLabel: '내려받은 날',
      uploadedNote: '직접 올린 PDF',
      /* 성경 본문(역본) */
      bibleKicker: '성경 본문 · 6개 역본',
      bibleName: '성경 본문 (역본 파일)',
      bibleMeta: 'BHS · ESV · 개역개정 · NA28 · 새번역 · 태국어 표준역(THSV11)을 실시간으로 가져와 Word로 저장합니다',
      bibleTitle: '성경 본문',
      bibleTag: '6개 역본',
      biblePassageLabel: '본문',
      biblePlaceholder: '예: 창세기 12',
      bibleForms: '이렇게 입력할 수 있습니다: 창세기 12 · 창 12:1-9 · 창 12-13 · 마 1 · Gen 12 · 1 Sam 3:1-10',
      bibleVersionsLabel: '역본',
      bibleVersionsHint: 'BHS는 구약, NA28은 신약 본문일 때만 선택됩니다.',
      bibleCompareLabel: '비교표',
      bibleCompareText: '비교표 파일도 만들기 (고른 역본을 한 문서에 절별로)',
      bibleCompareHint: '2~5개를 고르십시오. 3개까지는 세로, 4개부터는 가로 문서로 만듭니다.',
      bibleCompareMax: '비교표에는 5개까지 넣을 수 있습니다.',
      bibleMake: '역본 파일 만들기',
      bibleFootnote: '본문은 각 출판사의 사이트에서 실시간으로 가져옵니다. 저작권은 각 출판사에 있으며, 개인 설교 준비와 주해용으로 사용해 주십시오.',
      bibleDetect: '✓ {name} ({testament})',
      bibleWorking: '본문을 가져오는 중입니다…',
      bibleFetching: '가져오는 중… ({i}/{n})',
      bibleFetched: '완료',
      bibleFailed: '실패',
      bibleQueued: '기다리는 중',
      bibleDone: '{passage} — {n}개 파일을 만들었습니다.',
      bibleNoVersion: '이 본문에 해당하는 역본이 선택되지 않았습니다.',
      biblePickPassage: '본문을 입력해 주십시오.',
      bibleResultsHead: '내려받을 파일',
      bibleDownload: '내려받기',
      bibleZip: 'ZIP으로 모두 받기',
      bibleSaved: '내려받았습니다. 파일 앱 → 다운로드에서 확인하세요.',
      bibleZipSaved: '{n}개 파일을 ZIP으로 저장했습니다.',
      bibleMakeFail: '파일을 만들지 못했습니다: {msg}',
      bibleFileHint: '{passage} · {name} 외 {n}개',
      bibleFileHintOne: '{passage} · {name}',
      /* 오프라인 */
      offlineKicker: '오프라인 저장',
      offlineDesc: '한 번 저장해 두면 인터넷 없이도 열립니다. 필요한 주석만 골라 받아 두세요.',
      offlineSize: '{mb}MB',
      offlineSaved: '저장됨',
      offlinePartial: '{saved}/{total} 저장됨',
      offlineSaveAll: '전체 저장 (약 {mb}MB)',
      offlineProgress: '{done} / {total} · {pct}%',
      offlineDone: '오프라인 저장을 마쳤습니다.',
      offlineDoneErr: '저장을 마쳤지만 {n}개 파일은 받지 못했습니다.',
      offlineFail: '저장하지 못했습니다: {msg}',
      offlineNoCache: '이 브라우저는 오프라인 저장을 지원하지 않습니다.',
      offlineClear: '저장한 데이터 지우기',
      offlineCleared: '오프라인 데이터를 지웠습니다.',
      offlineNow: '오프라인 모드 — 저장한 주석만 열 수 있습니다.',
      offlineInstall: '앱으로 설치',
      offlineNote: 'iPhone·iPad는 사파리 공유 → 홈 화면에 추가로 설치합니다. 저장한 데이터는 이 브라우저에만 남습니다.',
      offlineFiles: '오프라인 파일(HTML)로 받기 →',
      offlineOffBook: '인터넷이 없고 이 책은 저장되어 있지 않습니다. 홈에서 먼저 저장해 주세요.',
      bibleZipName: '성경_본문'
    },
    en: {
      back: 'Back',
      appTitle: 'Commentary Extractor',
      appSub: 'Choose the books and chapters you want from a commentary — saved as Markdown or Word',
      uploadKicker: 'Upload your own PDF · EPUB',
      uploadName: 'Upload a commentary PDF or EPUB',
      uploadMeta: 'Finds chapters from a PDF outline or text, and extracts straight from an EPUB',
      dropHint: 'You can also drag and drop a PDF or EPUB here',
      footnote: 'Everything is created inside this browser. Uploaded PDFs and EPUBs are never sent to a server.',
      manual: 'User guide',
      booksHint: 'Greyed-out books are not covered by this commentary. Books marked ‘Harmony’ come from Calvin’s Harmony of the Law or Harmony of the Gospels.',
      startLabel: 'From chapter',
      endLabel: 'To chapter',
      formatLabel: 'Format',
      modeLabel: 'Files',
      coverLabel: 'Cover',
      fmtMd: 'Markdown',
      fmtDocx: 'Word .docx',
      fmtDoc: 'Word .doc',
      modeOne: 'Combined single file',
      modeEach: 'Per-chapter ZIP',
      coverText: 'Include cover & copyright front page',
      btnDownload: 'Download',
      btnCopy: 'Copy',
      btnPreview: 'Preview',
      quickAll: 'All',
      quickFirst1: 'First chapter',
      quickFirst5: 'First 5',
      ot: 'Old Testament · 39 books',
      nt: 'New Testament · 27 books',
      otShort: 'Old Testament',
      ntShort: 'New Testament',
      other: 'Other (sections found in the outline)',
      noBook: 'Not included',
      harmony: 'Harmony',
      badgeCalvin: 'Includes the Harmony of the Law and Gospels',
      badgeKd: 'All 39 Old Testament books',
      badgeMh: 'All 66 books',
      booksCount: '{n} books',
      chCount: '{n} chapters',
      itemsCount: '{n} items',
      intro: 'Introduction',
      chLabel: 'Chapter {n}',
      chooseBook: ' — Choose a book',
      uploadIndexed: '{n} books found in the outline',
      foundChapters: 'Found {n} chapters. Choose a book.',
      harmonyLaw: 'Harmony of the Law',
      harmonyGospel: 'Harmony of the Gospels',
      open: 'Open',
      remove: 'Delete',
      savedMeta: '{books} books · {chapters} chapters · {size} · {date}',
      busyLoad: 'Loading the text…',
      busyDoc: 'Preparing the document…',
      busyCopy: 'Preparing the text to copy…',
      busyPreview: 'Preparing the preview…',
      busyPdf: 'Opening the PDF…',
      busyOutline: 'Reading the outline…',
      busyOutlineN: 'Reading outline item {n}…',
      busyNoOutline: 'No outline — finding chapters in the text…',
      busyPages: 'Scanning page {page} of {total}…',
      busyRead: 'Reading {done} of {total} pages…',
      busyFront: 'Reading the title and copyright pages…',
      busyReady: 'Working…',
      toastRemoved: 'Removed from the list.',
      toastLoadFail: 'Could not load the text: {msg}',
      toastSaved: 'Downloaded. Check Files → Downloads.',
      toastZip: 'Saved {n} files as a ZIP.',
      toastMakeFail: 'Could not build the document: {msg}',
      toastCopied: 'Copied to the clipboard. Paste it where you need it.',
      toastCopyBlocked: 'Copying is blocked in this browser.',
      toastCopyFail: 'Copy failed: {msg}',
      toastPreviewFail: 'Preview failed: {msg}',
      toastPickChapters: 'Choose at least one chapter.',
      toastPdfOnly: 'Only PDF and EPUB files can be uploaded.',
      toastEpubEngine: 'The EPUB engine could not be loaded. Please reload the page.',
      toastEpubDrm: 'This EPUB is protected by DRM/encryption, so its text cannot be extracted. Please upload a DRM-free EPUB.',
      toastEpubInvalid: 'This is not a valid EPUB (container.xml/OPF not found).',
      toastEpubEmpty: 'No readable chapters were found in this EPUB.',
      toastEpubFail: 'Could not open the EPUB: {msg}',
      busyEpub: 'Opening the EPUB…',
      busyEpubRead: 'Reading EPUB chapters… ({i}/{n})',
      busyScan: 'Scanning all pages…',
      busyScanPage: 'Scanning page {page} of {total}…',
      busyManual: 'Preparing page ranges…',
      busyOcr: 'Running OCR…',
      busyOcrPage: 'OCR reading page {page} of {total}…',
      pdfToolsTitle: 'Split the PDF into pages',
      pdfToolsSub: '{name} · {pages} pages',
      pdfScannedTitle: 'This looks like a scanned (image) PDF',
      pdfScannedNotice: 'This scanned image PDF contains almost no text ({pages} pages, {chars} characters). Run OCR below, or split page ranges manually and download.',
      pdfNoIndexTitle: 'No outline or chapter headings were found',
      pdfNoIndexNotice: 'You are not stuck — enter page ranges below or split into chunks of {n} pages and download right away.',
      pdfManualTitle: 'Split pages manually',
      pdfManualNotice: 'Cut the PDF into any page ranges and download them like chapters.',
      pdfRangeLabelInput: 'Page ranges',
      pdfRangePlaceholder: 'e.g. 1-20, 21-40',
      pdfRangeApply: 'Split by these ranges',
      pdfRangeHint: 'Separate several ranges with commas or new lines, e.g. 1-20, 21-40',
      pdfRangeFormatError: 'Check the range format, e.g. 1-20, 21-40',
      pdfRangeBoundsError: 'Page numbers must be between 1 and {pages}.',
      pdfRangeEmptyError: 'Enter page ranges.',
      pdfSplitLabel: 'Split every N pages',
      pdfSplitUnit: 'pages each',
      pdfSplitApply: 'Split',
      pdfSplitError: 'Enter a number between 1 and {pages}.',
      pdfCustomSections: 'Page ranges',
      pdfDetectedSections: 'Detected sections',
      pdfRangeLabel: 'pp. {from}–{to}',
      pdfRangeSingle: 'p. {from}',
      pdfRangeMulti: '{first} and {n} more',
      pdfManualGo: 'Split pages manually',
      pdfOcrTitle: 'Read scanned text (OCR)',
      pdfOcrDesc: 'Only when you press the button, the OCR engine (Korean/English) is downloaded from the internet and reads just the selected pages. More pages take longer.',
      pdfOcrLangLabel: 'Language',
      pdfOcrLangBoth: 'Korean + English',
      pdfOcrLangKo: 'Korean',
      pdfOcrLangEn: 'English',
      pdfOcrRangeLabel: 'Pages to read',
      pdfOcrRangePlaceholder: 'e.g. 1-5',
      pdfOcrBtn: 'Run OCR on these pages',
      pdfOcrDownloading: 'Downloading the OCR engine…',
      pdfOcrLoading: 'Preparing the OCR engine…',
      pdfOcrPreparing: 'Preparing page {page}…',
      pdfOcrStatus: 'OCR reading page {page} of {total}…',
      pdfOcrDoneIndexed: 'OCR read {pages} pages and found {n} chapters.',
      pdfOcrDoneManual: 'OCR read {pages} pages. Split the range below to download the OCR text.',
      pdfOcrFail: 'OCR failed: {msg}',
      pdfOcrTooMany: 'Up to {max} pages per OCR run; please split the range.',
      pdfOcrEngineFail: 'Could not load the OCR engine. Check your internet connection.',
      epubMetaLine: '{author} · {publisher} · {n} items',
      epubIndexed: '{n} items from the table of contents',
      epubRightsLine: 'Rights: {rights}',
      epubSourceNcx: 'Table of contents (NCX)',
      epubSourceNav: 'Table of contents (EPUB3 nav)',
      epubSourceSpine: 'No contents — chapters made from page titles',
      epubSelectAll: 'Select all',
      epubSelectedCount: '{n} of {total} selected',
      epubFromLabel: 'From item',
      epubToLabel: 'To item',
      epubRangeSelect: 'Select range',
      epubSectionN: 'Section {n}',
      epubNoTitle: 'Untitled book',
      epubCoverNote: 'Bibliographic details read from the EPUB metadata.',
      epubCoverSubtitle: 'EPUB · {n} items',
      epubDescLabel: 'Description',
      epubFontsObfuscated: 'Only the fonts are obfuscated in this EPUB; the text reads normally.',
      toastBigFile: 'This is a large file ({size}). Indexing may take a moment.',
      toastNoIndex: 'No books or chapters found. This PDF has neither an outline nor chapter headings.',
      toastPdfFail: 'Could not open the PDF: {msg}',
      toastPickSame: 'Please choose the file “{name}” again.',
      toastOtherFile: 'That is a different file from the one indexed. Please choose the same file.',
      toastNoPdf: 'No PDF is connected. Please choose the file again.',
      toastPdfEngine: 'The PDF engine could not be loaded. Please reload the page.',
      toastDataFail: 'Could not load the data: {msg}',
      previewHead: 'Preview ({n} characters)',
      previewCut: '… (preview ends here)',
      pdfCommentary: 'PDF commentary',
      uploadedPdf: 'Uploaded PDF',
      zipHint: 'Bundles {n} per-chapter files into one ZIP: {name}',
      fileHint: '{name} · {n} chapters',
      frontNoteRead: 'The title and copyright details were read automatically from the front matter of the uploaded PDF. Please check them against the original.',
      frontNoteNone: 'No title or copyright page was found in the first 8 pages of the uploaded PDF, so only its name was used for the cover.',
      commentaryLabel: 'Commentary',
      scopeLabel: 'Scope',
      sourceLabel: 'Source',
      downloadedLabel: 'Downloaded',
      uploadedNote: 'Uploaded PDF',
      /* Bible text (versions) */
      bibleKicker: 'Bible text · 6 versions',
      bibleName: 'Bible text (version files)',
      bibleMeta: 'Fetches BHS · ESV · NKRV · NA28 · RNKSV · THSV11 live and saves them as Word files',
      bibleTitle: 'Bible text',
      bibleTag: '6 versions',
      biblePassageLabel: 'Passage',
      biblePlaceholder: 'e.g. Genesis 12',
      bibleForms: 'You can type: Genesis 12 · Gen 12:1-9 · Gen 12-13 · Matt 1 · 1 Sam 3:1-10',
      bibleVersionsLabel: 'Versions',
      bibleVersionsHint: 'BHS is used only for Old Testament passages, NA28 only for New Testament passages.',
      bibleCompareLabel: 'Comparison',
      bibleCompareText: 'Also create a comparison file (chosen versions side by side, verse by verse)',
      bibleCompareHint: 'Choose 2–5. Up to 3 gives a portrait page, 4 or more a landscape page.',
      bibleCompareMax: 'A comparison can hold up to 5 versions.',
      bibleMake: 'Create version files',
      bibleFootnote: 'Each text is fetched live from its publisher\u2019s website. Copyright belongs to each publisher; please use it for personal sermon preparation and study.',
      bibleDetect: '✓ {name} ({testament})',
      bibleWorking: 'Fetching the texts…',
      bibleFetching: 'Fetching… ({i}/{n})',
      bibleFetched: 'Done',
      bibleFailed: 'Failed',
      bibleQueued: 'Waiting',
      bibleDone: '{passage} — {n} file(s) created.',
      bibleNoVersion: 'No version that fits this passage is selected.',
      biblePickPassage: 'Please enter a passage.',
      bibleResultsHead: 'Files to download',
      bibleDownload: 'Download',
      bibleZip: 'Download all as ZIP',
      bibleSaved: 'Downloaded. Check Files → Downloads.',
      bibleZipSaved: 'Saved {n} files as a ZIP.',
      bibleMakeFail: 'Could not build the files: {msg}',
      bibleFileHint: '{passage} · {name} and {n} more',
      bibleFileHintOne: '{passage} · {name}',
      /* offline */
      offlineKicker: 'Offline',
      offlineDesc: 'Save once and it opens without internet. Choose only the commentaries you need.',
      offlineSize: '{mb} MB',
      offlineSaved: 'Saved',
      offlinePartial: '{saved}/{total} saved',
      offlineSaveAll: 'Save all (about {mb} MB)',
      offlineProgress: '{done} / {total} · {pct}%',
      offlineDone: 'Saved for offline use.',
      offlineDoneErr: 'Finished, but {n} files could not be saved.',
      offlineFail: 'Could not save: {msg}',
      offlineNoCache: 'This browser does not support offline storage.',
      offlineClear: 'Clear saved data',
      offlineCleared: 'Offline data cleared.',
      offlineNow: 'Offline mode — only saved commentaries can open.',
      offlineInstall: 'Install app',
      offlineNote: 'On iPhone/iPad, use Safari Share → Add to Home Screen. Saved data stays in this browser.',
      offlineFiles: 'Download offline HTML files →',
      offlineOffBook: 'You are offline and this book is not saved. Save it from the home screen first.',
      bibleZipName: 'Bible_Text'
    }
  };

  function t(key, vars) {
    var table = UI[S.lang] || UI.ko;
    var s = table[key];
    if (s === undefined) s = UI.ko[key];
    if (s === undefined) return key;
    if (vars) {
      for (var k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) s = s.split('{' + k + '}').join(String(vars[k]));
      }
      if (S.lang === 'en' && Number(vars.n) === 1) {
        s = s.replace(' chapters', ' chapter').replace(' books', ' book').replace(' items', ' item');
      }
      if (S.lang === 'en' && Number(vars.books) === 1) s = s.replace(' books', ' book');
      if (S.lang === 'en' && Number(vars.chapters) === 1) s = s.replace(' chapters', ' chapter');
    }
    return s;
  }

  /* ------------------------------------------------------- 언어 기억·주소 */
  function queryLang() {
    try {
      var q = (window.location && window.location.search) || '';
      var m = /[?&]lang=(ko|en)(?:&|$)/.exec(q);
      return m ? m[1] : null;
    } catch (e) { return null; }
  }
  function storedLang() {
    try { return window.localStorage ? window.localStorage.getItem(LANG_KEY) : null; } catch (e) { return null; }
  }
  function saveLang(v) {
    try { if (window.localStorage) window.localStorage.setItem(LANG_KEY, v); } catch (e) {}
  }
  function initialLang() {
    var q = queryLang();
    if (q) return q;
    return storedLang() === 'en' ? 'en' : 'ko';
  }
  function syncUrlLang(v) {
    try {
      if (!window.history || !window.history.replaceState || !window.location) return;
      var path = window.location.pathname || '';
      var hash = window.location.hash || '';
      var search = window.location.search || '';
      var rest = search.replace(/([?&])lang=(?:ko|en)/, '$1').replace(/^&/, '?').replace(/[?&]$/, '');
      var qs = v === 'en' ? (rest ? rest + '&lang=en' : '?lang=en') : rest;
      window.history.replaceState(null, '', path + qs + hash);
    } catch (e) {}
  }

  /* ------------------------------------------------------------ 작은 도구 */
  function toast(msg, ms) {
    var el0 = $('toast');
    el0.textContent = msg;
    el0.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el0.hidden = true; }, ms || 2200);
  }
  function busy(on, text) {
    $('busy').hidden = !on;
    if (text) $('busyText').textContent = text;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function fmtBytes(n) {
    if (n > 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + 'MB';
    if (n > 1024) return Math.round(n / 1024) + 'KB';
    return n + 'B';
  }

  /* ---------------------------------------------------------- IndexedDB */
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE, { keyPath: 'key' });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function idbAll() {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var req = tx.objectStore(DB_STORE).getAll();
        req.onsuccess = function () { res(req.result || []); };
        req.onerror = function () { rej(req.error); };
      });
    }).catch(function () { return []; });
  }
  function idbPut(rec) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(rec);
        tx.oncomplete = res;
        tx.onerror = res;
      });
    }).catch(function () {});
  }
  function idbDel(key) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).delete(key);
        tx.oncomplete = res;
        tx.onerror = res;
      });
    }).catch(function () {});
  }

  /* ------------------------------------------------------------- 화면 전환 */
  function show(name) {
    $('screenHome').hidden = name !== 'home';
    $('screenBooks').hidden = name !== 'books';
    $('screenChapters').hidden = name !== 'chapters';
    if ($('screenBible')) $('screenBible').hidden = name !== 'bible';
    if ($('screenEpub')) $('screenEpub').hidden = name !== 'epub';
    if ($('screenPdfTools')) $('screenPdfTools').hidden = name !== 'pdfTools';
    $('backBtn').hidden = name === 'home';
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  function setHeader(title, sub) {
    $('pageTitle').textContent = title;
    $('pageSub').textContent = sub || '';
  }

  /* ------------------------------------------------------------- 언어 반영 */
  function applyStatic() {
    try { if (document.documentElement) document.documentElement.lang = S.lang === 'en' ? 'en' : 'ko'; } catch (e) {}
    document.title = t('appTitle');
    if ($('docTitle')) $('docTitle').textContent = t('appTitle');
    var pairs = {
      uploadKicker: 'uploadKicker', uploadName: 'uploadName', uploadMeta: 'uploadMeta', dropHint: 'dropHint',
      footnote: 'footnote', booksHint: 'booksHint',
      startLabel: 'startLabel', endLabel: 'endLabel',
      formatLabel: 'formatLabel', modeLabel: 'modeLabel', coverLabel: 'coverLabel',
      fmtMd: 'fmtMd', fmtDocx: 'fmtDocx', fmtDoc: 'fmtDoc',
      modeOne: 'modeOne', modeEach: 'modeEach', coverText: 'coverText',
      downloadBtn: 'btnDownload', copyBtn: 'btnCopy', previewBtn: 'btnPreview',
      busyText: 'busyReady',
      bibleKicker: 'bibleKicker', bibleName: 'bibleName', bibleMeta: 'bibleMeta',
      bibleHead: 'bibleTitle', bibleHeadTag: 'bibleTag',
      biblePassageLabel: 'biblePassageLabel', bibleForms: 'bibleForms',
      bibleVersionsLabel: 'bibleVersionsLabel', bibleVersionsHint: 'bibleVersionsHint',
      bibleCompareLabel: 'bibleCompareLabel', bibleCmpText: 'bibleCompareText',
      bibleCmpHint: 'bibleCompareHint', bibleMake: 'bibleMake', bibleFootnote: 'bibleFootnote',
      offlineKicker: 'offlineKicker', offlineDesc: 'offlineDesc', offlineNote: 'offlineNote', offlineFiles: 'offlineFiles',
      offlineNow: 'offlineNow'
    };
    for (var id in pairs) {
      if (!Object.prototype.hasOwnProperty.call(pairs, id)) continue;
      var node = $(id);
      if (node) node.textContent = t(pairs[id]);
    }
    var bp = $('biblePassage');
    if (bp) bp.placeholder = t('biblePlaceholder');
    var back = $('backBtn');
    if (back && back.setAttribute) back.setAttribute('aria-label', t('back'));
    var lk = $('langKo'), le = $('langEn');
    if (lk && le) {
      if (S.lang === 'en') { le.classList.add('on'); lk.classList.remove('on'); }
      else { lk.classList.add('on'); le.classList.remove('on'); }
      if (le.setAttribute) { lk.setAttribute('aria-pressed', S.lang === 'en' ? 'false' : 'true'); le.setAttribute('aria-pressed', S.lang === 'en' ? 'true' : 'false'); }
    }
    if ($('screenHome') && !$('screenHome').hidden) setHeader(t('appTitle'), t('appSub'));
    var ml = $('manualLink');
    if (ml) {
      ml.textContent = t('manual');
      ml.href = S.lang === 'en' ? 'manual/en.html' : 'manual/ko.html';
    }
    var ib = $('installBtn');
    if (ib) ib.textContent = t('offlineInstall');
    renderOnlineState();
  }

  function setLang(v) {
    var next = v === 'en' ? 'en' : 'ko';
    if (S.lang === next) return;
    S.lang = next;
    saveLang(next);
    syncUrlLang(next);
    applyStatic();
    rerender();
  }

  function rerender() {
    applyStatic();
    if ($('screenBible') && !$('screenBible').hidden) { bibleDetectNow(); return; }
    if ($('screenEpub') && !$('screenEpub').hidden) { if (S.epub.book) renderEpubScreen(); return; }
    if ($('screenPdfTools') && !$('screenPdfTools').hidden) { if (S.upload.pdf) renderPdfToolsScreen(); return; }
    if (!S.manifest) return;
    if (!$('screenChapters').hidden && S.chapters && S.chapters.length) {
      var s0 = S.start, e0 = S.end;
      renderChapters(bookName(), S.bookMeta, S.chapters);
      S.start = Math.min(s0, S.chapters.length - 1);
      S.end = Math.min(Math.max(e0, S.start), S.chapters.length - 1);
      $('startCh').value = String(S.start);
      $('endCh').value = String(S.end);
      updateHint();
      $('preview').hidden = true;
      return;
    }
    if (!$('screenBooks').hidden) {
      if (S.source === 'upload' && S.upload.index) renderUploadBooks(S.upload.index);
      else if (S.commentary) renderBooks(cName(S.commentary) + t('chooseBook'), cNote(S.commentary), S.commentary.books);
      return;
    }
    setHeader(t('appTitle'), t('appSub'));
    renderHome();
  }

  /* --------------------------------------------------------- 주석 이름 */
  function cName(c) {
    if (!c) return '';
    if (S.lang === 'en') {
      var e = CE.commentaryEn(c.id);
      if (e) return e.name;
    }
    return c.name;
  }
  function cFull(c) {
    if (!c) return '';
    if (S.lang === 'en') {
      var e = CE.commentaryEn(c.id);
      if (e) return e.full;
    }
    return c.full;
  }
  function cNote(c) {
    if (!c) return '';
    if (S.lang === 'en') {
      var e = CE.commentaryEn(c.id);
      if (e) return e.note;
    }
    return c.note || '';
  }
  function cShort(c) {
    if (S.lang === 'en' && c) {
      var e = CE.commentaryEn(c.id);
      if (e && e.short) return e.short;
    }
    return c ? c.name.replace(/\s*주석.*$/, '') : 'Commentary';
  }
  function cSource(c) {
    if (S.lang === 'en' && c) {
      var e = CE.commentaryEn(c.id);
      if (e) return e.source;
    }
    return c ? (c.source || '') : '';
  }

  /* ------------------------------------------------------------- 첫 화면 */
  function renderHome() {
    var list = $('commentaryList');
    list.innerHTML = '';
    S.manifest.commentaries.forEach(function (c) {
      var btn = el('button', 'card');
      btn.type = 'button';
      btn.appendChild(el('span', 'card-kicker', (S.lang === 'en' ? 'English' : c.lang) + ' · ' + t('booksCount', { n: c.books.length })));
      btn.appendChild(el('span', 'card-name', cName(c)));
      btn.appendChild(el('span', 'card-meta', cFull(c)));
      var badges = el('div', 'card-badges');
      badges.appendChild(el('em', 'badge', t('booksCount', { n: c.books.length })));
      if (c.id === 'calvin') badges.appendChild(el('em', 'badge', t('badgeCalvin')));
      if (c.id === 'kd') badges.appendChild(el('em', 'badge', t('badgeKd')));
      if (c.id === 'mh') badges.appendChild(el('em', 'badge', t('badgeMh')));
      btn.appendChild(badges);
      btn.addEventListener('click', function () { openCommentary(c); });
      list.appendChild(btn);
    });
    renderSavedIndexes();
    renderOffline();
  }

  function renderSavedIndexes() {
    var box = $('savedIndexes');
    box.innerHTML = '';
    idbAll().then(function (rows) {
      if (!rows.length) return;
      rows.sort(function (a, b) { return (b.indexedAt || 0) - (a.indexedAt || 0); }).forEach(function (r) {
        var item = el('div', 'saved-item');
        var info = el('div');
        info.appendChild(el('b', null, r.name));
        var chc = (r.books || []).reduce(function (a, b) { return a + b.chapters.length; }, 0);
        info.appendChild(el('span', null, t('savedMeta', {
          books: (r.books || []).length,
          chapters: chc,
          size: fmtBytes(r.size),
          date: r.indexedAt ? new Date(r.indexedAt).toLocaleDateString(S.lang === 'en' ? 'en-US' : 'ko-KR') : ''
        })));
        item.appendChild(info);
        var open = el('button', null, t('open'));
        open.addEventListener('click', function () { reopenSaved(r); });
        item.appendChild(open);
        var del = el('button', 'del', t('remove'));
        del.addEventListener('click', function () {
          idbDel(r.key).then(function () { renderSavedIndexes(); toast(t('toastRemoved')); });
        });
        item.appendChild(del);
        box.appendChild(item);
      });
    });
  }

  /* ------------------------------------------------------------ 책 목록 */
  function openCommentary(c) {
    S.commentary = c;
    S.source = 'builtin';
    S.upload = { file: null, pdf: null, index: null, key: null, front: null };
    var byId = {};
    c.books.forEach(function (b) { byId[b.id] = b; });
    S.bookMap = byId;
    renderBooks(cName(c) + t('chooseBook'), cNote(c), c.books);
    show('books');
  }

  function renderBooks(title, note, books) {
    setHeader(title, note);
    var info = $('bookInfo');
    info.innerHTML = '';
    info.appendChild(el('h2', title.split(' — ')[0]));
    if (note) info.appendChild(el('p', null, note));

    var byId = {};
    (books || []).forEach(function (b) { byId[b.id] = b; });
    S.bookMap = byId;

    var ot = $('testamentOT'), nt = $('testamentNT');
    ot.innerHTML = ''; nt.innerHTML = '';
    ot.appendChild(el('h3', null, t('ot')));
    nt.appendChild(el('h3', null, t('nt')));
    var got = el('div', 'bookgrid'), gnt = el('div', 'bookgrid');
    ot.appendChild(got); nt.appendChild(gnt);

    CE.BIBLE.forEach(function (b) {
      var meta = byId[b[0]];
      var btn = el('button', 'bookbtn');
      btn.type = 'button';
      btn.appendChild(document.createTextNode(S.lang === 'en' ? b[2] : b[1]));
      var small = el('small');
      if (meta) {
        small.textContent = t('chCount', { n: meta.nums.length });
        if (meta.source) small.textContent += ' · ' + t('harmony');
        btn.addEventListener('click', function () { openBook(b[0], meta); });
        if (meta.source) btn.classList.add('harmony');
        var dot = el('span', 'dot');
        btn.appendChild(dot);
      } else {
        small.textContent = t('noBook');
        btn.disabled = true;
      }
      btn.appendChild(small);
      (b[5] === 'ot' ? got : gnt).appendChild(btn);
    });
  }

  /* 업로드 PDF 의 책 이름 — 직접 나눈 페이지 범위·일반 책 구분은 언어별 이름을 쓴다 */
  function uploadBookName(b) {
    if (b && b.id === '_custom') return t('pdfCustomSections');
    if (b && b.id && String(b.id).charAt(0) === '_') return t('pdfDetectedSections');
    return (b && b.name) || t('uploadedPdf');
  }

  /* 업로드 PDF 의 책 목록 (성경 순서로 아는 책 먼저, 나머지는 뒤에) */
  function renderUploadBooks(index) {
    var idxName = S.lang === 'en' && CE.hasKorean(index.name) ? t('uploadedPdf') : index.name;
    var total = index.books.reduce(function (a, b) { return a + b.chapters.length; }, 0);
    setHeader(idxName + t('chooseBook'), t('uploadIndexed', { n: index.books.length }));
    var info = $('bookInfo');
    info.innerHTML = '';
    info.appendChild(el('h2', idxName));
    info.appendChild(el('p', null, t('foundChapters', { n: total })));
    if (S.upload.pdf && S.upload.file) {
      var splitBtn = el('button', 'linkbtn', t('pdfManualGo'));
      splitBtn.type = 'button';
      splitBtn.id = 'pdfManualGo';
      splitBtn.addEventListener('click', function () {
        openPdfTools(S.upload.file, S.upload.pdf, S.upload.stats || null, 'manual');
      });
      info.appendChild(splitBtn);
    }
    var known = [], unknown = [];
    index.books.forEach(function (b) { (CE.BOOK_BY_ID[b.id] ? known : unknown).push(b); });
    known.sort(function (a, b) { return CE.ORDER[a.id] - CE.ORDER[b.id]; });

    var ot = $('testamentOT'), nt = $('testamentNT');
    ot.innerHTML = ''; nt.innerHTML = '';
    ot.appendChild(el('h3', null, t('otShort')));
    nt.appendChild(el('h3', null, t('ntShort')));
    var got = el('div', 'bookgrid'), gnt = el('div', 'bookgrid');
    ot.appendChild(got); nt.appendChild(gnt);

    known.forEach(function (b) {
      var btn = el('button', 'bookbtn');
      btn.type = 'button';
      btn.appendChild(document.createTextNode(S.lang === 'en' ? CE.BOOK_BY_ID[b.id][2] : CE.BOOK_BY_ID[b.id][1]));
      var small = el('small', null, t('chCount', { n: b.chapters.length }));
      btn.appendChild(small);
      btn.addEventListener('click', function () { openUploadBook(b); });
      var isOt = CE.BOOK_BY_ID[b.id][5] === 'ot';
      (isOt ? got : gnt).appendChild(btn);
    });

    if (unknown.length) {
      ot.appendChild(el('h3', null, t('other')));
      var gx = el('div', 'bookgrid');
      unknown.forEach(function (b) {
        var btn = el('button', 'bookbtn');
        btn.type = 'button';
        btn.appendChild(document.createTextNode(uploadBookName(b)));
        btn.appendChild(el('small', null, t('itemsCount', { n: b.chapters.length })));
        btn.addEventListener('click', function () { openUploadBook(b); });
        gx.appendChild(btn);
      });
      ot.appendChild(gx);
    }
    show('books');
  }

  /* ------------------------------------------------------------ 장 선택 */
  function openBook(bookId, meta) {
    S.bookId = bookId;
    S.bookMeta = meta;
    S.source = 'builtin';
    busy(true, t('busyLoad'));
    loadBook(S.commentary.id, bookId).then(function (obj) {
      busy(false);
      var chapters = obj.chapters.map(function (c) { return { n: c.n, label: c.label, text: c.text }; });
      S.chapters = chapters;
      renderChapters(bookName(), meta, chapters);
      show('chapters');
    }).catch(function (e) {
      busy(false);
      toast(!navigator.onLine ? t('offlineOffBook') : t('toastLoadFail', { msg: e.message }), 4000);
    });
  }

  function openUploadBook(b) {
    S.bookId = b.id;
    S.bookMeta = b;
    S.source = 'upload';
    S.chapters = b.chapters.map(function (c) { return { n: c.n, label: c.label, start: c.start, end: c.end, custom: c.custom }; });
    renderChapters(bookName(), { source: null }, S.chapters);
    show('chapters');
  }

  function loadBook(cid, bookId) {
    var key = cid + '/' + bookId;
    if (S.cache[key]) return Promise.resolve(S.cache[key]);
    var meta = S.bookMap[bookId];
    return fetch(meta.file).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (obj) {
      S.cache[key] = obj;
      return obj;
    });
  }

  function renderChapters(bookNameText, meta, chapters) {
    var cur = S.commentary ? cName(S.commentary) : t('uploadedPdf');
    var pv = $('preview');
    if (pv) { pv.hidden = true; pv.innerHTML = ''; }
    setHeader(bookNameText, cur + ' · ' + t('chCount', { n: chapters.length }));
    var head = $('chapterHead');
    head.innerHTML = '';
    head.appendChild(el('h2', null, bookNameText));
    if (meta && meta.source) {
      head.appendChild(el('span', 'src',
        S.lang === 'en' ? meta.source : (meta.source === 'Harmony of the Law' ? t('harmonyLaw') : t('harmonyGospel'))));
    }

    var sc = $('startCh'), ec = $('endCh');
    sc.innerHTML = ''; ec.innerHTML = '';
    chapters.forEach(function (c, i) {
      var label = chapterLabel(c);
      sc.appendChild(new Option(label, String(i)));
      ec.appendChild(new Option(label, String(i)));
    });
    S.start = 0;
    S.end = chapters.length - 1;
    sc.value = '0';
    ec.value = String(chapters.length - 1);
    sc.onchange = function () { S.start = +sc.value; if (S.end < S.start) { S.end = S.start; ec.value = String(S.start); } updateHint(); };
    ec.onchange = function () { S.end = +ec.value; if (S.end < S.start) { S.start = S.end; sc.value = String(S.end); } updateHint(); };

    var q = $('quickBtns');
    q.innerHTML = '';
    [[t('quickAll'), 0, chapters.length - 1], [t('quickFirst1'), 0, 0], [t('quickFirst5'), 0, Math.min(4, chapters.length - 1)]]
      .forEach(function (spec) {
        if (spec[2] > chapters.length - 1) return;
        var b = el('button', null, spec[0]);
        b.type = 'button';
        b.onclick = function () {
          S.start = spec[1]; S.end = spec[2];
          sc.value = String(S.start); ec.value = String(S.end);
          updateHint();
        };
        q.appendChild(b);
      });
    updateHint();
  }

  function chapterLabel(c) {
    if (c.custom && c.label) return c.label;
    if (c.n === 0) return t('intro');
    if (S.lang === 'en') {
      if (c.label && /^(chapter|chap\.?)\s*\d/i.test(c.label)) return t('chLabel', { n: c.n });
      if (c.label && !CE.hasKorean(c.label) && c.label.length < 46 && /[A-Za-z]/.test(c.label)) return c.label;
      return t('chLabel', { n: c.n });
    }
    /* "CHAPTER 2 40 Chapter 2" 처럼 목차 줄이 붙어 온 이름은 장 번호만 쓴다 */
    if (c.label && /^(chapter|chap\.?)\s*\d/i.test(c.label)) return c.n ? c.n + '장' : '서론';
    if (c.label && !/[가-힣]/.test(c.label) && c.label.indexOf(' ') > 0 && c.label.length < 46) return c.label;
    return (c.n ? c.n + '장' : '서론');
  }

  /* ------------------------------------------------------------- 내보내기 */
  function selectedChapters() {
    return S.chapters.slice(S.start, S.end + 1);
  }

  function bookName() {
    if (S.source === 'upload') {
      var b = S.bookMeta || {};
      if (S.lang === 'en' && CE.BOOK_BY_ID[b.id]) return CE.BOOK_BY_ID[b.id][2];
      if (b.id === '_custom') return t('pdfCustomSections');
      if (b.id && String(b.id).charAt(0) === '_') return t('pdfDetectedSections');
      return b.name || t('uploadedPdf');
    }
    if (S.source === 'epub') {
      return (S.epub.book && S.epub.book.meta && S.epub.book.meta.title) || t('epubNoTitle');
    }
    return S.lang === 'en' ? CE.BOOK_BY_ID[S.bookId][2] : CE.BOOK_BY_ID[S.bookId][1];
  }

  function metaObj(rangeTextValue) {
    var cname = S.commentary ? cName(S.commentary) : t('pdfCommentary');
    var cfull = S.commentary ? cFull(S.commentary) : '';
    var fname = S.upload.file ? S.upload.file.name : t('uploadedPdf');
    if (S.lang === 'en' && CE.hasKorean(fname)) fname = t('uploadedPdf');
    var src;
    if (S.commentary) src = cSource(S.commentary);
    else src = fname + (S.upload.pdf ? ' · ' + S.upload.pdf.numPages + (S.lang === 'en' ? ' pages' : '쪽') : '');
    return {
      lang: S.lang,
      title: cname + ' — ' + rangeTextValue,
      subtitle: rangeTextValue,
      commentary: cfull ? cname + ' (' + cfull + ')' : cname,
      book: rangeTextValue,
      source: src,
      created: todayStr(),
      cover: coverFor(rangeTextValue)
    };
  }

  /* ------------------------------------------------------- 표지·저작권(앞장) */
  function coverChecked() {
    var box = $('coverChk');
    return box ? !!box.checked : true;
  }

  function coverFor(rangeTextValue) {
    if (!coverChecked()) return null;
    if (S.source === 'builtin' && S.commentary) {
      var base = S.commentary.cover || {};
      var vol = (S.bookMeta && S.bookMeta.volume) || null;
      var en = S.lang === 'en' ? CE.commentaryEn(S.commentary.id) : null;
      var ben = en ? en.cover : null;
      var rights = (vol && vol.rights) || base.rights;
      if (en && CE.hasKorean(rights)) rights = ben.rights;
      var cv = {
        lang: S.lang,
        title: (vol && vol.title) || (ben && ben.title) || base.title || cFull(S.commentary) || cName(S.commentary),
        subtitle: rangeTextValue + ' · ' + cName(S.commentary),
        author: (ben && ben.author) || base.author,
        publisher: (ben && ben.publisher) || base.publisher,
        edition: (ben && ben.edition) || base.edition,
        firstPublished: (vol && vol.firstPublished) || base.firstPublished,
        publicationHistory: (vol && vol.publicationHistory) || base.publicationHistory,
        printBasis: (vol && vol.printBasis) || base.printBasis,
        source: (vol && vol.codes && vol.codes.length) ?
          ((ben ? ben.source : base.source) || '') + ' · ' + vol.codes.join(', ') : ((ben && ben.source) || base.source),
        url: (vol && vol.url) || (ben && ben.url) || base.url,
        rights: rights,
        terms: (ben && ben.terms) || base.terms,
        note: (ben && ben.note) || base.note,
        range: rangeTextValue,
        created: todayStr()
      };
      return cv;
    }
    /* 직접 올린 PDF — 원본 앞부분(표지·서지·저작권)을 그대로 함께 넣는다 */
    var front = S.upload.front || null;
    var fname = S.upload.file ? S.upload.file.name : t('pdfCommentary');
    var frontTitle = front && front.title && !(S.lang === 'en' && CE.hasKorean(front.title)) ? front.title : null;
    if (!frontTitle && S.lang === 'en') frontTitle = CE.BOOK_BY_ID[S.bookId] ? bookName() + ' — Commentary' : null;
    var cv2 = {
      lang: S.lang,
      title: frontTitle || (S.lang === 'en' ? null : fname.replace(/\.pdf$/i, '')),
      subtitle: rangeTextValue + ' · ' + (S.lang === 'en' ? t('uploadedNote') : '직접 올린 PDF'),
      author: front && front.author,
      publisher: front && front.publisher,
      source: S.lang === 'en' ?
        t('uploadedNote') + (S.upload.pdf ? ' · ' + S.upload.pdf.numPages + ' pages' : '') :
        fname + (S.upload.pdf ? ' · ' + S.upload.pdf.numPages + '쪽' : ''),
      rights: front && front.rights,
      note: front && front.text ? t('frontNoteRead') : t('frontNoteNone'),
      range: rangeTextValue,
      created: todayStr(),
      front: front && front.text,
      frontPages: front && front.pages
    };
    if (!cv2.title) cv2.title = S.lang === 'en' ? t('uploadedNote') : fname.replace(/\.pdf$/i, '');
    return cv2;
  }

  function rangeText() {
    var sel = selectedChapters();
    if (!sel.length) return bookName();
    var allCustom = sel.every(function (c) { return c.custom && c.label; });
    if (allCustom) {
      if (sel.length === 1) return sel[0].label;
      return t('pdfRangeMulti', { first: sel[0].label, n: sel.length - 1 });
    }
    var nums = sel.map(function (c) { return c.n; });
    var name = bookName();
    if (sel.length === 1) {
      if (sel[0].n === 0) return name + ' ' + t('intro');
      return S.lang === 'en' ? name + ' ' + sel[0].n : name + ' ' + sel[0].n + '장';
    }
    var consecutive = true;
    for (var i = 1; i < nums.length; i++) if (nums[i] !== nums[i - 1] + 1) consecutive = false;
    if (consecutive) {
      if (nums[0] === 0) return name + ' ' + t('intro') + '–' + t('chLabel', { n: nums[nums.length - 1] });
      return S.lang === 'en' ?
        name + ' ' + nums[0] + '–' + nums[nums.length - 1] :
        name + ' ' + nums[0] + '-' + nums[nums.length - 1] + '장';
    }
    return S.lang === 'en' ?
      name + ' ' + nums.join(', ') :
      name + ' ' + nums[0] + '장 외 ' + (nums.length - 1) + '장';
  }

  /* 영어 파일 이름: Calvin_Philippians_Ch1-4.docx / Keil-Delitzsch_Genesis_Ch1-3.md */
  function bookFilePart() {
    return CE.safeName(bookName()).replace(/\s+/g, '_');
  }

  function chapterChunk(nums) {
    if (!nums.length) return 'Ch1';
    var hasIntro = nums[0] === 0;
    var real = hasIntro ? nums.slice(1) : nums;
    if (!real.length) return 'Introduction';
    var consecutive = true;
    for (var i = 1; i < real.length; i++) if (real[i] !== real[i - 1] + 1) consecutive = false;
    var body;
    if (real.length === 1) body = 'Ch' + real[0];
    else if (consecutive) body = 'Ch' + real[0] + '-' + real[real.length - 1];
    else body = real.map(function (n) { return 'Ch' + n; }).join('-');
    return hasIntro ? 'Introduction-' + body : body;
  }

  function customRangePart() {
    var sel = selectedChapters();
    if (!sel.length) return 'Pages';
    return (S.lang === 'en' ? 'Pages_' : '페이지_') + sel[0].start + '-' + sel[sel.length - 1].end;
  }

  function fileName(ext) {
    var selNow = selectedChapters();
    if (S.source === 'upload' && selNow.length && selNow[0].custom) {
      var preC = S.lang === 'en' ? 'PDF_Commentary' : 'PDF주석';
      return CE.safeName(preC + '_' + customRangePart()) + '.' + ext;
    }
    if (S.lang === 'en') {
      var prefix = (S.source === 'upload' ? 'Commentary' : cShort(S.commentary)).replace(/\s+/g, '_');
      return CE.safeName(prefix + '_' + bookFilePart() + '_' + chapterChunk(selectedChapters().map(function (c) { return c.n; }))) + '.' + ext;
    }
    var cname = S.commentary ? S.commentary.name.replace(/\s*주석.*$/, '') : 'PDF주석';
    var base = CE.safeName(cname + ' ' + rangeText());
    return base + '.' + ext;
  }

  function updateHint() {
    var ext = S.format === 'md' ? 'md' : S.format;
    var n = selectedChapters().length;
    if (S.mode === 'each') {
      $('fileNameHint').textContent = t('zipHint', { n: n, name: fileName('zip') });
    } else {
      $('fileNameHint').textContent = t('fileHint', { name: fileName(ext), n: n });
    }
  }

  /* 내장 데이터는 이미 텍스트가 있고, 업로드 PDF 는 이때 페이지를 읽는다 */
  function collectChapters() {
    var sel = selectedChapters();
    if (S.source === 'builtin') {
      return Promise.resolve(sel.map(function (c) {
        return {
          heading: bookName() + ' ' + (c.n === 0 ? t('intro') : t('chLabel', { n: c.n })),
          n: c.n,
          text: c.text || ''
        };
      }));
    }
    busy(true, t('busyRead', { done: 0, total: sel.length }));
    var out = [];
    var chain = Promise.resolve();
    sel.forEach(function (c, i) {
      chain = chain.then(function () {
        busy(true, t('busyRead', { done: i + 1, total: sel.length }));
        return extractPages(c.start, c.end).then(function (text) {
          var heading;
          if (c.custom && c.label) heading = c.label;
          else if (c.n === 0 || !c.n) heading = c.label || (bookName() + ' ' + t('intro'));
          else heading = bookName() + ' ' + t('chLabel', { n: c.n });
          out.push({ heading: heading, n: c.n, text: text });
        });
      });
    });
    return chain.then(function () { busy(false); return out; });
  }

  function toBlocks(list) {
    return list.map(function (c) {
      return { heading: c.heading, n: c.n, blocks: CE.parseBlocks(c.text) };
    });
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1500);
  }

  function doDownload() {
    var sel = selectedChapters();
    if (!sel.length) { toast(t('toastPickChapters')); return; }
    busy(true, t('busyDoc'));
    collectChapters().then(function (list) {
      var chs = toBlocks(list);
      var meta = metaObj(rangeText());
      if (S.mode === 'each') {
        var files = [];
        chs.forEach(function (ch) {
          var m = metaObj(ch.heading);
          var base = fileBase(ch);
          if (S.format === 'md') {
            files.push({ name: CE.safeName(base + '.md'), data: CE.chapterMarkdown(m, ch) });
          } else if (S.format === 'doc') {
            files.push({ name: CE.safeName(base + '.doc'), data: '\ufeff' + CE.renderDocHtml(m, [ch]) });
          } else {
            files.push({ name: CE.safeName(base + '.docx'), data: CE.renderDocx(m, [ch]) });
          }
        });
        var bytes = CE.zipFiles(files);
        download(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }), fileName('zip'));
        busy(false);
        toast(t('toastZip', { n: sel.length }));
        return;
      }
      if (S.format === 'md') {
        var md = CE.renderMarkdown(meta, chs);
        download(new Blob([md], { type: 'text/markdown;charset=utf-8' }), fileName('md'));
      } else if (S.format === 'doc') {
        var html = '\ufeff' + CE.renderDocHtml(meta, chs);
        download(new Blob([html], { type: 'application/msword;charset=utf-8' }), fileName('doc'));
      } else {
        var bytes2 = CE.renderDocx(meta, chs);
        download(new Blob([new Uint8Array(bytes2)], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        }), fileName('docx'));
      }
      busy(false);
      toast(t('toastSaved'), 3200);
    }).catch(function (e) {
      busy(false);
      toast(t('toastMakeFail', { msg: e.message }), 4000);
    });
  }

  function fileBase(ch) {
    if (ch && ch.custom && ch.label) return (S.lang === 'en' ? 'PDF ' : 'PDF주석 ') + ch.label;
    if (S.lang === 'en') {
      var prefix = (S.source === 'upload' ? 'Commentary' : cShort(S.commentary)).replace(/\s+/g, '_');
      var chunk = (!ch || ch.n === 0 || !ch.n) ? 'Introduction' : 'Ch' + ch.n;
      return prefix + '_' + bookFilePart() + '_' + chunk;
    }
    var cname = S.commentary ? S.commentary.name.replace(/\s*주석.*$/, '') : 'PDF주석';
    return cname + ' ' + ch.heading;
  }

  function doCopy() {
    busy(true, t('busyCopy'));
    collectChapters().then(function (list) {
      busy(false);
      var md = CE.renderMarkdown(metaObj(rangeText()), toBlocks(list));
      var done = function () { toast(t('toastCopied')); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(md).then(done).catch(fallback);
      } else fallback();
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = md;
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { toast(t('toastCopyBlocked')); }
        document.body.removeChild(ta);
      }
    }).catch(function (e) { busy(false); toast(t('toastCopyFail', { msg: e.message })); });
  }

  function doPreview() {
    var box = $('preview');
    if (!box.hidden) { box.hidden = true; return; }
    busy(true, t('busyPreview'));
    collectChapters().then(function (list) {
      busy(false);
      var md = CE.renderMarkdown(metaObj(rangeText()), toBlocks(list));
      var cut = md.length > 12000 ? md.slice(0, 12000) + '\n\n' + t('previewCut') : md;
      box.innerHTML = '';
      box.appendChild(el('h3', null, t('previewHead', { n: md.length.toLocaleString(S.lang === 'en' ? 'en-US' : 'ko-KR') })));
      box.appendChild(document.createTextNode(cut));
      box.hidden = false;
    }).catch(function (e) { busy(false); toast(t('toastPreviewFail', { msg: e.message })); });
  }

  /* ------------------------------------------------------- 업로드한 PDF */
  function loadPdf(file) {
    if (typeof pdfjsLib === 'undefined') return Promise.reject(new Error(t('toastPdfEngine')));
    return file.arrayBuffer().then(function (buf) {
      return pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
    });
  }

  function outlineToToc(pdf, onProgress) {
    return pdf.getOutline().then(function (outline) {
      if (!outline || !outline.length) return null;
      var toc = [];
      var i = 0;
      function walk(items, level) {
        var chain = Promise.resolve();
        items.forEach(function (it) {
          chain = chain.then(function () {
            var dest = it.dest;
            var p = Promise.resolve(dest);
            if (typeof dest === 'string') p = pdf.getDestination(dest);
            return p.then(function (d) {
              if (Array.isArray(d) && d.length) {
                var ref = d[0];
                if (ref && typeof ref === 'object') {
                  return pdf.getPageIndex(ref).then(function (idx) { return idx + 1; });
                }
                if (typeof ref === 'number') return ref + 1;
              }
              return 0;
            }).catch(function () { return 0; }).then(function (page) {
              toc.push([level, it.title || '', page]);
              i++;
              if (onProgress && i % 150 === 0) onProgress(i);
              if (it.items && it.items.length) return walk(it.items, level + 1);
            });
          });
        });
        return chain;
      }
      return walk(outline, 1).then(function () { return toc; });
    });
  }

  /* 목차가 없을 때: 본문 전체 페이지에서 장 제목을 찾고, 스캔(이미지) PDF인지도 살핀다.
     반환: { books, stats } — stats: { pages, textPages, chars, scanned } */
  function textIndex(pdf, onProgress) {
    var total = pdf.numPages;
    var pages = [];
    var stats = { pages: total, textPages: 0, chars: 0, scanned: false };
    var chain = Promise.resolve();
    function tick(p) {
      if (onProgress && (p === 1 || p % 10 === 0 || p === total)) onProgress(p, total);
    }
    for (var p = 1; p <= total; p++) {
      (function (p) {
        chain = chain.then(function () {
          return pdf.getPage(p).then(function (page) {
            return page.getTextContent().then(function (tc) {
              var lines = CE.itemsToLines(tc.items);
              var text = CE.itemsToText(tc.items);
              var nChars = text.replace(/\s+/g, '').length;
              if (nChars > 0) { stats.textPages++; stats.chars += nChars; }
              /* 앞부분의 목차 페이지는 장 표제가 아니라 차례라서 인덱스에서 뺀다 */
              if (!(p <= 40 && isTocLikeText(lines.slice(0, 2000)))) {
                pages.push({ page: p, text: lines.slice(0, 5000) });
              }
              tick(p);
            });
          }).catch(function () { tick(p); });
        });
      })(p);
    }
    return chain.then(function () {
      tick(total);
      /* 쪽당 글자가 거의 없으면 스캔/이미지 PDF로 본다 */
      stats.scanned = total > 0 && (stats.textPages / total < 0.1 || (stats.chars / total) < 15);
      return { books: CE.indexFromText(pages), stats: stats };
    });
  }

  /* ------------------------------------------- 업로드 PDF 의 표지·저작권 앞부분 */
  function isTocLikeText(text) {
    if (/^\s*(table of )?contents\b/i.test(text)) return true;
    var lines = String(text).split('\n').filter(function (l) { return l.trim(); });
    if (lines.length < 8) return false;
    var numbered = lines.filter(function (l) { return /[\d.]\s*\d*$/.test(l); }).length;
    return numbered / lines.length > 0.45;
  }

  function hasBiblioWords(text) {
    return /(copyright|©|all rights reserved|public domain|isbn|printed in|publisher|author\(s\)|christian classics|ccel|about this book|title page)/i.test(text);
  }

  /* 앞부분에서 책 제목·저자·출판사·저작권 문장을 추정한다(빠지면 원문만 들어간다) */
  function detectBiblio(text) {
    var lines = String(text || '').split('\n').map(function (l) { return l.replace(/\s+$/, ''); });
    var flat = String(text || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    var out = { title: '', author: '', publisher: '', rights: '' };
    var LABEL = /^(author|title|publisher|subject|description|url|rights|source|contents|table of|how to)/i;
    /* 제목: 첫 줄부터 라벨이 나오기 전까지 이어 붙인다 */
    var i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    if (i < lines.length) {
      var title = lines[i].trim(), j = i + 1;
      while (j < lines.length && j < i + 3) {
        var nx = lines[j].trim();
        if (!nx || LABEL.test(nx) || title.length > 110 || /[:：]$/.test(title)) break;
        if (nx.length > 70) break;
        title += ' ' + nx;
        j++;
      }
      out.title = title.replace(/\s+/g, ' ');
    }
    for (var k = 0; k < lines.length; k++) {
      var l = lines[k].trim();
      if (!l) continue;
      var clean = l.replace(/^(?:author\(s\)|authors?|written by|by|publisher|published by|title) *: */i, '');
      if (!out.author && (/(^|[\s(])\d{4}\s*[-–~]\s*\d{4}/.test(clean) ||
          (/^[A-Z][A-Za-z.\-']+\s+[A-Z][A-Za-z.\-']+$/.test(clean) && /Keil|Delitzsch|Henry|Calvin/.test(clean)))) {
        out.author = clean;
      }
    }
    if (!out.publisher) {
      for (var q = 0; q < lines.length; q++) {
        var ln2 = lines[q].trim();
        if (!ln2 || ln2.length > 90 || /copyright/i.test(ln2)) continue;
        if (/(Grand Rapids|Etc\. Lib|Christian Classics Ethereal)/.test(ln2) ||
            /(Press|Publishing|Publishers)/.test(ln2)) {
          out.publisher = ln2.replace(/^(?:publisher|published by)\s*:\s*/i, '');
          break;
        }
      }
    }
    var rm = flat.match(/(this [^.\n]{0,90}?copyrighted [^.\n]{0,200}\.)/i) ||
             flat.match(/(copyright\s*(?:©|\(c\))?\s*[^.\n]{0,120})/i);
    if (rm) out.rights = rm[1].replace(/\s+/g, ' ').trim();
    return out;
  }


  function readFrontMatter(pdf, firstBodyPage) {
    var limit = Math.min(pdf.numPages, 8);
    var body = firstBodyPage && firstBodyPage > 0 ? firstBodyPage : 1;
    var pages = [];
    var chain = Promise.resolve();
    for (var p = 1; p <= limit; p++) {
      (function (p) {
        chain = chain.then(function () {
          return pdf.getPage(p).then(function (pg) {
            return pg.getTextContent().then(function (tc) {
              var text = CE.itemsToLines(tc.items).replace(/\s+$/, '');
              if (text.trim()) pages.push({ page: p, text: text });
            });
          }).catch(function () {});
        });
      })(p);
    }
    return chain.then(function () {
      var keep = pages.filter(function (x) {
        var toc = isTocLikeText(x.text);
        var bib = hasBiblioWords(x.text);
        if (x.page >= body && !(x.page <= 3 && bib)) return false;
        if (toc && !bib) return false;
        if (x.page <= 3) return true;
        return bib;
      });
      if (!keep.length && pages.length && body > 1) keep = [pages[0]];
      keep = keep.slice(0, 4);
      var text = keep.map(function (x) { return x.text; }).join('\n\n');
      var meta = detectBiblio(text);
      meta.text = text;
      meta.pages = keep.length ? (keep[0].page + (keep.length > 1 ? '–' + keep[keep.length - 1].page : '') + (S.lang === 'en' ? ' pp.' : '쪽')) : '';
      return meta;
    });
  }

  function firstChapterPage(books) {
    var best = 0;
    (books || []).forEach(function (b) {
      (b.chapters || []).forEach(function (c) {
        if (c.start && (!best || c.start < best)) best = c.start;
      });
    });
    return best || 1;
  }

  function fileKind(file) {
    var name = (file && file.name) || '';
    var type = (file && file.type) || '';
    if (/\.epub$/i.test(name) || type === 'application/epub+zip') return 'epub';
    if (/\.pdf$/i.test(name) || type === 'application/pdf') return 'pdf';
    return '';
  }

  function handleFile(file) {
    if (!file) return;
    var kindFile = fileKind(file);
    if (!kindFile) { toast(t('toastPdfOnly')); return; }
    if (kindFile === 'epub') { handleEpubFile(file); return; }

    S.source = 'upload';
    S.commentary = null;
    S.epub = { file: null, book: null, selected: null };
    S.upload = { file: null, pdf: null, index: null, key: null, front: null, ocr: {}, stats: null };
    if (file.size > 90 * 1024 * 1024) {
      toast(t('toastBigFile', { size: fmtBytes(file.size) }), 3500);
    }
    busy(true, t('busyPdf'));
    var kind = 'outline';
    var stats = null;
    loadPdf(file).then(function (pdf) {
      S.upload.file = file;
      S.upload.pdf = pdf;
      busy(true, t('busyOutline'));
      return outlineToToc(pdf, function (n) { busy(true, t('busyOutlineN', { n: n })); }).then(function (toc) {
        var books = null;
        if (toc && toc.length) books = CE.indexFromOutline(toc);
        if (!books || !books.length) {
          kind = 'text';
          busy(true, t('busyScan'));
          return textIndex(pdf, function (p, total) { busy(true, t('busyScanPage', { page: p, total: total })); })
            .then(function (res) { stats = res.stats; S.upload.stats = res.stats; return res.books; });
        }
        return books;
      }).then(function (books) {
        busy(false);
        if (!books || !books.length) {
          /* 목차도 본문 장 표제도 없음 — 막히지 않게 페이지 범위/OCR 화면으로 */
          openPdfTools(file, pdf, stats, (stats && stats.scanned) ? 'scanned' : 'noindex');
          return;
        }
        var rec = {
          key: file.name + '|' + file.size + '|' + file.lastModified,
          name: file.name,
          size: file.size,
          lastModified: file.lastModified,
          pages: pdf.numPages,
          indexedAt: Date.now(),
          kind: kind,
          books: books
        };
        S.upload.index = rec;
        S.upload.key = rec.key;
        busy(true, t('busyFront'));
        return readFrontMatter(pdf, firstChapterPage(books)).then(function (front) {
          rec.front = front;
          S.upload.front = front;
          busy(false);
          idbPut(rec);
          renderSavedIndexes();
          renderUploadBooks(rec);
        });
      });
    }).catch(function (e) {
      busy(false);
      toast(t('toastPdfFail', { msg: e && e.message ? e.message : e }), 4500);
    });
  }

  function reopenSaved(rec) {
    var inp = $('fileInput');
    inp.value = '';
    toast(t('toastPickSame', { name: rec.name }), 4000);
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      if (f.name !== rec.name || f.size !== rec.size) {
        toast(t('toastOtherFile'), 4500);
        return;
      }
      busy(true, t('busyPdf'));
      loadPdf(f).then(function (pdf) {
        S.source = 'upload';
        S.commentary = null;
        S.upload = { file: f, pdf: pdf, index: rec, key: rec.key, front: rec.front || null, ocr: {}, stats: null };
        var shown = function () { busy(false); renderUploadBooks(rec); };
        if (rec.front) { shown(); return; }
        busy(true, t('busyFront'));
        readFrontMatter(pdf, firstChapterPage(rec.books)).then(function (front) {
          S.upload.front = front;
          rec.front = front;
          idbPut(rec);
          shown();
        }).catch(shown);
      }).catch(function (e) { busy(false); toast(t('toastPdfFail', { msg: e.message }), 4000); });
    };
    inp.click();
  }

  function extractPages(startPage, endPage) {
    var pdf = S.upload.pdf;
    if (!pdf) return Promise.reject(new Error(t('toastNoPdf')));
    var from = Math.max(1, startPage);
    var to = Math.min(pdf.numPages, Math.max(startPage, endPage));
    var out = [];
    var chain = Promise.resolve();
    for (var p = from; p <= to; p++) {
      (function (p) {
        chain = chain.then(function () {
          return pdf.getPage(p).then(function (page) {
            return page.getTextContent().then(function (tc) {
              var key = String(p);
              if (S.upload.ocr && Object.prototype.hasOwnProperty.call(S.upload.ocr, key) && S.upload.ocr[key]) {
                out.push(S.upload.ocr[key]);
              } else {
                out.push(CE.itemsToText(tc.items));
              }
            });
          });
        });
      })(p);
    }
    return chain.then(function () {
      return out.filter(function (txt) { return txt && txt.trim(); }).join('\n\n');
    });
  }

  /* ======================================================================
   * PDF 페이지 직접 나누기 · 스캔 PDF OCR (tesseract.js 온디맨드)
   * ==================================================================== */
  function openPdfTools(file, pdf, stats, reason) {
    S.source = 'upload';
    S.commentary = null;
    S.upload.file = file;
    S.upload.pdf = pdf;
    if (!S.upload.ocr) S.upload.ocr = {};
    S.upload.index = null;
    if (stats) S.upload.stats = stats;
    S.pdfTools = { stats: S.upload.stats || null, reason: reason || 'manual', lastOcrRange: '', busy: false };
    renderPdfToolsScreen();
    show('pdfTools');
  }

  /* "1-20, 21-40" / "1-20 21-40" / "5" → [[1,20],[21,40]] */
  function parsePageRanges(text, numPages) {
    var raw = String(text === null || text === undefined ? '' : text)
      .replace(/[~–—]/g, '-').replace(/\s*-\s*/g, '-').replace(/[;\n\r]+/g, ',').replace(/\s+/g, ' ');
    var parts = raw.replace(/^\s+|\s+$/g, '').split(/[\s,]+/).filter(function (s) { return s; });
    if (!parts.length) return { error: 'empty', ranges: [] };
    var ranges = [];
    for (var i = 0; i < parts.length; i++) {
      var m = /^(\d+)(?:-(\d+))?$/.exec(parts[i]);
      if (!m) return { error: 'format', ranges: [] };
      var a = parseInt(m[1], 10);
      var b = m[2] !== undefined ? parseInt(m[2], 10) : a;
      if (isNaN(a) || isNaN(b) || a < 1 || b < a || b > numPages) return { error: 'bounds', ranges: [] };
      ranges.push([a, b]);
    }
    return { error: '', ranges: ranges };
  }

  function splitEveryN(n, numPages) {
    var out = [];
    for (var p = 1; p <= numPages; p += n) out.push([p, Math.min(numPages, p + n - 1)]);
    return out;
  }

  function pagesOfRanges(ranges) {
    var out = [];
    (ranges || []).forEach(function (r) {
      for (var p = r[0]; p <= r[1]; p++) out.push(p);
    });
    return out;
  }

  function rangeLabelText(from, to) {
    if (from === to) return t('pdfRangeSingle', { from: from });
    return t('pdfRangeLabel', { from: from, to: to });
  }

  function rangeErrorText(code, pages) {
    if (code === 'empty') return t('pdfRangeEmptyError');
    if (code === 'bounds') return t('pdfRangeBoundsError', { pages: pages });
    return t('pdfRangeFormatError');
  }

  function buildRangeRecord(ranges, kind) {
    var file = S.upload.file;
    var pdf = S.upload.pdf;
    var chapters = ranges.map(function (r, i) {
      return { n: i + 1, label: rangeLabelText(r[0], r[1]), start: r[0], end: r[1], custom: true };
    });
    return {
      key: file.name + '|' + file.size + '|' + file.lastModified + '|' + (kind || 'manual'),
      name: file.name,
      size: file.size,
      lastModified: file.lastModified,
      pages: pdf.numPages,
      indexedAt: Date.now(),
      kind: kind || 'manual',
      books: [{ id: '_custom', name: '', chapters: chapters }],
      front: S.upload.front || null
    };
  }

  function applyManualRanges(ranges, kind) {
    var pdf = S.upload.pdf;
    if (!pdf || !ranges || !ranges.length) return;
    busy(true, t('busyManual'));
    var rangeRec = buildRangeRecord(ranges, kind);
    readFrontMatter(pdf, ranges[0][0]).then(function (front) {
      rangeRec.front = front;
      S.upload.front = front;
      S.upload.index = rangeRec;
      S.upload.key = rangeRec.key;
      busy(false);
      renderUploadBooks(rangeRec);
    }).catch(function () {
      busy(false);
      S.upload.index = rangeRec;
      S.upload.key = rangeRec.key;
      renderUploadBooks(rangeRec);
    });
  }

  function renderPdfToolsScreen() {
    var root = $('screenPdfTools');
    if (!root) return;
    root.innerHTML = '';
    var file = S.upload.file || {};
    var pdf = S.upload.pdf || {};
    var pages = pdf.numPages || 0;
    var st = (S.pdfTools && S.pdfTools.stats) || S.upload.stats || { pages: pages, chars: 0, textPages: 0, scanned: false };
    var scanned = (S.pdfTools && S.pdfTools.reason === 'scanned') || !!st.scanned;
    setHeader(t('pdfToolsTitle'), t('pdfToolsSub', { name: file.name || t('uploadedPdf'), pages: pages }));

    var reason = (S.pdfTools && S.pdfTools.reason) || 'manual';
    var info = el('div', 'bookinfo pdf-info' + (scanned ? ' warn' : ''));
    info.appendChild(el('h2', null, t(scanned ? 'pdfScannedTitle' : (reason === 'noindex' ? 'pdfNoIndexTitle' : 'pdfManualTitle'))));
    info.appendChild(el('p', null, scanned ?
      t('pdfScannedNotice', { pages: pages, chars: st.chars || 0 }) :
      (reason === 'noindex' ? t('pdfNoIndexNotice', { n: 20 }) : t('pdfManualNotice'))));
    root.appendChild(info);

    /* 1) 직접 페이지 범위 입력 */
    var panel = el('div', 'panel pdf-panel');
    panel.appendChild(el('h3', 'panel-title', t('pdfRangeLabelInput')));
    var row = el('div', 'pdf-row');
    var rin = el('input', 'text-input');
    rin.type = 'text';
    rin.id = 'pdfRangeInput';
    rin.placeholder = t('pdfRangePlaceholder');
    rin.autocomplete = 'off';
    if (S.pdfTools && S.pdfTools.lastOcrRange) rin.value = S.pdfTools.lastOcrRange;
    var rbtn = el('button', 'primary small-primary', t('pdfRangeApply'));
    rbtn.type = 'button';
    rbtn.id = 'pdfRangeApply';
    row.appendChild(rin);
    row.appendChild(rbtn);
    panel.appendChild(row);
    var errP = el('p', 'form-error');
    errP.id = 'pdfRangeError';
    panel.appendChild(errP);
    panel.appendChild(el('p', 'hint', t('pdfRangeHint')));
    rbtn.addEventListener('click', function () {
      var res = parsePageRanges(rin.value, pages);
      if (res.error) { errP.textContent = rangeErrorText(res.error, pages); return; }
      errP.textContent = '';
      applyManualRanges(res.ranges, 'manual');
    });
    root.appendChild(panel);

    /* 2) N쪽 단위 분할 */
    var panel2 = el('div', 'panel pdf-panel');
    panel2.appendChild(el('h3', 'panel-title', t('pdfSplitLabel')));
    var row2 = el('div', 'pdf-row');
    var nin = el('input', 'text-input narrow');
    nin.type = 'number';
    nin.id = 'pdfSplitN';
    nin.value = String(Math.min(20, Math.max(1, pages || 20)));
    nin.min = '1';
    nin.max = String(pages || 1);
    var unit = el('span', 'pdf-unit', t('pdfSplitUnit'));
    var nbtn = el('button', 'ghost small-ghost', t('pdfSplitApply'));
    nbtn.type = 'button';
    nbtn.id = 'pdfSplitApply';
    row2.appendChild(nin);
    row2.appendChild(unit);
    row2.appendChild(nbtn);
    panel2.appendChild(row2);
    var err2 = el('p', 'form-error');
    err2.id = 'pdfSplitError';
    panel2.appendChild(err2);
    nbtn.addEventListener('click', function () {
      var n = parseInt(nin.value, 10);
      if (isNaN(n) || n < 1 || n > pages) { err2.textContent = t('pdfSplitError', { pages: pages }); return; }
      err2.textContent = '';
      applyManualRanges(splitEveryN(n, pages), 'manual');
    });
    root.appendChild(panel2);

    /* 3) OCR — 버튼을 누를 때만 CDN에서 tesseract.js 를 내려받는다 */
    var panel3 = el('div', 'panel pdf-panel pdf-ocr' + (scanned ? ' emphasize' : ''));
    panel3.appendChild(el('h3', 'panel-title', t('pdfOcrTitle')));
    panel3.appendChild(el('p', 'hint', t('pdfOcrDesc')));
    var row3 = el('div', 'pdf-row');
    var lsel = document.createElement('select');
    lsel.id = 'pdfOcrLang';
    lsel.className = 'select-input';
    [['kor+eng', t('pdfOcrLangBoth')], ['kor', t('pdfOcrLangKo')], ['eng', t('pdfOcrLangEn')]].forEach(function (o) {
      lsel.appendChild(new Option(o[1], o[0]));
    });
    lsel.value = 'kor+eng';
    var rng = el('input', 'text-input');
    rng.type = 'text';
    rng.id = 'pdfOcrRange';
    rng.placeholder = t('pdfOcrRangePlaceholder');
    rng.autocomplete = 'off';
    rng.value = pages ? ('1-' + Math.min(3, pages)) : '';
    var obtn = el('button', 'ghost small-ghost', t('pdfOcrBtn'));
    obtn.type = 'button';
    obtn.id = 'pdfOcrBtn';
    row3.appendChild(lsel);
    row3.appendChild(rng);
    row3.appendChild(obtn);
    panel3.appendChild(row3);
    var status = el('p', 'hint ocr-status');
    status.id = 'pdfOcrStatus';
    panel3.appendChild(status);
    obtn.addEventListener('click', function () {
      var res = parsePageRanges(rng.value, pages);
      if (res.error) { status.textContent = rangeErrorText(res.error, pages); return; }
      runOcr(res.ranges, lsel.value, status, obtn);
    });
    root.appendChild(panel3);
  }

  var OCR_MAX_PAGES = 30;

  function loadTesseract() {
    if (typeof Tesseract !== 'undefined') return Promise.resolve(Tesseract);
    if (loadTesseract._p) return loadTesseract._p;
    loadTesseract._p = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      s.async = true;
      s.onload = function () {
        if (typeof Tesseract !== 'undefined') res(Tesseract);
        else { loadTesseract._p = null; rej(new Error(t('pdfOcrEngineFail'))); }
      };
      s.onerror = function () { loadTesseract._p = null; rej(new Error(t('pdfOcrEngineFail'))); };
      var host = document.head || document.body;
      host.appendChild(s);
    });
    loadTesseract._p.catch(function () { loadTesseract._p = null; });
    return loadTesseract._p;
  }

  function renderPdfPageCanvas(pdf, p, scale) {
    return pdf.getPage(p).then(function (page) {
      var viewport = page.getViewport({ scale: scale || 1.5 });
      var canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      var ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      return page.render({ canvasContext: ctx, viewport: viewport }).promise.then(function () { return canvas; });
    });
  }

  function runOcr(ranges, langs, statusEl, btn) {
    if (S.pdfTools && S.pdfTools.busy) return;
    var pdf = S.upload.pdf;
    if (!pdf) return;
    var list = pagesOfRanges(ranges);
    if (!list.length) return;
    if (list.length > OCR_MAX_PAGES) {
      statusEl.textContent = t('pdfOcrTooMany', { max: OCR_MAX_PAGES });
      return;
    }
    S.pdfTools.busy = true;
    if (btn) btn.disabled = true;
    statusEl.textContent = t('pdfOcrDownloading');
    busy(true, t('busyOcr'));
    var worker = null;
    var results = {};
    loadTesseract().then(function (T) {
      statusEl.textContent = t('pdfOcrLoading');
      if (T && typeof T.createWorker === 'function') {
        return Promise.resolve(T.createWorker(langs, 1, {
          logger: function (m) {
            if (m && m.status && /recognizing text/i.test(m.status) && m.progress) {
              /* 쪽별 진행은 아래 statusEl 로 따로 보여 준다 */
            }
          }
        })).then(function (w) { worker = w; });
      }
      return null;
    }).then(function () {
      var chain = Promise.resolve();
      list.forEach(function (p, i) {
        chain = chain.then(function () {
          statusEl.textContent = t('pdfOcrPreparing', { page: p });
          busy(true, t('busyOcrPage', { page: i + 1, total: list.length }));
          return renderPdfPageCanvas(pdf, p, 1.5).then(function (canvas) {
            statusEl.textContent = t('pdfOcrStatus', { page: i + 1, total: list.length });
            var recog = worker && worker.recognize
              ? worker.recognize(canvas)
              : Promise.resolve(Tesseract.recognize(canvas, langs));
            return recog.then(function (out) {
              var txt = out && out.data && out.data.text ? out.data.text : '';
              results[p] = String(txt).replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, '');
            });
          });
        });
      });
      return chain;
    }).then(function () {
      return (worker && worker.terminate) ? worker.terminate() : null;
    }).then(function () {
      S.pdfTools.busy = false;
      if (btn) btn.disabled = false;
      busy(false);
      if (!S.upload.ocr) S.upload.ocr = {};
      var countChars = 0;
      var ocrPages = [];
      list.forEach(function (p) {
        S.upload.ocr[String(p)] = results[p] || '';
        countChars += (results[p] || '').replace(/\s+/g, '').length;
        ocrPages.push({ page: p, text: results[p] || '' });
      });
      var ocrTextRange = ranges.map(function (r) {
        return r[0] === r[1] ? String(r[0]) : (r[0] + '-' + r[1]);
      }).join(', ');
      S.pdfTools.lastOcrRange = ocrTextRange;
      var books = CE.indexFromText(ocrPages);
      if (books && books.length) {
        var nCh = books.reduce(function (a, b) { return a + b.chapters.length; }, 0);
        var rec = buildRangeRecord(ranges, 'ocr');
        rec.books = books;
        S.upload.index = rec;
        S.upload.key = rec.key;
        S.upload.stats = { pages: pdf.numPages, textPages: list.length, chars: countChars, scanned: false };
        toast(t('pdfOcrDoneIndexed', { pages: list.length, n: nCh }), 4500);
        renderUploadBooks(rec);
      } else {
        statusEl.textContent = t('pdfOcrDoneManual', { pages: list.length });
        var rinput = $('pdfRangeInput');
        if (rinput && !rinput.value) rinput.value = ocrTextRange;
      }
    }).catch(function (e) {
      S.pdfTools.busy = false;
      if (btn) btn.disabled = false;
      busy(false);
      try { if (worker && worker.terminate) worker.terminate(); } catch (err) {}
      var msg = e && e.message ? e.message : String(e);
      if (/pdfOcrEngineFail|Failed to fetch|NetworkError|importScripts|Loading script failed/i.test(msg)) msg = t('pdfOcrEngineFail');
      statusEl.textContent = t('pdfOcrFail', { msg: msg });
      toast(t('pdfOcrFail', { msg: msg }), 4500);
    });
  }

  /* ======================================================================
   * EPUB 직접 올리기 — 목차·장 목록 · 체크 선택 · 내보내기
   * ==================================================================== */
  function handleEpubFile(file) {
    if (typeof JSZip === 'undefined' || typeof EP === 'undefined') { toast(t('toastEpubEngine')); return; }
    if (file.size > 200 * 1024 * 1024) toast(t('toastBigFile', { size: fmtBytes(file.size) }), 3500);
    S.source = 'epub';
    S.commentary = null;
    S.upload = { file: null, pdf: null, index: null, key: null, front: null, ocr: null, stats: null };
    busy(true, t('busyEpub'));
    file.arrayBuffer().then(function (buf) {
      return EP.open(new Uint8Array(buf), { fileName: file.name });
    }).then(function (book) {
      busy(false);
      S.epub = { file: file, book: book, selected: {} };
      for (var i = 0; i < book.chapters.length; i++) S.epub.selected[i] = true;
      renderEpubScreen();
      show('epub');
      if (book.fontsObfuscated) toast(t('epubFontsObfuscated'), 4000);
    }).catch(function (e) {
      busy(false);
      var code = e && e.code;
      if (code === 'DRM') toast(t('toastEpubDrm'), 6500);
      else if (code === 'NOT_EPUB') toast(t('toastEpubInvalid'), 5000);
      else if (code === 'EMPTY') toast(t('toastEpubEmpty'), 5000);
      else if (code === 'NO_ENGINE') toast(t('toastEpubEngine'), 4000);
      else toast(t('toastEpubFail', { msg: e && e.message ? e.message : String(e) }), 5000);
    });
  }

  function epubChapterTitle(ch, i) {
    var ttl = ch && ch.title ? ch.title : '';
    if (ttl) return ttl;
    return t('epubSectionN', { n: (i + 1) });
  }

  function epubBookTitle() {
    var book = S.epub.book || {};
    var m = book.meta || {};
    if (m.title) return m.title;
    var fname = S.epub.file ? S.epub.file.name : '';
    return fname.replace(/\.epub$/i, '') || t('epubNoTitle');
  }

  /* 본문 언어: 한국어 책은 영어 UI에서도 원문(한국어)을 그대로 살린다 */
  function epubContentLang() {
    var m = (S.epub.book && S.epub.book.meta) || {};
    if (/^ko\b/i.test(m.language || '') || CE.hasKorean(m.title || '')) return 'ko';
    if (/^en\b/i.test(m.language || '')) return 'en';
    return S.lang === 'en' ? 'en' : 'ko';
  }

  function epubSelectedIndices() {
    var out = [];
    var chapters = (S.epub.book && S.epub.book.chapters) || [];
    var sel = S.epub.selected || {};
    for (var i = 0; i < chapters.length; i++) if (sel[i]) out.push(i);
    return out;
  }

  function epubSelectedCount() { return epubSelectedIndices().length; }

  function epubRangeText(selIdx) {
    var chapters = (S.epub.book && S.epub.book.chapters) || [];
    var idx = selIdx || epubSelectedIndices();
    if (!idx.length) return '';
    var first = epubChapterTitle(chapters[idx[0]], idx[0]);
    if (idx.length === 1) return first;
    return t('pdfRangeMulti', { first: first, n: idx.length - 1 });
  }

  function epubMeta(rangeTextValue, forChapterFile) {
    var book = S.epub.book || {};
    var m = book.meta || {};
    var lang = epubContentLang();
    var file = S.epub.file || {};
    var title = epubBookTitle();
    var total = (book.chapters || []).length;
    var srcBits = ['EPUB'];
    if (m.identifier) srcBits.push(m.identifier);
    if (file.name) srcBits.push(file.name);
    srcBits.push(total + (lang === 'en' ? ' items' : '개 항목'));
    var source = srcBits.join(' · ');
    var cv = null;
    if (coverChecked()) {
      cv = {
        lang: lang,
        title: title,
        subtitle: (rangeTextValue || title) + ' · EPUB · ' + total + (lang === 'en' ? ' items' : '개 항목'),
        author: m.author || undefined,
        publisher: m.publisher || undefined,
        source: source,
        rights: m.rights || undefined,
        note: m.description || t('epubCoverNote'),
        range: rangeTextValue || title,
        created: todayStr()
      };
    }
    return {
      lang: lang,
      /* 장별 파일(.md)에서는 meta.title 에 장 제목을 넣지 않아야 CE.chapterMarkdown 이 "## 장 제목"을 넣는다 */
      title: forChapterFile ? title : (title + ' — ' + (rangeTextValue || title)),
      subtitle: rangeTextValue || title,
      commentary: title + (m.author ? ' (' + m.author + ')' : ''),
      book: rangeTextValue || title,
      source: source,
      created: todayStr(),
      cover: cv
    };
  }

  function epubFileName(ext) {
    var idx = epubSelectedIndices();
    var bookTitle = epubBookTitle();
    if (S.lang === 'en') {
      var chunk;
      if (!idx.length) chunk = 'All';
      else if (idx.length === 1) chunk = 'Part' + (idx[0] + 1);
      else chunk = 'Parts' + (idx[0] + 1) + '-' + (idx[idx.length - 1] + 1);
      return CE.safeName(bookTitle).replace(/\s+/g, '_') + '_' + chunk + '.' + ext;
    }
    return CE.safeName(bookTitle + ' ' + (epubRangeText(idx) || '')) + '.' + ext;
  }

  function epubFileBase(idx) {
    var bookTitle = epubBookTitle();
    var title = epubChapterTitle(S.epub.book.chapters[idx], idx);
    if (S.lang === 'en') return CE.safeName(bookTitle).replace(/\s+/g, '_') + '_Part' + (idx + 1);
    return CE.safeName(bookTitle + ' ' + title);
  }

  function updateEpubHint() {
    var n = epubSelectedCount();
    var total = (S.epub.book && S.epub.book.chapters.length) || 0;
    var ext = S.format === 'md' ? 'md' : S.format;
    var hint;
    if (S.mode === 'each') hint = t('zipHint', { n: n, name: epubFileName('zip') });
    else hint = t('fileHint', { name: epubFileName(ext), n: n });
    var h = $('epubFileHint');
    if (h) h.textContent = hint;
    var cnt = $('epubCount');
    if (cnt) cnt.textContent = t('epubSelectedCount', { n: n, total: total });
    var all = $('epubAllChk');
    if (all) all.checked = (n > 0 && n === total);
  }

  function renderEpubScreen() {
    var root = $('screenEpub');
    if (!root || !S.epub.book) return;
    var book = S.epub.book;
    var m = book.meta || {};
    var chapters = book.chapters || [];
    root.innerHTML = '';
    var title = epubBookTitle();
    var srcLabel = book.tocSource === 'nav' ? t('epubSourceNav') : (book.tocSource === 'ncx' ? t('epubSourceNcx') : t('epubSourceSpine'));
    setHeader(title, t('epubIndexed', { n: chapters.length }) + ' · ' + srcLabel);

    var info = el('div', 'bookinfo epub-info');
    info.appendChild(el('h2', 'epub-title', title));
    var metaBits = [];
    if (m.author) metaBits.push(m.author);
    if (m.publisher) metaBits.push(m.publisher);
    metaBits.push(t('epubIndexed', { n: chapters.length }));
    info.appendChild(el('p', null, metaBits.join(' · ')));
    if (m.rights) info.appendChild(el('p', null, t('epubRightsLine', { rights: m.rights })));
    if (m.description) info.appendChild(el('p', 'epub-desc', m.description));
    root.appendChild(info);

    var panel = el('div', 'panel');

    var bar = el('div', 'epub-bar');
    var allLabel = el('label', 'chk');
    var allChk = document.createElement('input');
    allChk.type = 'checkbox';
    allChk.id = 'epubAllChk';
    allChk.checked = chapters.length > 0 && epubSelectedCount() === chapters.length;
    allLabel.appendChild(allChk);
    allLabel.appendChild(el('span', null, t('epubSelectAll')));
    bar.appendChild(allLabel);
    var cnt = el('span', 'epub-count');
    cnt.id = 'epubCount';
    bar.appendChild(cnt);
    panel.appendChild(bar);

    var rrow = el('div', 'range epub-range');
    var fl = el('label');
    fl.appendChild(el('span', null, t('epubFromLabel')));
    var fromSel = document.createElement('select');
    fromSel.id = 'epubFrom';
    var tl = el('label');
    tl.appendChild(el('span', null, t('epubToLabel')));
    var toSel = document.createElement('select');
    toSel.id = 'epubTo';
    chapters.forEach(function (ch, i) {
      var label = (i + 1) + '. ' + epubChapterTitle(ch, i);
      fromSel.appendChild(new Option(label, String(i)));
      toSel.appendChild(new Option(label, String(i)));
    });
    fromSel.value = '0';
    toSel.value = String(Math.max(0, chapters.length - 1));
    fl.appendChild(fromSel);
    tl.appendChild(toSel);
    rrow.appendChild(fl);
    rrow.appendChild(el('span', 'dash', '–'));
    rrow.appendChild(tl);
    var rbtn = el('button', 'ghost small-ghost', t('epubRangeSelect'));
    rbtn.type = 'button';
    rbtn.id = 'epubRangeBtn';
    rrow.appendChild(rbtn);
    panel.appendChild(rrow);

    var list = el('div', 'epub-list');
    list.id = 'epubChapters';
    chapters.forEach(function (ch, i) {
      var row = el('label', 'epub-item' + ((ch.level || 1) > 1 ? ' lvl2' : ''));
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'epub-chk';
      cb.checked = !!S.epub.selected[i];
      cb.setAttribute('data-i', String(i));
      cb.addEventListener('change', function () {
        if (cb.checked) S.epub.selected[i] = true;
        else delete S.epub.selected[i];
        updateEpubHint();
      });
      row.appendChild(cb);
      row.appendChild(el('span', 'epub-num', String(i + 1)));
      row.appendChild(el('span', 'epub-name', epubChapterTitle(ch, i)));
      list.appendChild(row);
    });
    panel.appendChild(list);

    allChk.addEventListener('change', function () {
      for (var k = 0; k < chapters.length; k++) {
        if (allChk.checked) S.epub.selected[k] = true;
        else delete S.epub.selected[k];
      }
      renderEpubScreen();
    });
    rbtn.addEventListener('click', function () {
      var a = parseInt(fromSel.value, 10);
      var b = parseInt(toSel.value, 10);
      if (isNaN(a)) a = 0;
      if (isNaN(b)) b = chapters.length - 1;
      if (b < a) { var tmp = a; a = b; b = tmp; }
      S.epub.selected = {};
      for (var k = a; k <= b; k++) S.epub.selected[k] = true;
      renderEpubScreen();
    });

    var options = el('div', 'options');
    var fmtRow = el('div', 'opt-row');
    fmtRow.appendChild(el('span', 'opt-label', t('formatLabel')));
    var fmtSeg = el('div', 'seg');
    fmtSeg.id = 'epubFormatSeg';
    [['md', t('fmtMd')], ['docx', t('fmtDocx')], ['doc', t('fmtDoc')]].forEach(function (o) {
      var b = el('button', S.format === o[0] ? 'on' : null, o[1]);
      b.type = 'button';
      b.dataset.v = o[0];
      b.addEventListener('click', function () {
        S.format = o[0];
        Array.prototype.forEach.call(fmtSeg.children, function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        updateEpubHint();
      });
      fmtSeg.appendChild(b);
    });
    fmtRow.appendChild(fmtSeg);
    options.appendChild(fmtRow);

    var modeRow = el('div', 'opt-row');
    modeRow.appendChild(el('span', 'opt-label', t('modeLabel')));
    var modeSeg = el('div', 'seg');
    modeSeg.id = 'epubModeSeg';
    [['one', t('modeOne')], ['each', t('modeEach')]].forEach(function (o) {
      var b = el('button', S.mode === o[0] ? 'on' : null, o[1]);
      b.type = 'button';
      b.dataset.v = o[0];
      b.addEventListener('click', function () {
        S.mode = o[0];
        Array.prototype.forEach.call(modeSeg.children, function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        updateEpubHint();
      });
      modeSeg.appendChild(b);
    });
    modeRow.appendChild(modeSeg);
    options.appendChild(modeRow);

    var coverRow = el('div', 'opt-row');
    coverRow.appendChild(el('span', 'opt-label', t('coverLabel')));
    var coverLbl = el('label', 'chk');
    var coverChk = document.createElement('input');
    coverChk.type = 'checkbox';
    coverChk.id = 'epubCoverChk';
    coverChk.checked = S.cover !== false;
    coverChk.addEventListener('change', function () { S.cover = !!coverChk.checked; });
    coverLbl.appendChild(coverChk);
    coverLbl.appendChild(el('span', null, t('coverText')));
    coverRow.appendChild(coverLbl);
    options.appendChild(coverRow);
    panel.appendChild(options);

    var actions = el('div', 'actions');
    var dl = el('button', 'primary', t('btnDownload'));
    dl.type = 'button';
    dl.id = 'epubDownloadBtn';
    dl.addEventListener('click', epubDownload);
    var cp = el('button', 'ghost', t('btnCopy'));
    cp.type = 'button';
    cp.id = 'epubCopyBtn';
    cp.addEventListener('click', epubCopy);
    var pv = el('button', 'ghost', t('btnPreview'));
    pv.type = 'button';
    pv.id = 'epubPreviewBtn';
    pv.addEventListener('click', epubPreview);
    actions.appendChild(dl);
    actions.appendChild(cp);
    actions.appendChild(pv);
    panel.appendChild(actions);

    var hintP = el('p', 'filename');
    hintP.id = 'epubFileHint';
    panel.appendChild(hintP);
    root.appendChild(panel);

    var prev = el('div', 'preview');
    prev.id = 'epubPreview';
    prev.hidden = true;
    root.appendChild(prev);
    updateEpubHint();
  }

  function collectEpubChapters() {
    var idx = epubSelectedIndices();
    if (!idx.length) return Promise.resolve([]);
    var book = S.epub.book;
    busy(true, t('busyEpubRead', { i: 0, n: idx.length }));
    var out = [];
    var chain = Promise.resolve();
    idx.forEach(function (i, k) {
      chain = chain.then(function () {
        busy(true, t('busyEpubRead', { i: k + 1, n: idx.length }));
        return book.readText(i).then(function (text) {
          out.push({ heading: epubChapterTitle(book.chapters[i], i), n: i + 1, text: text || '' });
        });
      });
    });
    return chain.then(function () { busy(false); return out; });
  }

  function epubDownload() {
    var idx = epubSelectedIndices();
    if (!idx.length) { toast(t('toastPickChapters')); return; }
    busy(true, t('busyDoc'));
    collectEpubChapters().then(function (list) {
      var chs = toBlocks(list);
      var meta = epubMeta(epubRangeText());
      if (S.mode === 'each') {
        var files = [];
        chs.forEach(function (ch, k) {
          var i = idx[k];
          var m = epubMeta(ch.heading, true);
          var base = epubFileBase(i);
          if (S.format === 'md') files.push({ name: CE.safeName(base + '.md'), data: CE.chapterMarkdown(m, ch) });
          else if (S.format === 'doc') files.push({ name: CE.safeName(base + '.doc'), data: '\ufeff' + CE.renderDocHtml(m, [ch]) });
          else files.push({ name: CE.safeName(base + '.docx'), data: CE.renderDocx(m, [ch]) });
        });
        var bytes = CE.zipFiles(files);
        download(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }), epubFileName('zip'));
        busy(false);
        toast(t('toastZip', { n: chs.length }));
        return;
      }
      if (S.format === 'md') {
        download(new Blob([CE.renderMarkdown(meta, chs)], { type: 'text/markdown;charset=utf-8' }), epubFileName('md'));
      } else if (S.format === 'doc') {
        download(new Blob(['\ufeff' + CE.renderDocHtml(meta, chs)], { type: 'application/msword;charset=utf-8' }), epubFileName('doc'));
      } else {
        var bytes2 = CE.renderDocx(meta, chs);
        download(new Blob([new Uint8Array(bytes2)], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        }), epubFileName('docx'));
      }
      busy(false);
      toast(t('toastSaved'), 3200);
    }).catch(function (e) {
      busy(false);
      toast(t('toastMakeFail', { msg: e && e.message ? e.message : e }), 4000);
    });
  }

  function epubCopy() {
    var idx = epubSelectedIndices();
    if (!idx.length) { toast(t('toastPickChapters')); return; }
    busy(true, t('busyCopy'));
    collectEpubChapters().then(function (list) {
      busy(false);
      var md = CE.renderMarkdown(epubMeta(epubRangeText()), toBlocks(list));
      var done = function () { toast(t('toastCopied')); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(md).then(done).catch(fallback);
      } else fallback();
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = md;
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { toast(t('toastCopyBlocked')); }
        document.body.removeChild(ta);
      }
    }).catch(function (e) { busy(false); toast(t('toastCopyFail', { msg: e.message })); });
  }

  function epubPreview() {
    var box = $('epubPreview');
    if (!box) return;
    if (!box.hidden) { box.hidden = true; return; }
    var idx = epubSelectedIndices();
    if (!idx.length) { toast(t('toastPickChapters')); return; }
    busy(true, t('busyPreview'));
    collectEpubChapters().then(function (list) {
      busy(false);
      var md = CE.renderMarkdown(epubMeta(epubRangeText()), toBlocks(list));
      var cut = md.length > 12000 ? md.slice(0, 12000) + '\n\n' + t('previewCut') : md;
      box.innerHTML = '';
      box.appendChild(el('h3', null, t('previewHead', { n: md.length.toLocaleString(S.lang === 'en' ? 'en-US' : 'ko-KR') })));
      box.appendChild(document.createTextNode(cut));
      box.hidden = false;
    }).catch(function (e) { busy(false); toast(t('toastPreviewFail', { msg: e.message })); });
  }

  /* ======================================================================
   * 성경 본문(역본) 화면
   * ==================================================================== */
  var BIBLE_KEY = 'commentary-extractor-bible';

  function bibleStored() {
    try {
      var raw = window.localStorage ? window.localStorage.getItem(BIBLE_KEY) : null;
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function bibleSave() {
    try {
      if (!window.localStorage) return;
      window.localStorage.setItem(BIBLE_KEY, JSON.stringify({
        keys: S.bible.keys, cmpOn: S.bible.cmpOn, cmpKeys: S.bible.cmpKeys
      }));
    } catch (e) {}
  }

  function bibleDefaultKeys() {
    var out = [];
    BV.VERSIONS.forEach(function (v) { if (v.def) out.push(v.key); });
    return out;
  }

  function bibleInitState() {
    if (S.bible.keys) return;
    var st = bibleStored();
    S.bible.keys = (st && st.keys && st.keys.length) ? st.keys : bibleDefaultKeys();
    S.bible.cmpOn = !!(st && st.cmpOn);
    S.bible.cmpKeys = (st && st.cmpKeys && st.cmpKeys.length) ? st.cmpKeys : ['BHS', 'NA28', 'GAE', 'SAENEW', 'ESV'];
  }

  function openBible() {
    bibleInitState();
    renderBible();
    show('bible');
    setHeader(t('bibleTitle'), t('bibleTag') + ' · ' + t('appTitle'));
    var inp = $('biblePassage');
    if (inp && !inp.value) {
      inp.value = S.lang === 'en' ? 'Genesis 12' : '창세기 12';
      S.bible.passage = null;
    }
    bibleDetectNow();
    if (inp && inp.focus) { try { inp.focus(); } catch (e) {} }
  }

  function bibleFitTestament() {
    return S.bible.passage ? S.bible.passage.book.testament : null;
  }

  function bibleChip(label, key, checked, disabled) {
    var l = el('label');
    var box = document.createElement('input');
    box.type = 'checkbox';
    box.value = key;
    box.checked = !!checked;
    box.disabled = !!disabled;
    l.className = disabled ? 'off' : (checked ? 'on' : '');
    l.appendChild(box);
    l.appendChild(document.createTextNode(label));
    return { label: l, box: box };
  }

  function renderBible() {
    bibleInitState();
    setHeader(t('bibleTitle'), t('bibleTag') + ' · ' + t('appTitle'));
    var testament = bibleFitTestament();
    var vbox = $('bibleVersions'), cbox = $('bibleCmpVersions');
    if (!vbox) return;
    vbox.innerHTML = '';
    cbox.innerHTML = '';

    BV.VERSIONS.forEach(function (v) {
      var fits = !testament || v.testament === 'ALL' || v.testament === testament;
      var chip = bibleChip(v.no + ' ' + BV.fullName(v, S.lang), v.key,
        S.bible.keys.indexOf(v.key) >= 0, !fits);
      chip.box.addEventListener('change', function () {
        var k = v.key, on = this.checked;
        var arr = S.bible.keys.slice(0);
        var at = arr.indexOf(k);
        if (on && at < 0) arr.push(k);
        if (!on && at >= 0) arr.splice(at, 1);
        S.bible.keys = arr;
        bibleSave();
        renderBible();
      });
      vbox.appendChild(chip.label);
    });

    $('bibleCmp').checked = !!S.bible.cmpOn;
    $('bibleCmpBox').hidden = !S.bible.cmpOn;
    if (S.bible.cmpOn) {
      BV.VERSIONS.forEach(function (v) {
        var fits = !testament || v.testament === 'ALL' || v.testament === testament;
        var chip = bibleChip(BV.fullName(v, S.lang), v.key,
          S.bible.cmpKeys.indexOf(v.key) >= 0, !fits);
        (function (vv, ch) {
          ch.box.addEventListener('change', function () {
            var k = vv.key, on = this.checked;
            var arr = S.bible.cmpKeys.slice(0);
            var at = arr.indexOf(k);
            if (on && arr.length >= 5) { this.checked = false; toast(t('bibleCompareMax')); return; }
            if (on && at < 0) arr.push(k);
            if (!on && at >= 0) arr.splice(at, 1);
            S.bible.cmpKeys = arr;
            bibleSave();
            renderBible();
          });
        })(v, chip);
        cbox.appendChild(chip.label);
      });
      var count = bibleCompareVersions().length;
      $('bibleCmpCount').textContent = '(' + count + '/5)';
    }
    bibleUpdateHint();
    bibleRenderResults();
  }

  function bibleDetectNow() {
    var inp = $('biblePassage');
    if (!inp) return;
    var text = inp.value.trim();
    var d = $('bibleDetect');
    if (!text) {
      S.bible.passage = null;
      d.textContent = '';
      d.className = 'detect';
      renderBible();
      return;
    }
    var r = BV.parsePassage(text, S.lang);
    if (!r.ok) {
      S.bible.passage = null;
      d.textContent = '⚠ ' + r.error;
      d.className = 'detect bad';
      renderBible();
      return;
    }
    S.bible.passage = r.passage;
    /* 본문이 바뀌면 앞서 만든 파일 목록은 더 이상 이 본문의 것이 아니다 */
    var key = r.passage.book.code + '|' + r.passage.label(':');
    if (S.bible.filesFor && S.bible.filesFor !== key) {
      S.bible.files = [];
      S.bible.filesFor = null;
      bibleRenderResults();
      bibleRenderProgress([]);
    }
    var tm = r.passage.book.testament === 'OT' ? t('otShort') : t('ntShort');
    d.textContent = t('bibleDetect', { name: BV.passageText(r.passage, S.lang, ':'), testament: tm });
    d.className = 'detect';
    renderBible();
  }

  function bibleChosenVersions() {
    var testament = bibleFitTestament();
    var out = [];
    BV.VERSIONS.forEach(function (v) {
      if (S.bible.keys.indexOf(v.key) < 0) return;
      if (testament && v.testament !== 'ALL' && v.testament !== testament) return;
      out.push(v);
    });
    return out;
  }

  function bibleCompareVersions() {
    if (!S.bible.cmpOn) return [];
    var testament = bibleFitTestament();
    var list = BV.comparisonOrder(BV.VERSIONS, S.bible.cmpKeys).filter(function (v) {
      return !testament || v.testament === 'ALL' || v.testament === testament;
    });
    return list.length >= 2 ? list : [];
  }

  function bibleUpdateHint() {
    var p = $('bibleFileHint');
    if (!p) return;
    if (!S.bible.passage) { p.textContent = ''; return; }
    var choice = bibleChosenVersions();
    if (!choice.length) { p.textContent = t('bibleNoVersion'); return; }
    var first = BV.versionFileName(choice[0], S.bible.passage, S.lang);
    var extra = choice.length - 1;
    if (extra > 0) p.textContent = t('bibleFileHint', {
      passage: BV.passageText(S.bible.passage, S.lang, ':'), name: first, n: extra
    });
    else p.textContent = t('bibleFileHintOne', {
      passage: BV.passageText(S.bible.passage, S.lang, ':'), name: first
    });
  }

  function fmtSize(n) {
    if (n > 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + 'MB';
    if (n > 1024) return Math.round(n / 1024) + 'KB';
    return n + 'B';
  }

  function bibleRenderProgress(rows) {
    var box = $('bibleProgress');
    if (!box) return;
    box.innerHTML = '';
    if (!rows || !rows.length) return;
    rows.forEach(function (r) {
      var div = el('div', 'prow' + (r.state ? ' ' + r.state : ''));
      div.appendChild(el('b', null, r.name));
      div.appendChild(el('span', 'st', r.text));
      box.appendChild(div);
    });
  }

  function bibleRenderResults() {
    var box = $('bibleResults');
    if (!box) return;
    var files = S.bible.files || [];
    if (!files.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = '';
    box.appendChild(el('h3', null, t('bibleResultsHead')));
    var ul = el('ul');
    files.forEach(function (f, i) {
      var li = el('li');
      li.appendChild(el('span', 'fname', f.name));
      li.appendChild(el('span', 'fsize', fmtSize(f.bytes.length)));
      var b = el('button', null, t('bibleDownload'));
      b.type = 'button';
      b.addEventListener('click', function () { bibleDownloadOne(i); });
      li.appendChild(b);
      ul.appendChild(li);
    });
    box.appendChild(ul);
    if (files.length > 1) {
      var row = el('div', 'ziprow');
      var zb = el('button', null, t('bibleZip'));
      zb.type = 'button';
      zb.addEventListener('click', bibleDownloadZip);
      row.appendChild(zb);
      box.appendChild(row);
    }
    box.hidden = false;
  }

  function bibleDownloadOne(i) {
    var f = (S.bible.files || [])[i];
    if (!f) return;
    download(new Blob([new Uint8Array(f.bytes)], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    }), f.name);
    toast(t('bibleSaved'), 3200);
  }

  function bibleDownloadZip() {
    var files = (S.bible.files || []).map(function (f) { return { name: f.name, data: f.bytes }; });
    if (!files.length) return;
    var bytes = CE.zipFiles(files);
    var label = S.bible.passage ?
      CE.safeName(t('bibleZipName') + '_' + BV.bookName(S.bible.passage.book, null, S.bible.passage, S.lang) +
        '_' + S.bible.passage.label('_')) : t('bibleZipName');
    download(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }), label + '.zip');
    toast(t('bibleZipSaved', { n: files.length }), 3200);
  }

  function bibleRun() {
    if (S.bible.busy) return;
    if (!S.bible.passage) {
      if (!$('biblePassage').value.trim()) { toast(t('biblePickPassage')); return; }
      var r0 = BV.parsePassage($('biblePassage').value, S.lang);
      if (!r0.ok) { toast(r0.error, 4200); return; }
      S.bible.passage = r0.passage;
    }
    var passage = S.bible.passage;
    var chosen = bibleChosenVersions();
    var cmp = bibleCompareVersions();
    if (!chosen.length && cmp.length < 2) { toast(t('bibleNoVersion')); return; }

    /* 비교표에만 들어가는 역본도 함께 가져온다 */
    var fetchList = chosen.slice(0);
    cmp.forEach(function (v) {
      var has = false;
      fetchList.forEach(function (x) { if (x.key === v.key) has = true; });
      if (!has) fetchList.push(v);
    });

    var rows = fetchList.map(function (v) {
      return { key: v.key, name: BV.vname(v, S.lang), state: '', text: t('bibleQueued') };
    });
    function rowOf(key) {
      for (var i = 0; i < rows.length; i++) if (rows[i].key === key) return rows[i];
      return null;
    }
    bibleRenderProgress(rows);

    var btn = $('bibleMake');
    btn.disabled = true;
    S.bible.busy = true;
    S.bible.files = [];
    bibleRenderResults();
    $('bibleFileHint').textContent = t('bibleWorking');

    BV.fetchVersions(fetchList, passage, S.lang, function (ev) {
      var row = rowOf(ev.version.key);
      if (!row) return;
      if (ev.phase === 'start') {
        row.state = 'run';
        row.text = t('bibleFetching', { i: Math.min(ev.done + 1, ev.total), n: ev.total });
      } else if (ev.phase === 'done') {
        row.state = 'ok';
        row.text = t('bibleFetched');
      } else if (ev.phase === 'fail') {
        row.state = 'err';
        row.text = t('bibleFailed') + ' — ' + ev.error;
      }
      S.bible.busy = true;
      bibleRenderProgress(rows);
    }).then(function (results) {
      var byKey = {};
      results.forEach(function (r) { byKey[r.version.key] = r; });
      var files = [];

      if (cmp.length >= 2) {
        var items = [];
        cmp.forEach(function (v) {
          var r = byKey[v.key];
          if (r && r.ok && r.chapters.length) items.push([v, r.chapters]);
        });
        if (items.length >= 2) {
          files.push({
            name: BV.comparisonFileName(passage, S.lang),
            bytes: BV.comparisonDocx(items, passage, S.lang)
          });
        }
      }
      chosen.forEach(function (v) {
        var r = byKey[v.key];
        if (!r || !r.ok) return;
        files.push({
          name: BV.versionFileName(v, passage, S.lang),
          bytes: BV.versionDocx(v, passage, r.chapters, S.lang)
        });
      });

      S.bible.files = files;
      S.bible.filesFor = passage.book.code + '|' + passage.label(':');
      S.bible.busy = false;
      btn.disabled = false;
      bibleRenderResults();
      bibleUpdateHint();
      var okN = files.length;
      if (okN) toast(t('bibleDone', { passage: BV.passageText(passage, S.lang, ':'), n: okN }), 4200);
      var fails = rows.filter(function (x) { return x.state === 'err'; });
      if (!okN && fails.length) toast(fails[0].text, 5200);
    }).catch(function (e) {
      S.bible.busy = false;
      btn.disabled = false;
      toast(t('bibleMakeFail', { msg: e && e.message ? e.message : e }), 5000);
    });
  }

  /* -------------------------------------------------------------- 이벤트 */
  function bind() {
    if ($('bibleBtn')) {
      $('bibleBtn').addEventListener('click', openBible);
      $('biblePassage').addEventListener('input', function () {
        clearTimeout(bind._bt);
        bind._bt = setTimeout(bibleDetectNow, 220);
      });
      $('biblePassage').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { bibleDetectNow(); bibleRun(); }
      });
      $('bibleCmp').addEventListener('change', function () {
        S.bible.cmpOn = !!this.checked;
        bibleSave();
        renderBible();
      });
      $('bibleMake').addEventListener('click', bibleRun);
    }

    $('backBtn').addEventListener('click', function () {
      if (($('screenEpub') && !$('screenEpub').hidden) || ($('screenPdfTools') && !$('screenPdfTools').hidden)) {
        show('home');
        rerender();
      } else if ($('screenBible') && !$('screenBible').hidden) {
        show('home');
        rerender();
      } else if (!$('screenChapters').hidden) {
        if (S.source === 'upload') renderUploadBooks(S.upload.index);
        else renderBooks(cName(S.commentary) + t('chooseBook'), cNote(S.commentary), S.commentary.books);
        show('books');
      } else if (!$('screenBooks').hidden) {
        show('home');
        rerender();
      }
    });

    $('uploadBtn').addEventListener('click', function () {
      var inp = $('fileInput');
      inp.value = '';
      inp.onchange = function () { handleFile(inp.files && inp.files[0]); };
      inp.click();
    });

    /* 직접 파일 올리기 카드에 PDF·EPUB 드래그 앤 드롭 */
    var dz = $('uploadBtn');
    if (dz) {
      ['dragenter', 'dragover'].forEach(function (ev) {
        dz.addEventListener(ev, function (e) {
          if (e && e.preventDefault) e.preventDefault();
          dz.classList.add('drag-over');
        });
      });
      ['dragleave', 'dragend'].forEach(function (ev) {
        dz.addEventListener(ev, function () { dz.classList.remove('drag-over'); });
      });
      dz.addEventListener('drop', function (e) {
        if (e && e.preventDefault) e.preventDefault();
        dz.classList.remove('drag-over');
        var dt = e && (e.dataTransfer || (e.originalEvent && e.originalEvent.dataTransfer));
        var f = dt && dt.files && dt.files[0];
        if (f) handleFile(f);
      });
    }

    $('formatSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      Array.prototype.forEach.call(this.children, function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      S.format = b.dataset.v;
      updateHint();
    });
    $('modeSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      Array.prototype.forEach.call(this.children, function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      S.mode = b.dataset.v;
      updateHint();
    });

    $('downloadBtn').addEventListener('click', doDownload);
    $('copyBtn').addEventListener('click', doCopy);
    $('previewBtn').addEventListener('click', doPreview);

    var cov = $('coverChk');
    if (cov) {
      cov.checked = S.cover !== false;
      cov.addEventListener('change', function () { S.cover = !!cov.checked; });
    }

    var lk = $('langKo'), le = $('langEn');
    if (lk) lk.addEventListener('click', function () { setLang('ko'); });
    if (le) le.addEventListener('click', function () { setLang('en'); });
  }

  /* --------------------------------------------------------- 오프라인 저장 */
  function offlineFiles(c) {
    return (c.books || []).map(function (b) { return b.file; }).filter(Boolean);
  }

  function offlineTotalMB() {
    var s = 0;
    (S.manifest.commentaries || []).forEach(function (c) { s += c.sizeMB || 0; });
    return Math.round(s);
  }

  function renderOnlineState() {
    var n = $('offlineNow');
    if (!n) return;
    var off = (typeof navigator !== 'undefined' && navigator.onLine === false);
    n.hidden = !off;
    if (off) n.textContent = t('offlineNow');
  }

  function updateOfflineProgress() {
    var bar = $('offlineBar'), txt = $('offlineProgressText');
    var pct = S.offline.total ? Math.round(S.offline.done / S.offline.total * 100) : 0;
    if (bar) bar.style.width = pct + '%';
    if (txt) txt.textContent = t('offlineProgress', { done: S.offline.done, total: S.offline.total, pct: pct });
  }

  function startOffline(list) {
    if (S.offline.busy) return;
    if (!('caches' in window)) { toast(t('offlineNoCache')); return; }
    var files = [];
    (list || []).forEach(function (c) { files = files.concat(offlineFiles(c)); });
    if (!files.length) return;

    S.offline.busy = true;
    S.offline.done = 0;
    S.offline.total = files.length;
    S.offline.errors = 0;
    var prog = $('offlineProgress');
    if (prog) prog.hidden = false;
    updateOfflineProgress();

    caches.open(DATA_CACHE).then(function (cache) {
      var queue = files.slice();
      function worker() {
        if (!queue.length) return Promise.resolve();
        var f = queue.shift();
        return cache.match(f).then(function (hit) {
          if (hit) return null;
          return fetch(f, { cache: 'no-cache' }).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return cache.put(f, res);
          });
        }).catch(function () {
          S.offline.errors++;
        }).then(function () {
          S.offline.done++;
          updateOfflineProgress();
          return worker();
        });
      }
      return Promise.all([worker(), worker(), worker()]);
    }).then(function () {
      S.offline.busy = false;
      if (prog) prog.hidden = true;
      renderOffline();
      toast(S.offline.errors ? t('offlineDoneErr', { n: S.offline.errors }) : t('offlineDone'));
    }).catch(function (e) {
      S.offline.busy = false;
      if (prog) prog.hidden = true;
      toast(t('offlineFail', { msg: e.message || '' }));
    });
  }

  function renderOffline() {
    if (window.__OFFLINE_EDITION__) return;
    var box = $('offlineList');
    if (!box || !S.manifest || !S.manifest.commentaries) return;
    box.innerHTML = '';
    if (!('caches' in window)) {
      box.appendChild(el('p', null, t('offlineNoCache')));
      return;
    }
    caches.open(DATA_CACHE).then(function (cache) {
      var jobs = S.manifest.commentaries.map(function (c) {
        var files = offlineFiles(c);
        return Promise.all(files.map(function (f) {
          return cache.match(f).then(function (r) { return !!r; }).catch(function () { return false; });
        })).then(function (flags) {
          return { c: c, total: files.length, saved: flags.filter(Boolean).length };
        });
      });
      return Promise.all(jobs);
    }).then(function (states) {
      box.innerHTML = '';
      states.forEach(function (st) {
        var full = st.total && st.saved >= st.total;
        var row = el('button', 'offline-row');
        row.type = 'button';
        row.appendChild(el('b', null, cShort(st.c)));
        row.appendChild(el('span', null, full ? t('offlineSaved') :
          (st.saved ? t('offlinePartial', { saved: st.saved, total: st.total }) : t('offlineSize', { mb: st.c.sizeMB || '?' }))));
        if (full) row.classList.add('done');
        row.addEventListener('click', function () { startOffline([st.c]); });
        box.appendChild(row);
      });
      var all = el('button', 'offline-all');
      all.type = 'button';
      all.textContent = t('offlineSaveAll', { mb: offlineTotalMB() });
      all.addEventListener('click', function () { startOffline(S.manifest.commentaries); });
      box.appendChild(all);
      var clear = el('button', 'offline-all');
      clear.type = 'button';
      clear.textContent = t('offlineClear');
      clear.style.color = '#9a3b2f';
      clear.style.borderColor = '#e7cfc9';
      clear.addEventListener('click', function () {
        caches.delete(DATA_CACHE).then(function () { renderOffline(); toast(t('offlineCleared')); });
      });
      box.appendChild(clear);
    }).catch(function () {});
  }

  function bindInstall() {
    var btn = $('installBtn');
    if (!btn) return;
    var isStandalone = false;
    try {
      isStandalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
      if (typeof navigator !== 'undefined' && navigator.standalone) isStandalone = true;
    } catch (e) {}
    if (isStandalone) { btn.hidden = true; }
    var on = function (type, fn) { if (typeof window.addEventListener === 'function') window.addEventListener(type, fn); };
    var prompt = null;
    on('beforeinstallprompt', function (e) {
      e.preventDefault();
      prompt = e;
      btn.hidden = false;
      btn.textContent = t('offlineInstall');
    });
    btn.addEventListener('click', function () {
      if (!prompt) return;
      prompt.prompt();
      prompt.userChoice.then(function () { prompt = null; btn.hidden = true; });
    });
    on('appinstalled', function () { btn.hidden = true; });
  }

  /* ---------------------------------------------------------------- 시작 */
  function start() {
    if (S.started) return;
    S.started = true;
    S.lang = initialLang();
    bind();
    bindInstall();
    applyStatic();
    renderOnlineState();
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('online', renderOnlineState);
      window.addEventListener('offline', renderOnlineState);
    }
    if (!window.__OFFLINE_EDITION__ && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
    if (typeof pdfjsLib !== 'undefined') {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    }
    fetch('data/manifest.json').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (m) {
      S.manifest = m;
      renderHome();
    }).catch(function (e) {
      $('commentaryList').textContent = t('toastDataFail', { msg: e.message });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

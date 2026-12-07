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
    upload: { file: null, pdf: null, index: null, key: null, front: null },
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
      uploadKicker: '직접 PDF 올리기',
      uploadName: 'PDF 주석 올리기',
      uploadMeta: '내장 목차로 1초 만에 책·장을 인덱싱합니다',
      footnote: '모든 문서는 이 브라우저 안에서 만들어집니다. 올린 PDF는 서버로 전송되지 않습니다.',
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
      toastPdfOnly: 'PDF 파일만 올릴 수 있습니다.',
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
      bibleKicker: '성경 본문 · 5개 역본',
      bibleName: '성경 본문 (역본 파일)',
      bibleMeta: 'BHS · ESV · 개역개정 · NA28 · 새번역을 실시간으로 가져와 Word로 저장합니다',
      bibleTitle: '성경 본문',
      bibleTag: '5개 역본',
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
      uploadKicker: 'Upload your own PDF',
      uploadName: 'Upload a commentary PDF',
      uploadMeta: 'Indexes books and chapters in a second from the built-in outline',
      footnote: 'Everything is created inside this browser. Uploaded PDFs are never sent to a server.',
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
      toastPdfOnly: 'Only PDF files can be uploaded.',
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
      bibleKicker: 'Bible text · 5 versions',
      bibleName: 'Bible text (version files)',
      bibleMeta: 'Fetches BHS · ESV · NKRV · NA28 · RNKSV live and saves them as Word files',
      bibleTitle: 'Bible text',
      bibleTag: '5 versions',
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
      uploadKicker: 'uploadKicker', uploadName: 'uploadName', uploadMeta: 'uploadMeta',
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

  /* 업로드 PDF 의 책 목록 (성경 순서로 아는 책 먼저, 나머지는 뒤에) */
  function renderUploadBooks(index) {
    var idxName = S.lang === 'en' && CE.hasKorean(index.name) ? t('uploadedPdf') : index.name;
    var total = index.books.reduce(function (a, b) { return a + b.chapters.length; }, 0);
    setHeader(idxName + t('chooseBook'), t('uploadIndexed', { n: index.books.length }));
    var info = $('bookInfo');
    info.innerHTML = '';
    info.appendChild(el('h2', idxName));
    info.appendChild(el('p', null, t('foundChapters', { n: total })));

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
        btn.appendChild(document.createTextNode(b.name));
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
    S.chapters = b.chapters.map(function (c) { return { n: c.n, label: c.label, start: c.start, end: c.end }; });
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
      return b.name || t('uploadedPdf');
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

  function fileName(ext) {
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
          var heading = (c.n === 0 || !c.n) ? (c.label || (bookName() + ' ' + t('intro'))) : (bookName() + ' ' + t('chLabel', { n: c.n }));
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

  function textIndex(pdf, onProgress) {
    var total = Math.min(pdf.numPages, 600);
    var pages = [];
    var chain = Promise.resolve();
    for (var p = 1; p <= total; p++) {
      (function (p) {
        chain = chain.then(function () {
          return pdf.getPage(p).then(function (page) {
            return page.getTextContent().then(function (tc) {
              var text = CE.itemsToText(tc.items).slice(0, 2500);
              /* 앞부분의 목차 페이지는 장 표제가 아니라 차례라서 인덱스에서 뺀다 */
              if (p <= 40 && isTocLikeText(CE.itemsToLines(tc.items).slice(0, 2000))) return;
              pages.push({ page: p, text: text });
              if (onProgress && p % 20 === 0) onProgress(p, total);
            });
          }).catch(function () {});
        });
      })(p);
    }
    return chain.then(function () { return CE.indexFromText(pages); });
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

  function handleFile(file) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      toast(t('toastPdfOnly')); return;
    }
    S.source = 'upload';
    S.commentary = null;
    if (file.size > 90 * 1024 * 1024) {
      toast(t('toastBigFile', { size: fmtBytes(file.size) }), 3500);
    }
    busy(true, t('busyPdf'));
    var kind = 'outline';
    loadPdf(file).then(function (pdf) {
      S.upload.file = file;
      S.upload.pdf = pdf;
      busy(true, t('busyOutline'));
      return outlineToToc(pdf, function (n) { busy(true, t('busyOutlineN', { n: n })); }).then(function (toc) {
        var books = null;
        if (toc && toc.length) books = CE.indexFromOutline(toc);
        if (!books || !books.length) {
          kind = 'text';
          busy(true, t('busyNoOutline'));
          return textIndex(pdf, function (p, total) { busy(true, t('busyPages', { page: p, total: total })); })
            .then(function (b) { books = b; return b; });
        }
        return books;
      }).then(function (books) {
        busy(false);
        if (!books || !books.length) {
          toast(t('toastNoIndex'), 5000);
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
        S.upload = { file: f, pdf: pdf, index: rec, key: rec.key, front: rec.front || null };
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
              out.push(CE.itemsToText(tc.items));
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
      if ($('screenBible') && !$('screenBible').hidden) {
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

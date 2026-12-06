/* ============================================================================
 * 성경 본문(역본) — 공용 로직 (브라우저 + 테스트 양쪽에서 사용)
 *  - 본문 입력 해석(한국어·영어 책 이름·약어·절 범위·장 범위)
 *  - 역본 5종 정의(BHS · ESV · 개역개정 · NA28 · 새번역)와 출판사 사이트 주소
 *  - 출판사 페이지 HTML(DOMParser 문서) → 장(Chapter) 구조로 파싱
 *  - 역본별 Word(.docx) 문서 · 절별 비교표 문서 생성 (CE 의 OOXML 도우미 사용)
 *  - Jina Reader 를 통한 실시간 가져오기(1.2초 간격 · 동시 3개 · 1회 재시도)
 * 의존성 없음(ES5 문법). 브라우저에서는 window.BV, 테스트에서는 전역 BV.
 * ========================================================================== */
var BV = (function () {
  'use strict';

  /* ------------------------------------------------------- 성경 66권 */
  /* [USFM, 한글 이름, 한글 약어, 영어 이름, biblehub 주소 이름, 구약/신약] */
  var BOOKS = [
    ['GEN', '창세기', '창', 'Genesis', 'genesis', 'OT'],
    ['EXO', '출애굽기', '출', 'Exodus', 'exodus', 'OT'],
    ['LEV', '레위기', '레', 'Leviticus', 'leviticus', 'OT'],
    ['NUM', '민수기', '민', 'Numbers', 'numbers', 'OT'],
    ['DEU', '신명기', '신', 'Deuteronomy', 'deuteronomy', 'OT'],
    ['JOS', '여호수아', '수', 'Joshua', 'joshua', 'OT'],
    ['JDG', '사사기', '삿', 'Judges', 'judges', 'OT'],
    ['RUT', '룻기', '룻', 'Ruth', 'ruth', 'OT'],
    ['1SA', '사무엘상', '삼상', '1 Samuel', '1_samuel', 'OT'],
    ['2SA', '사무엘하', '삼하', '2 Samuel', '2_samuel', 'OT'],
    ['1KI', '열왕기상', '왕상', '1 Kings', '1_kings', 'OT'],
    ['2KI', '열왕기하', '왕하', '2 Kings', '2_kings', 'OT'],
    ['1CH', '역대상', '대상', '1 Chronicles', '1_chronicles', 'OT'],
    ['2CH', '역대하', '대하', '2 Chronicles', '2_chronicles', 'OT'],
    ['EZR', '에스라', '스', 'Ezra', 'ezra', 'OT'],
    ['NEH', '느헤미야', '느', 'Nehemiah', 'nehemiah', 'OT'],
    ['EST', '에스더', '에', 'Esther', 'esther', 'OT'],
    ['JOB', '욥기', '욥', 'Job', 'job', 'OT'],
    ['PSA', '시편', '시', 'Psalms', 'psalms', 'OT'],
    ['PRO', '잠언', '잠', 'Proverbs', 'proverbs', 'OT'],
    ['ECC', '전도서', '전', 'Ecclesiastes', 'ecclesiastes', 'OT'],
    ['SNG', '아가', '아', 'Song of Songs', 'songs', 'OT'],
    ['ISA', '이사야', '사', 'Isaiah', 'isaiah', 'OT'],
    ['JER', '예레미야', '렘', 'Jeremiah', 'jeremiah', 'OT'],
    ['LAM', '예레미야애가', '애', 'Lamentations', 'lamentations', 'OT'],
    ['EZK', '에스겔', '겔', 'Ezekiel', 'ezekiel', 'OT'],
    ['DAN', '다니엘', '단', 'Daniel', 'daniel', 'OT'],
    ['HOS', '호세아', '호', 'Hosea', 'hosea', 'OT'],
    ['JOL', '요엘', '욜', 'Joel', 'joel', 'OT'],
    ['AMO', '아모스', '암', 'Amos', 'amos', 'OT'],
    ['OBA', '오바댜', '옵', 'Obadiah', 'obadiah', 'OT'],
    ['JON', '요나', '욘', 'Jonah', 'jonah', 'OT'],
    ['MIC', '미가', '미', 'Micah', 'micah', 'OT'],
    ['NAM', '나훔', '나', 'Nahum', 'nahum', 'OT'],
    ['HAB', '하박국', '합', 'Habakkuk', 'habakkuk', 'OT'],
    ['ZEP', '스바냐', '습', 'Zephaniah', 'zephaniah', 'OT'],
    ['HAG', '학개', '학', 'Haggai', 'haggai', 'OT'],
    ['ZEC', '스가랴', '슥', 'Zechariah', 'zechariah', 'OT'],
    ['MAL', '말라기', '말', 'Malachi', 'malachi', 'OT'],
    ['MAT', '마태복음', '마', 'Matthew', 'matthew', 'NT'],
    ['MRK', '마가복음', '막', 'Mark', 'mark', 'NT'],
    ['LUK', '누가복음', '눅', 'Luke', 'luke', 'NT'],
    ['JHN', '요한복음', '요', 'John', 'john', 'NT'],
    ['ACT', '사도행전', '행', 'Acts', 'acts', 'NT'],
    ['ROM', '로마서', '롬', 'Romans', 'romans', 'NT'],
    ['1CO', '고린도전서', '고전', '1 Corinthians', '1_corinthians', 'NT'],
    ['2CO', '고린도후서', '고후', '2 Corinthians', '2_corinthians', 'NT'],
    ['GAL', '갈라디아서', '갈', 'Galatians', 'galatians', 'NT'],
    ['EPH', '에베소서', '엡', 'Ephesians', 'ephesians', 'NT'],
    ['PHP', '빌립보서', '빌', 'Philippians', 'philippians', 'NT'],
    ['COL', '골로새서', '골', 'Colossians', 'colossians', 'NT'],
    ['1TH', '데살로니가전서', '살전', '1 Thessalonians', '1_thessalonians', 'NT'],
    ['2TH', '데살로니가후서', '살후', '2 Thessalonians', '2_thessalonians', 'NT'],
    ['1TI', '디모데전서', '딤전', '1 Timothy', '1_timothy', 'NT'],
    ['2TI', '디모데후서', '딤후', '2 Timothy', '2_timothy', 'NT'],
    ['TIT', '디도서', '딛', 'Titus', 'titus', 'NT'],
    ['PHM', '빌레몬서', '몬', 'Philemon', 'philemon', 'NT'],
    ['HEB', '히브리서', '히', 'Hebrews', 'hebrews', 'NT'],
    ['JAS', '야고보서', '약', 'James', 'james', 'NT'],
    ['1PE', '베드로전서', '벧전', '1 Peter', '1_peter', 'NT'],
    ['2PE', '베드로후서', '벧후', '2 Peter', '2_peter', 'NT'],
    ['1JN', '요한1서', '요일', '1 John', '1_john', 'NT'],
    ['2JN', '요한2서', '요이', '2 John', '2_john', 'NT'],
    ['3JN', '요한3서', '요삼', '3 John', '3_john', 'NT'],
    ['JUD', '유다서', '유', 'Jude', 'jude', 'NT'],
    ['REV', '요한계시록', '계', 'Revelation', 'revelation', 'NT']
  ];

  var BOOK_BY_CODE = {};
  for (var bi = 0; bi < BOOKS.length; bi++) {
    BOOK_BY_CODE[BOOKS[bi][0]] = {
      code: BOOKS[bi][0], ko: BOOKS[bi][1], abbr: BOOKS[bi][2],
      en: BOOKS[bi][3], hub: BOOKS[bi][4], testament: BOOKS[bi][5]
    };
  }

  /* 대한성서공회는 요나서를 'jnh' 로 쓴다 */
  var BSKOREA_CODE = {};
  for (var bk in BOOK_BY_CODE) {
    if (!Object.prototype.hasOwnProperty.call(BOOK_BY_CODE, bk)) continue;
    BSKOREA_CODE[bk] = bk.toLowerCase();
  }
  BSKOREA_CODE.JON = 'jnh';

  function normName(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[\s._]/g, '').toLowerCase();
  }

  var ALIAS = {};
  (function () {
    var i, rows = BOOKS;
    for (i = 0; i < rows.length; i++) {
      var b = BOOK_BY_CODE[rows[i][0]];
      var names = [b.code, b.ko, b.abbr, b.en, b.hub];
      for (var j = 0; j < names.length; j++) ALIAS[normName(names[j])] = b.code;
    }
    var extra = {
      '출애굽': 'EXO', '시': 'PSA', '시편': 'PSA', 'psalm': 'PSA', 'ps': 'PSA',
      '아가서': 'SNG', 'songofsolomon': 'SNG', 'song': 'SNG', '애가': 'LAM',
      '요한일서': '1JN', '요한이서': '2JN', '요한삼서': '3JN', '요1': '1JN', '요2': '2JN', '요3': '3JN',
      '계시록': 'REV', 'jnh': 'JON', 'gn': 'GEN', 'mt': 'MAT', 'mk': 'MRK', 'lk': 'LUK', 'jn': 'JHN',
      'gen': 'GEN', 'ex': 'EXO', 'exod': 'EXO', 'lev': 'LEV', 'num': 'NUM', 'deut': 'DEU', 'dt': 'DEU',
      'josh': 'JOS', 'judg': 'JDG', 'jdgs': 'JDG', '1sam': '1SA', '2sam': '2SA', '1kgs': '1KI', '2kgs': '2KI',
      '1chr': '1CH', '2chr': '2CH', 'neh': 'NEH', 'esth': 'EST', 'psa': 'PSA', 'pss': 'PSA',
      'prov': 'PRO', 'eccl': 'ECC', 'eccles': 'ECC', 'qoh': 'ECC', 'songofsongs': 'SNG', 'canticles': 'SNG',
      'isa': 'ISA', 'jer': 'JER', 'lam': 'LAM', 'ezek': 'EZK', 'dan': 'DAN', 'hos': 'HOS', 'obad': 'OBA',
      'jonah': 'JON', 'mic': 'MIC', 'nah': 'NAM', 'hab': 'HAB', 'zeph': 'ZEP', 'hag': 'HAG', 'zech': 'ZEC',
      'mal': 'MAL', 'matt': 'MAT', 'mrk': 'MRK', 'luk': 'LUK', 'jhn': 'JHN', 'rom': 'ROM',
      '1cor': '1CO', '2cor': '2CO', 'gal': 'GAL', 'eph': 'EPH', 'phil': 'PHP', 'col': 'COL',
      '1thess': '1TH', '2thess': '2TH', '1tim': '1TI', '2tim': '2TI', 'tit': 'TIT', 'philem': 'PHM', 'phlm': 'PHM',
      'heb': 'HEB', 'jas': 'JAS', '1pet': '1PE', '2pet': '2PE', '1jn': '1JN', '2jn': '2JN', '3jn': '3JN',
      '1john': '1JN', '2john': '2JN', '3john': '3JN', 'rev': 'REV', 'revelations': 'REV'
    };
    for (var k in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, k)) ALIAS[normName(k)] = extra[k];
    }
  })();

  function findBook(name) {
    var code = ALIAS[normName(name)];
    return code ? BOOK_BY_CODE[code] : null;
  }

  /* ---------------------------------------------------------- 역본 5종 */
  /*
   * site      : 'bskorea'(대한성서공회) | 'biblehub' | 'diebibel'(독일성서공회)
   *             | 'dthc'(외국어 17역본, v1 미지원 — 확장 지점)
   * code      : 그 사이트의 역본 코드   testament: OT | NT | ALL
   * lang      : he(히브리어) | el(헬라어) | en | ko
   * fileBook  : 한국어판 파일 이름에 쓸 책 이름 'en' | 'ko'
   * style     : paragraph(문단형) | verse(한 절씩)
   */
  var VERSIONS = [
    { no: '01', key: 'BHS', name: 'BHS', nameEn: 'BHS', site: 'diebibel', code: 'BHS',
      testament: 'OT', lang: 'he', fileBook: 'en', style: 'paragraph', def: true },
    { no: '02', key: 'ESV', name: 'ESV', nameEn: 'ESV', site: 'biblehub', code: 'esv',
      testament: 'ALL', lang: 'en', fileBook: 'en', style: 'paragraph', def: true },
    { no: '03', key: 'GAE', name: '개역개정', nameEn: 'NKRV', site: 'bskorea', code: 'GAE',
      testament: 'ALL', lang: 'ko', fileBook: 'ko', style: 'verse', def: true },
    { no: '04', key: 'NA28', name: 'NA28', nameEn: 'NA28', site: 'diebibel', code: 'NA28',
      testament: 'NT', lang: 'el', fileBook: 'ko', style: 'paragraph', def: true },
    { no: '05', key: 'SAENEW', name: '새번역', nameEn: 'RNKSV', site: 'bskorea', code: 'SAENEW',
      testament: 'ALL', lang: 'ko', fileBook: 'ko', style: 'verse', def: true }
  ];
  var VERSION_BY_KEY = {};
  for (var vi = 0; vi < VERSIONS.length; vi++) VERSION_BY_KEY[VERSIONS[vi].key] = VERSIONS[vi];

  /* 화면에 보여 줄 긴 이름 */
  var FULL_NAMES = {
    BHS: { ko: 'BHS (히브리어)', en: 'BHS (Biblia Hebraica Stuttgartensia)' },
    ESV: { ko: 'ESV', en: 'ESV (English Standard Version)' },
    GAE: { ko: '개역개정', en: 'NKRV (New Korean Revised Version)' },
    NA28: { ko: 'NA28 (헬라어)', en: 'NA28 (Nestle-Aland 28th ed.)' },
    SAENEW: { ko: '새번역', en: 'RNKSV (Revised New Korean Standard Version)' }
  };

  /* ------------------------------------------------------- 화면·문서 문자열 */
  var STR = {
    ko: {
      ot: '구약', nt: '신약',
      footnotes: '각주',
      cmpTitle: '본문 비교', cmpVerse: '절', cmpSources: '출처', cmpFile: '비교',
      srcBskorea: '출처: 대한성서공회 (www.bskorea.or.kr)',
      srcEsv: 'ESV Text Edition® (2016). 출처: biblehub.com',
      srcDiebibel: '출처: 독일성서공회 (www.die-bibel.de)',
      errFormat: '본문 형식을 알 수 없습니다: ‘{text}’ (예: 창세기 12, 창 12:1-9, 마 1)',
      errBook: '책 이름을 찾을 수 없습니다: ‘{name}’',
      errCross: '장을 넘어가는 절 범위는 지원하지 않습니다. 장 단위로 입력해 주십시오 (예: 창 12-13).',
      errOrder: '끝 장이 시작 장보다 앞에 있습니다.',
      errConnect: '사이트에 연결하지 못했습니다 ({host}). 인터넷 연결을 확인하거나 잠시 뒤 다시 시도해 주십시오.',
      errStatus: '사이트가 응답하지 않습니다 ({host}, 상태 코드 {code})',
      errEmpty: '본문을 받아오지 못했습니다 ({host}). 잠시 뒤 다시 시도해 주십시오.',
      errBskArea: '대한성서공회 페이지에서 본문 영역을 찾지 못했습니다.',
      errBskNone: '대한성서공회 페이지에서 절을 하나도 찾지 못했습니다. 장 번호를 확인해 주십시오.',
      errDbbArea: 'die-bibel.de 페이지에서 본문을 찾지 못했습니다. 사이트 구조가 바뀌었거나 없는 장일 수 있습니다.',
      errDbbNone: 'die-bibel.de에서 절을 하나도 찾지 못했습니다.',
      errBhArea: 'Bible Hub 페이지에서 본문 영역을 찾지 못했습니다.',
      errBhNone: 'Bible Hub 페이지에서 절을 하나도 찾지 못했습니다.',
      errChapter: '{name} {chap}장을 출판사 사이트에서 찾지 못했습니다. 장 번호를 확인해 주십시오.',
      errOffline: '지금은 본문을 가져올 수 없습니다. 인터넷 연결을 확인해 주십시오.'
    },
    en: {
      ot: 'Old Testament', nt: 'New Testament',
      footnotes: 'Footnotes',
      cmpTitle: 'Comparison', cmpVerse: 'v.', cmpSources: 'Sources', cmpFile: 'Comparison',
      srcBskorea: 'Source: Korean Bible Society (www.bskorea.or.kr)',
      srcEsv: 'ESV Text Edition® (2016). Source: biblehub.com',
      srcDiebibel: 'Source: German Bible Society (www.die-bibel.de)',
      errFormat: 'Cannot read this passage: ‘{text}’ (e.g. Genesis 12, Gen 12:1-9, Matt 1)',
      errBook: 'Unknown book name: ‘{name}’',
      errCross: 'Verse ranges across chapters are not supported. Please enter whole chapters (e.g. Gen 12-13).',
      errOrder: 'The last chapter comes before the first chapter.',
      errConnect: 'Could not connect to the website ({host}). Please check your connection and try again.',
      errStatus: 'The website did not respond properly ({host}, status code {code})',
      errEmpty: 'Could not get the text ({host}). Please try again in a moment.',
      errBskArea: 'Could not find the text area on the Korean Bible Society page.',
      errBskNone: 'No verses were found on the Korean Bible Society page. Please check the chapter number.',
      errDbbArea: 'Could not find the text on die-bibel.de. The site may have changed, or the chapter may not exist.',
      errDbbNone: 'No verses were found on die-bibel.de.',
      errBhArea: 'Could not find the text area on the Bible Hub page.',
      errBhNone: 'No verses were found on the Bible Hub page.',
      errChapter: 'Chapter {chap} of {name} was not found on the publisher’s site. Please check the chapter number.',
      errOffline: 'The text cannot be fetched right now. Please check your internet connection.'
    }
  };

  function t(key, lang, vars) {
    var table = STR[lang === 'en' ? 'en' : 'ko'];
    var s = table[key];
    if (s === undefined) s = STR.ko[key];
    if (s === undefined) return key;
    if (vars) {
      for (var k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) s = s.split('{' + k + '}').join(String(vars[k]));
      }
    }
    return s;
  }

  function err(key, lang, vars) {
    var e = new Error(t(key, lang, vars));
    e.bvKey = key;
    return e;
  }

  function vname(v, lang) {
    return (lang === 'en' ? (v.nameEn || v.name) : v.name);
  }

  function fullName(v, lang) {
    var f = FULL_NAMES[v.key];
    return f ? f[lang === 'en' ? 'en' : 'ko'] : vname(v, lang);
  }

  function enBookName(book, single) {
    if (book.code === 'PSA' && single) return 'Psalm';
    return book.en;
  }

  /* 문서·파일 이름에 쓸 책 이름 */
  function bookName(book, version, passage, lang) {
    var single = !!(passage && passage.chapFrom === passage.chapTo);
    if (lang === 'en') return enBookName(book, single);
    if (version && version.fileBook === 'en') return enBookName(book, single);
    return book.ko;
  }

  /* ---------------------------------------------------- 본문 입력 해석 */
  function Passage(book, chapFrom, chapTo, vFrom, vTo) {
    this.book = book;
    this.chapFrom = chapFrom;
    this.chapTo = chapTo;
    this.vFrom = vFrom === undefined ? null : vFrom;
    this.vTo = vTo === undefined ? null : vTo;
  }
  Passage.prototype.chapters = function () {
    var out = [];
    for (var c = this.chapFrom; c <= this.chapTo; c++) out.push(c);
    return out;
  };
  Passage.prototype.label = function (sep) {
    sep = sep === undefined ? ' ' : sep;
    if (this.chapFrom !== this.chapTo) return this.chapFrom + '-' + this.chapTo;
    if (this.vFrom !== null) {
      var v = (this.vFrom === this.vTo) ? String(this.vFrom) : (this.vFrom + '-' + this.vTo);
      return this.chapFrom + sep + v;
    }
    return String(this.chapFrom);
  };

  var PASSAGE_RE = new RegExp(
    '^\\s*([1-3]?\\s*[^\\d:]+?)\\s*' +          // 책 이름
    '(\\d+)\\s*(?:장)?\\s*' +                    // 시작 장
    '(?:(?::|장)\\s*(\\d+)\\s*절?)?\\s*' +        // 시작 절
    '(?:[-~–]\\s*(\\d+)\\s*(?:장)?\\s*' +         // 끝 장
    '(?:(?::|장)\\s*(\\d+))?\\s*절?)?\\s*$'
  );

  function parsePassage(text, lang) {
    var raw = String(text === null || text === undefined ? '' : text).trim();
    var q = raw.split('장 ').join('장').split('：').join(':');
    q = q.replace(/(\d+)\s*장\s*(\d+)/g, '$1:$2');
    q = q.split('절').join('').split('장').join('');
    var m = PASSAGE_RE.exec(q);
    if (!m) return { ok: false, error: t('errFormat', lang, { text: raw }) };
    var book = findBook(m[1]);
    if (!book) return { ok: false, error: t('errBook', lang, { name: String(m[1]).trim() }) };
    var c1 = parseInt(m[2], 10);
    var v1 = m[3] ? parseInt(m[3], 10) : null;
    var c2raw = m[4];
    var v2raw = m[5];
    if (v1 !== null && c2raw && !v2raw) {
      return { ok: true, passage: new Passage(book, c1, c1, v1, parseInt(c2raw, 10)) };
    }
    if (v1 !== null && c2raw && v2raw) {
      if (parseInt(c2raw, 10) !== c1) return { ok: false, error: t('errCross', lang) };
      return { ok: true, passage: new Passage(book, c1, c1, v1, parseInt(v2raw, 10)) };
    }
    if (v1 !== null) return { ok: true, passage: new Passage(book, c1, c1, v1, v1) };
    if (c2raw) {
      var c2 = parseInt(c2raw, 10);
      if (c2 < c1) return { ok: false, error: t('errOrder', lang) };
      return { ok: true, passage: new Passage(book, c1, c2) };
    }
    return { ok: true, passage: new Passage(book, c1, c1) };
  }

  function passageText(passage, lang, sep) {
    return bookName(passage.book, null, passage, lang) + ' ' + passage.label(sep === undefined ? ':' : sep);
  }

  function verseOk(passage, chap, verse) {
    if (passage.vFrom === null || verse === null || verse === undefined) return true;
    return verse >= passage.vFrom && verse <= passage.vTo;
  }

  function versionsFor(testament) {
    var out = [];
    for (var i = 0; i < VERSIONS.length; i++) {
      var v = VERSIONS[i];
      if (v.testament === 'ALL' || v.testament === testament) out.push(v);
    }
    return out;
  }

  /* ---------------------------------------------------- 출판사 사이트 주소 */
  function sourceUrl(v, book, chap) {
    if (v.site === 'bskorea') {
      return 'https://www.bskorea.or.kr/bible/korbibReadpage.php?version=' + v.code +
        '&book=' + (BSKOREA_CODE[book.code] || book.code.toLowerCase()) +
        '&chap=' + chap + '&sec=1';
    }
    if (v.site === 'biblehub') {
      return 'https://biblehub.com/' + v.code + '/' + book.hub + '/' + chap + '.htm';
    }
    if (v.site === 'diebibel') {
      return 'https://www.die-bibel.de/en/bible/' + v.code + '/' + book.code + '.' + chap;
    }
    /* dthc(외국어 17역본)는 POST 전용이라 브라우저 경로에서는 지원하지 않는다.
       확장 지점: 여기에 주소를 만들고 parseChapter 에 파서를 더하면 된다. */
    return '';
  }

  function jinaUrl(url) {
    return 'https://r.jina.ai/' + url;
  }

  /* ----------------------------------------------------- Chapter 구조 */
  function Seg(kind, text, verse, style) {
    this.kind = kind;              /* v | t | fn | br */
    this.text = text || '';
    this.verse = (verse === undefined) ? null : verse;
    this.style = style || null;    /* divine | indent */
  }
  function Block(kind, text, segs, css) {
    this.kind = kind;              /* heading | para | blank */
    this.text = text || '';
    this.segs = segs || [];
    this.css = css || null;
  }
  function Chapter(url) {
    this.url = url;
    this.heading = '';
    this.blocks = [];
    this.footnotes = [];
    this.copyright = '';
  }

  /* ---------------------------------------------------- DOM 작은 도우미 */
  function tagOf(el) {
    return String((el && (el.tagName || el.nodeName)) || '').toLowerCase();
  }
  function classOf(el) {
    if (!el || !el.getAttribute) return '';
    return el.getAttribute('class') || '';
  }
  function hasClass(el, c) {
    return (' ' + classOf(el) + ' ').indexOf(' ' + c + ' ') >= 0;
  }
  function textOf(el) {
    return el ? (el.textContent || '') : '';
  }
  function trimText(s) {
    return String(s === null || s === undefined ? '' : s).replace(/^\s+|\s+$/g, '');
  }
  function cleanText(s) {
    var x = String(s === null || s === undefined ? '' : s)
      .replace(/\u00a0/g, ' ').replace(/\r/g, '');
    return x.replace(/[ \t\n]+/g, ' ');
  }
  function childElements(el) {
    var out = [], ns = (el && el.childNodes) || [];
    for (var i = 0; i < ns.length; i++) if (ns[i].nodeType === 1) out.push(ns[i]);
    return out;
  }
  function elementsInOrder(root) {
    var out = [];
    (function walk(el) {
      var ns = (el && el.childNodes) || [];
      for (var i = 0; i < ns.length; i++) {
        var n = ns[i];
        if (n.nodeType === 1) { out.push(n); walk(n); }
      }
    })(root);
    return out;
  }
  function directChild(el, tag, cls) {
    var ns = el.childNodes || [];
    for (var i = 0; i < ns.length; i++) {
      var n = ns[i];
      if (n.nodeType !== 1) continue;
      if (tag && tagOf(n) !== tag) continue;
      if (cls && !hasClass(n, cls)) continue;
      return n;
    }
    return null;
  }
  function ancestorWith(node, tags, cls) {
    var p = node ? node.parentNode : null;
    while (p && p.nodeType === 1) {
      var okTag = !tags || tags.indexOf(tagOf(p)) >= 0;
      if (okTag && (!cls || hasClass(p, cls))) return p;
      p = p.parentNode;
    }
    return null;
  }

  function tidySegs(segs) {
    var out = [], i;
    for (i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (s.kind === 't') {
        if (!s.text) continue;
        if (out.length && out[out.length - 1].kind === 't' &&
            out[out.length - 1].style === s.style && out[out.length - 1].verse === s.verse) {
          out[out.length - 1].text += s.text;
          continue;
        }
      }
      out.push(s);
    }
    for (i = 0; i < out.length; i++) {
      if (out[i].kind === 't') out[i].text = out[i].text.replace(/ {2,}/g, ' ');
    }
    for (i = 1; i < out.length; i++) {
      if (out[i].style === 'indent' && out[i - 1].kind === 'v') {
        var tmp = out[i - 1]; out[i - 1] = out[i]; out[i] = tmp;
      }
    }
    for (i = 0; i < out.length; i++) {
      var cur = out[i];
      if (cur.kind !== 't' || cur.style === 'indent') continue;
      var prev = i ? out[i - 1] : null;
      var next = (i + 1 < out.length) ? out[i + 1] : null;
      if (!prev || prev.kind === 'br' || prev.kind === 'v' || prev.style === 'indent') {
        cur.text = cur.text.replace(/^\s+/, '');
      }
      if (!next || next.kind === 'br') cur.text = cur.text.replace(/\s+$/, '');
    }
    var keep = [];
    for (i = 0; i < out.length; i++) {
      if (out[i].kind === 't' && out[i].text === '') continue;
      keep.push(out[i]);
    }
    return keep;
  }

  /* -------------------------------- 1) 대한성서공회 (개역개정 · 새번역) */
  function bskoreaSegs(el, verse, segs, ch, notes) {
    var ns = el.childNodes || [];
    for (var i = 0; i < ns.length; i++) {
      var n = ns[i];
      if (n.nodeType === 3) {
        if (ancestorWith(n, ['a'], 'comment')) continue;
        segs.push(new Seg('t', cleanText(n.nodeValue), verse));
      } else if (n.nodeType === 1) {
        if (tagOf(n) === 'a' && hasClass(n, 'comment')) {
          var mark = trimText(cleanText(textOf(n)));
          segs.push(new Seg('fn', mark, verse));
          var oc = n.getAttribute('onclick') || '';
          var mid = /'(D_[^']+)'/.exec(oc);
          if (mid && notes[mid[1]] !== undefined) ch.footnotes.push([mark, verse, notes[mid[1]]]);
          continue;
        }
        bskoreaSegs(n, verse, segs, ch, notes);
      }
    }
  }

  /* 장 제목에서 장 번호 뽑기 ('제 12 장', 'Genesis 12', 'Psalm 23' …) */
  function chapterFromHeading(text) {
    var m = /(\d+)\s*[장편]?\s*$/.exec(trimText(text));
    return m ? parseInt(m[1], 10) : null;
  }

  function checkChapter(ch, book, chap, lang) {
    var n = chapterFromHeading(ch.heading);
    if (n !== null && n !== chap) {
      throw err('errChapter', lang, { name: (lang === 'en' ? book.en : book.ko), chap: chap });
    }
  }

  function parseBskorea(doc, book, chap, url, lang) {
    var root = doc.querySelector('#tdBible1') || doc.querySelector('.bible_read');
    if (!root) throw err('errBskArea', lang);
    var ch = new Chapter(url);
    var num = root.querySelector('font.chapNum');
    ch.heading = num ? trimText(cleanText(textOf(num))) : ('제 ' + chap + ' 장');
    checkChapter(ch, book, chap, lang);

    var els = elementsInOrder(root);
    for (var i = 0; i < els.length; i++) {
      var el = els[i], tg = tagOf(el);
      if (tg === 'font' && hasClass(el, 'smallTitle')) {
        ch.blocks.push(new Block('heading', trimText(cleanText(textOf(el)))));
        continue;
      }
      if (tg === 'h') {
        /* 시편 표제: 첫 절(span/div)이 나오기 전까지의 글자만 */
        var partsText = '';
        var ns = el.childNodes || [];
        for (var j = 0; j < ns.length; j++) {
          var c = ns[j];
          if (c.nodeType === 1 && (tagOf(c) === 'span' || tagOf(c) === 'div')) break;
          partsText += (c.nodeType === 1 ? textOf(c) : (c.nodeValue || ''));
        }
        var title = trimText(cleanText(partsText));
        if (title) ch.blocks.push(new Block('heading', title, null, 'psalm-title'));
        continue;
      }
      if (tg !== 'span') continue;
      var nEl = directChild(el, 'span', 'number');
      if (!nEl) continue;
      var vm = /^\d+/.exec(trimText(cleanText(textOf(nEl))));
      var verse = vm ? parseInt(vm[0], 10) : null;
      if (nEl.parentNode) nEl.parentNode.removeChild(nEl);

      /* 각주 내용(숨겨진 div.D2) 모으기 */
      var notes = {};
      var ds = el.querySelectorAll('div.D2');
      for (var d = 0; d < ds.length; d++) {
        notes[ds[d].getAttribute('id')] = trimText(cleanText(textOf(ds[d])));
        if (ds[d].parentNode) ds[d].parentNode.removeChild(ds[d]);
      }
      var segs = [new Seg('v', String(verse), verse)];
      bskoreaSegs(el, verse, segs, ch, notes);
      ch.blocks.push(new Block('para', '', tidySegs(segs)));
    }
    for (var p = 0; p < ch.blocks.length; p++) {
      if (ch.blocks[p].kind === 'para') return finishChapter(ch, lang, 'bskorea');
    }
    throw err('errBskNone', lang);
  }

  /* ------------------------------- 2) 독일성서공회 die-bibel.de (BHS · NA28) */
  var DBB_SKIP = ['bible-f', 'bible-x', 'bible-note', 'bible-fn'];

  function diebibelSegs(el, holder, segs) {
    var ns = el.childNodes || [];
    for (var i = 0; i < ns.length; i++) {
      var n = ns[i];
      if (n.nodeType === 1) {
        if (tagOf(n) === 'sub' && hasClass(n, 'v')) {
          var m = /^\d+/.exec(trimText(textOf(n)));
          if (m) {
            holder.verse = parseInt(m[0], 10);
            segs.push(new Seg('v', m[0], holder.verse));
          }
        }
        diebibelSegs(n, holder, segs);
        continue;
      }
      if (n.nodeType !== 3) continue;
      if (ancestorWith(n, ['sub'])) continue;
      var skip = false;
      for (var s = 0; s < DBB_SKIP.length; s++) {
        if (ancestorWith(n, [DBB_SKIP[s]])) { skip = true; break; }
      }
      if (skip) continue;
      if (!ancestorWith(n, ['span'], 'verse')) continue;
      segs.push(new Seg('t', cleanText(n.nodeValue), holder.verse));
    }
  }

  function parseDiebibel(doc, book, chap, url, lang) {
    var chapEl = doc.querySelector('ibep-bible-chapter') || doc.body || doc;
    var content = chapEl.querySelector('ibep-render-bible-content');
    if (!content) throw err('errDbbArea', lang);
    var ch = new Chapter(url);
    var h1 = chapEl.querySelector('h1');
    ch.heading = h1 ? trimText(cleanText(textOf(h1))) : (book.en + ' ' + chap);
    checkChapter(ch, book, chap, lang);

    var box = content.querySelector('div') || content;
    var units = childElements(box);
    var inlineVerses = false;
    for (var u = 0; u < units.length; u++) {
      if (tagOf(units[u]) === 'bible-v' || (tagOf(units[u]) === 'span' && hasClass(units[u], 'verse'))) {
        inlineVerses = true;
        break;
      }
    }
    if (inlineVerses) units = [box];

    var holder = { verse: null };
    for (var i = 0; i < units.length; i++) {
      var unit = units[i];
      var p0 = unit.querySelector ? unit.querySelector('p') : null;
      var css = p0 ? classOf(p0) : '';
      if (!css && tagOf(unit).indexOf('bible-') === 0) css = tagOf(unit).slice(6);
      if (css === 'b' || !trimText(cleanText(textOf(unit)))) {
        ch.blocks.push(new Block('blank', '', null, css));
        continue;
      }
      if (/^(s\d?|ms\d?|mr|d|sp)$/.test(css)) {
        ch.blocks.push(new Block('heading', trimText(cleanText(textOf(unit))), null, css));
        continue;
      }
      var segs = [];
      diebibelSegs(unit, holder, segs);
      ch.blocks.push(new Block('para', '', tidySegs(segs), css));
    }
    while (ch.blocks.length && ch.blocks[0].kind === 'blank') ch.blocks.shift();
    while (ch.blocks.length && ch.blocks[ch.blocks.length - 1].kind === 'blank') ch.blocks.pop();
    for (var p = 0; p < ch.blocks.length; p++) {
      if (ch.blocks[p].kind === 'para') {
        var cp = doc.querySelector('div.bible-copyright');
        ch.copyright = cp ? trimText(cleanText(textOf(cp))) : '';
        return finishChapter(ch, lang, 'diebibel');
      }
    }
    throw err('errDbbNone', lang);
  }

  /* --------------------------------------------- 3) Bible Hub (ESV) */
  function biblehubWalk(node, holder, segs) {
    var ns = node.childNodes || [];
    for (var i = 0; i < ns.length; i++) {
      var c = ns[i];
      if (c.nodeType === 3) {
        segs.push(new Seg('t', cleanText(c.nodeValue), holder.verse));
        continue;
      }
      if (c.nodeType !== 1) continue;
      var tg = tagOf(c);
      if (tg === 'span' && hasClass(c, 'reftext')) {
        var m = /\d+/.exec(textOf(c));
        if (m) {
          holder.verse = parseInt(m[0], 10);
          segs.push(new Seg('v', m[0], holder.verse));
        }
      } else if (tg === 'span' && hasClass(c, 'footnote')) {
        segs.push(new Seg('fn', trimText(textOf(c)), holder.verse));
      } else if (tg === 'span' && (hasClass(c, 'crossref') || hasClass(c, 'cross'))) {
        /* 관주는 넣지 않는다 */
      } else if (tg === 'span' && hasClass(c, 'divine-name')) {
        segs.push(new Seg('t', cleanText(textOf(c)), holder.verse, 'divine'));
      } else if (tg === 'br') {
        segs.push(new Seg('br', '', holder.verse));
      } else if (tg === 'span' && hasClass(c, 'indent')) {
        segs.push(new Seg('t', '\u2003\u2003', holder.verse, 'indent'));
        biblehubWalk(c, holder, segs);
      } else {
        biblehubWalk(c, holder, segs);
      }
    }
  }

  function parseBiblehub(doc, book, chap, url, lang) {
    var root = doc.querySelector('div.chap');
    if (!root) throw err('errBhArea', lang);
    var ch = new Chapter(url);
    ch.heading = book.en + ' ' + chap;
    var holder = { verse: null };
    var ps = root.querySelectorAll('p, subheading');
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (ancestorWith(p, ['span'], 'mainfootnotes')) continue;
      var css = classOf(p);
      if (tagOf(p) === 'subheading') {
        ch.blocks.push(new Block('heading', trimText(cleanText(textOf(p))), null, 'psalm-title'));
        continue;
      }
      if (/heading|hdg/.test(css)) {
        ch.blocks.push(new Block('heading', trimText(cleanText(textOf(p))), null, css));
        continue;
      }
      var segs = [];
      biblehubWalk(p, holder, segs);
      segs = tidySegs(segs);
      if (segs.length) ch.blocks.push(new Block('para', '', segs, css));
    }

    /* 각주: <span class="footnotesbot">a</span> <span class="fnverse">1</span> Or …<br> */
    var fn = root.querySelector('span.mainfootnotes');
    if (fn) {
      var cur = null, ns = fn.childNodes || [];
      for (var k = 0; k < ns.length; k++) {
        var c = ns[k];
        if (c.nodeType === 1 && hasClass(c, 'footnotesbot')) {
          cur = [trimText(textOf(c)), null, ''];
          ch.footnotes.push(cur);
        } else if (c.nodeType === 1 && hasClass(c, 'fnverse') && cur) {
          var m = /\d+/.exec(textOf(c));
          if (m) cur[1] = parseInt(m[0], 10);
        } else if (c.nodeType === 1 && tagOf(c) === 'br') {
          cur = null;
        } else if (cur) {
          cur[2] += (c.nodeType === 1 ? textOf(c) : (c.nodeValue || ''));
        }
      }
      var notes = [];
      for (var f = 0; f < ch.footnotes.length; f++) {
        var row = ch.footnotes[f];
        notes.push([row[0], row[1], trimText(cleanText(row[2]))]);
      }
      ch.footnotes = notes;
    }
    for (var p2 = 0; p2 < ch.blocks.length; p2++) {
      if (ch.blocks[p2].kind === 'para') return finishChapter(ch, lang, 'biblehub');
    }
    throw err('errBhNone', lang);
  }

  var SRCFOR = {
    bskorea: 'srcBskorea',
    biblehub: 'srcEsv'
  };

  function finishChapter(ch, lang, site) {
    if (!ch.copyright) ch.copyright = t(SRCFOR[site] || 'srcDiebibel', lang);
    return ch;
  }

  /* 사이트별 파서 호출 */
  function parseChapter(site, doc, book, chap, url, lang) {
    if (site === 'bskorea') return parseBskorea(doc, book, chap, url, lang);
    if (site === 'biblehub') return parseBiblehub(doc, book, chap, url, lang);
    if (site === 'diebibel') return parseDiebibel(doc, book, chap, url, lang);
    throw err('errDbbArea', lang);
  }

  /* ------------------------------------------------ 절 범위만 남기기 */
  function filterChapter(blocks, passage, chap) {
    var out = [], i, j;
    if (passage.vFrom === null) return blocks.slice(0);
    for (i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.kind !== 'para') { out.push(b); continue; }
      var segs = [];
      for (j = 0; j < b.segs.length; j++) {
        if (verseOk(passage, chap, b.segs[j].verse)) segs.push(b.segs[j]);
      }
      while (segs.length && segs[0].kind === 'br') segs.shift();
      var hasText = false;
      for (j = 0; j < segs.length; j++) if (segs[j].kind === 't') { hasText = true; break; }
      if (hasText) out.push(new Block(b.kind, b.text, segs, b.css));
    }
    var cleaned = [];
    for (i = 0; i < out.length; i++) {
      var x = out[i];
      if (x.kind === 'heading' || x.kind === 'blank') {
        var laterPara = false;
        for (j = i + 1; j < out.length; j++) if (out[j].kind === 'para') { laterPara = true; break; }
        if (!laterPara) continue;
        if (x.kind === 'heading') {
          var nxt = null;
          for (j = i + 1; j < out.length; j++) if (out[j].kind !== 'blank') { nxt = out[j]; break; }
          if (nxt && nxt.kind === 'heading' && nxt.css === x.css) continue;
        }
        if (x.kind === 'blank' && (!cleaned.length || cleaned[cleaned.length - 1].kind === 'blank')) continue;
      }
      cleaned.push(x);
    }
    return cleaned;
  }

  /* ------------------------------------------------------ 문서 서식 값 */
  var BASE_FONT = 'Malgun Gothic';
  var BASE_SIZE = 11;
  var LINE = 312;                 /* 줄 간격 1.3 (240 × 1.3) */
  var FONT_BY_LANG = {
    he: ['SBL Hebrew', 14], el: ['SBL Greek', 12], ko: [BASE_FONT, 11], en: [BASE_FONT, 11]
  };
  var COLOR_VERSE = '2E5CB8', COLOR_HEAD = '1F2A44', COLOR_GRAY = '808080';
  var A4W = 11906, A4H = 16838;
  var MAR_SIDE = 1247, MAR_TOP = 1134;   /* 2.2cm / 2.0cm */
  var HALF = function (pt) { return Math.round(pt * 2); };

  function runText(text, opts) {
    opts = opts || {};
    return CE.wpRun({
      text: text, bold: opts.bold, italic: opts.italic, smallCaps: opts.smallCaps,
      color: opts.color, size: opts.size, sizeCs: opts.sizeCs,
      font: opts.font || BASE_FONT, eastAsia: BASE_FONT, cs: opts.font || BASE_FONT,
      superscript: opts.superscript, rtl: opts.rtl
    });
  }

  function writeSegs(version, segs, rtl, bodyFont, bodySize) {
    var x = '', i;
    for (i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (s.kind === 'v') {
        if (version.style === 'verse') {
          x += runText(s.text + '  ', { bold: true, size: HALF(BASE_SIZE), color: COLOR_VERSE, rtl: rtl });
        } else {
          var vs = rtl ? 18 : 16;
          x += runText(s.text, { bold: true, size: vs, sizeCs: vs, color: COLOR_VERSE, superscript: true, rtl: rtl });
          if (rtl) x += runText('\u200f', { size: vs, sizeCs: vs, rtl: true });
        }
      } else if (s.kind === 'fn') {
        x += runText(s.text, { size: 16, color: COLOR_GRAY, superscript: true });
      } else if (s.kind === 'br') {
        x += CE.wpRun({ br: true });
      } else {
        x += runText(s.text, {
          smallCaps: s.style === 'divine', font: bodyFont, size: bodySize, rtl: rtl
        });
      }
    }
    return x;
  }

  /* ------------------------------------------- 역본 문서 본문 XML 만들기 */
  function buildVersionBody(version, passage, chapters, lang) {
    var book = passage.book;
    var bname = bookName(book, version, passage, lang);
    var rtl = version.lang === 'he';
    var f = FONT_BY_LANG[version.lang] || [BASE_FONT, BASE_SIZE];
    var bodyFont = f[0], bodySize = HALF(f[1]);
    var textFont = (version.lang === 'he' || version.lang === 'el') ? BASE_FONT : bodyFont;
    var parts = [], i, j;

    parts.push(CE.wpPara({ after: 200, line: LINE },
      runText(vname(version, lang).replace(/_/g, ' ') + ' ' + bname + ' ' + passage.label(':'),
        { bold: true, size: 32, color: COLOR_HEAD })));

    for (i = 0; i < chapters.length; i++) {
      var chap = chapters[i][0], ch = chapters[i][1];
      var blocks = filterChapter(ch.blocks, passage, chap);
      var heading = ch.heading;
      if (lang === 'en') heading = enBookName(book, true) + ' ' + chap;
      else if (version.site === 'bskorea') heading = book.ko + ' ' + chap + '장';
      parts.push(CE.wpPara({ before: 120, after: 160, line: LINE, align: rtl ? 'right' : null },
        runText(heading, { bold: true, size: 26, color: COLOR_HEAD })));

      for (j = 0; j < blocks.length; j++) {
        var b = blocks[j];
        if (b.kind === 'heading') {
          var isRef = b.css === 'ref';
          parts.push(CE.wpPara({ before: 160, after: 80, line: LINE, align: rtl ? 'right' : null },
            runText(b.text, {
              bold: !isRef, size: isRef ? 20 : HALF(BASE_SIZE),
              color: isRef ? COLOR_GRAY : COLOR_HEAD, font: textFont
            })));
        } else if (b.kind === 'blank') {
          parts.push(CE.wpPara({ after: 0, line: LINE }, ''));
        } else {
          var po = { after: version.style === 'verse' ? 40 : 120, line: LINE, bidi: rtl, align: rtl ? 'right' : null };
          var css = b.css || '';
          if (css.charAt(0) === 'q') {
            var level = css.length > 1 && /\d/.test(css.charAt(1)) ? parseInt(css.charAt(1), 10) : 1;
            if (rtl) po.indRight = 340 * level;
            else po.indLeft = 340 * level;
          }
          parts.push(CE.wpPara(po, writeSegs(version, b.segs, rtl, bodyFont, bodySize)));
        }
      }

      /* 각주 */
      var notes = [];
      for (j = 0; j < ch.footnotes.length; j++) {
        if (verseOk(passage, chap, ch.footnotes[j][1])) notes.push(ch.footnotes[j]);
      }
      if (notes.length) {
        var label = (version.lang === 'ko' && lang === 'ko') ? '각주' : t('footnotes', lang);
        parts.push(CE.wpPara({ before: 200, after: 40, line: LINE },
          runText(label, { bold: true, size: 20, color: COLOR_GRAY })));
        for (j = 0; j < notes.length; j++) {
          var note = notes[j];
          var head = note[1] ? (note[0] + ' (' + chap + ':' + note[1] + ') ') : (note[0] + ' ');
          parts.push(CE.wpPara({ after: 0, line: LINE },
            runText(head, { bold: true, size: 19, color: COLOR_GRAY }) +
            runText(note[2], { size: 19, color: COLOR_GRAY, font: textFont })));
        }
      }
    }

    /* 출처·주소 */
    var cps = [];
    for (i = 0; i < chapters.length; i++) {
      var cp = chapters[i][1].copyright;
      if (cp && cps.indexOf(cp) < 0) cps.push(cp);
    }
    var srcXml = '';
    for (i = 0; i < cps.length; i++) {
      if (i) srcXml += CE.wpRun({ br: true });
      srcXml += runText(cps[i], { size: 17, color: COLOR_GRAY });
    }
    parts.push(CE.wpPara({ before: 280, after: 0, line: LINE }, srcXml));
    for (i = 0; i < chapters.length; i++) {
      parts.push(CE.wpPara({ after: 0, line: LINE },
        runText(chapters[i][1].url, { size: 16, color: COLOR_GRAY })));
    }
    return parts.join('');
  }

  function versionDocx(version, passage, chapters, lang) {
    var body = buildVersionBody(version, passage, chapters, lang);
    var bname = bookName(passage.book, version, passage, lang);
    return CE.docxFromBody(body, {
      sectPr: CE.wpSection({ w: A4W, h: A4H, top: MAR_TOP, bottom: MAR_TOP, left: MAR_SIDE, right: MAR_SIDE }),
      title: vname(version, lang).replace(/_/g, ' ') + ' ' + bname + ' ' + passage.label(':'),
      subject: 'Bible text · ' + vname(version, lang),
      author: 'Bible Versions'
    });
  }

  /* ------------------------------------------------- 비교표 문서 만들기 */
  var SIZE_BY_COLS = { 1: 11, 2: 10.5, 3: 10, 4: 9.5, 5: 9, 6: 8.5 };

  function verseMap(ch, passage, chap) {
    var verses = {}, heads = {}, pendingHead = null, i, j;
    if (!ch) return { verses: verses, heads: heads };
    var blocks = filterChapter(ch.blocks, passage, chap);
    for (i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.kind === 'heading') {
        pendingHead = pendingHead ? (pendingHead + ' · ' + b.text) : b.text;
        continue;
      }
      if (b.kind !== 'para') continue;
      for (j = 0; j < b.segs.length; j++) {
        var s = b.segs[j];
        if (s.verse === null || s.kind === 'v' || s.kind === 'fn') {
          if (s.kind === 'v' && pendingHead && s.verse !== null) {
            if (!heads[s.verse]) heads[s.verse] = pendingHead;
            pendingHead = null;
          }
          continue;
        }
        if (s.kind === 'br') {
          if (!verses[s.verse]) verses[s.verse] = [];
          verses[s.verse].push(s);
          continue;
        }
        if (s.style === 'indent') continue;
        if (!verses[s.verse]) verses[s.verse] = [];
        verses[s.verse].push(s);
      }
    }
    for (var v in verses) {
      if (!Object.prototype.hasOwnProperty.call(verses, v)) continue;
      var segs = verses[v];
      while (segs.length && segs[0].kind === 'br') segs.shift();
      while (segs.length && segs[segs.length - 1].kind === 'br') segs.pop();
    }
    return { verses: verses, heads: heads };
  }

  function tc(width, inner, opts) {
    opts = opts || {};
    var pr = '<w:tcPr><w:tcW w:w="' + width + '" w:type="dxa"/>';
    if (opts.span) pr += '<w:gridSpan w:val="' + opts.span + '"/>';
    if (opts.fill) pr += '<w:shd w:val="clear" w:color="auto" w:fill="' + opts.fill + '"/>';
    if (opts.vAlign) pr += '<w:vAlign w:val="' + opts.vAlign + '"/>';
    pr += '</w:tcPr>';
    return '<w:tc>' + pr + inner + '</w:tc>';
  }

  function tr(cellsXml, opts) {
    opts = opts || {};
    var pr = '';
    if (opts.header) pr += '<w:tblHeader/>';
    if (opts.noSplit !== false) pr += '<w:cantSplit/>';
    return '<w:tr>' + (pr ? '<w:trPr>' + pr + '</w:trPr>' : '') + cellsXml + '</w:tr>';
  }

  function tableOpen(widths) {
    var total = 0, i;
    for (i = 0; i < widths.length; i++) total += widths[i];
    var x = '<w:tbl><w:tblPr><w:tblW w:w="' + total + '" w:type="dxa"/>' +
      '<w:jc w:val="center"/><w:tblBorders>';
    var sides = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'];
    for (i = 0; i < sides.length; i++) {
      x += '<w:' + sides[i] + ' w:val="single" w:sz="4" w:space="0" w:color="C9CFDB"/>';
    }
    x += '</w:tblBorders><w:tblLayout w:type="fixed"/>' +
      '<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/>' +
      '<w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar>' +
      '</w:tblPr><w:tblGrid>';
    for (i = 0; i < widths.length; i++) x += '<w:gridCol w:w="' + widths[i] + '"/>';
    x += '</w:tblGrid>';
    return x;
  }

  function buildComparisonBody(items, passage, lang) {
    var n = items.length;
    var landscape = n >= 4;
    var pageW = landscape ? A4H : A4W;
    var pageH = landscape ? A4W : A4H;
    var margin = 850;                       /* 1.5cm */
    var usable = pageW - margin * 2;
    var parts = [], i, j;
    var bname = bookName(passage.book, null, passage, lang);

    parts.push(CE.wpPara({ after: 40, line: LINE },
      runText(t('cmpTitle', lang) + ' · ' + bname + ' ' + passage.label(':'),
        { bold: true, size: 30, color: COLOR_HEAD })));
    var names = [];
    for (i = 0; i < items.length; i++) names.push(vname(items[i][0], lang).replace(/_/g, ' '));
    parts.push(CE.wpPara({ after: 160, line: LINE },
      runText(names.join('  ·  '), { size: 19, color: COLOR_GRAY })));

    var size = SIZE_BY_COLS[n] || 8.5;
    var vcol = 510;
    var colW = Math.floor((usable - vcol) / n);
    var widths = [vcol];
    for (i = 0; i < n; i++) widths.push(colW);

    var chaps = passage.chapters();
    for (var ci = 0; ci < chaps.length; ci++) {
      var chap = chaps[ci];
      var maps = [], allVerses = {}, verseList = [];
      for (i = 0; i < items.length; i++) {
        var lookup = null;
        for (j = 0; j < items[i][1].length; j++) {
          if (items[i][1][j][0] === chap) { lookup = items[i][1][j][1]; break; }
        }
        var mp = verseMap(lookup, passage, chap);
        maps.push(mp);
        for (var key in mp.verses) {
          if (!Object.prototype.hasOwnProperty.call(mp.verses, key)) continue;
          if (!allVerses[key]) { allVerses[key] = 1; verseList.push(parseInt(key, 10)); }
        }
      }
      verseList.sort(function (a, b) { return a - b; });
      if (!verseList.length) continue;
      if (chaps.length > 1) {
        parts.push(CE.wpPara({ before: 160, after: 80, line: LINE },
          runText(bname + ' ' + chap, { bold: true, size: 24, color: COLOR_HEAD })));
      }

      var rows = '';
      /* 머리 줄 */
      var hdr = tc(widths[0], CE.wpPara({ align: 'center', line: 300 },
        runText(t('cmpVerse', lang), { bold: true, size: 17, color: COLOR_HEAD })), { fill: 'EAF0FB' });
      for (i = 0; i < n; i++) {
        hdr += tc(widths[i + 1], CE.wpPara({ align: 'center', line: 300 },
          runText(names[i], { bold: true, size: 19, color: COLOR_HEAD })), { fill: 'EAF0FB' });
      }
      rows += tr(hdr, { header: true });

      for (var vi2 = 0; vi2 < verseList.length; vi2++) {
        var verseNum = verseList[vi2];
        var headText = null;
        for (i = 0; i < maps.length; i++) {
          if (maps[i].heads[verseNum]) { headText = maps[i].heads[verseNum]; break; }
        }
        if (headText) {
          rows += tr(tc(usable, CE.wpPara({ line: 300 },
            runText(headText, { bold: true, size: 19, color: COLOR_HEAD })), { span: n + 1, fill: 'F3F4F7' }));
        }
        var cells = tc(widths[0], CE.wpPara({ align: 'center', line: 300 },
          runText(String(verseNum), { bold: true, size: 18, color: COLOR_VERSE })));
        for (i = 0; i < n; i++) {
          var ver = items[i][0];
          var f = FONT_BY_LANG[ver.lang] || [BASE_FONT, 11];
          var fsize = HALF(size + (f[1] - 11) * 0.8);
          var vrtl = ver.lang === 'he';
          var segs = maps[i].verses[verseNum] || [];
          var inner = '';
          for (j = 0; j < segs.length; j++) {
            var s = segs[j];
            if (s.kind === 'br') { inner += CE.wpRun({ br: true }); continue; }
            inner += runText(s.text, {
              font: f[0], size: fsize, smallCaps: s.style === 'divine', rtl: vrtl
            });
          }
          cells += tc(widths[i + 1], CE.wpPara({ line: 300, bidi: vrtl, align: vrtl ? 'right' : null }, inner));
        }
        rows += tr(cells);
      }
      parts.push(tableOpen(widths) + rows + '</w:tbl>');
      parts.push(CE.wpPara({ after: 0, line: 240 }, ''));
    }

    /* 출처 */
    var seen = [];
    for (i = 0; i < items.length; i++) {
      for (j = 0; j < items[i][1].length; j++) {
        var cp = items[i][1][j][1].copyright;
        if (cp && seen.indexOf(cp) < 0) seen.push(cp);
      }
    }
    parts.push(CE.wpPara({ before: 200, after: 0, line: LINE },
      runText(t('cmpSources', lang) + ': ' + seen.join('  /  '), { size: 16, color: COLOR_GRAY })));

    return {
      body: parts.join(''),
      sectPr: CE.wpSection({
        w: pageW, h: pageH, orient: landscape ? 'landscape' : null,
        top: margin, bottom: margin, left: margin, right: margin
      })
    };
  }

  function comparisonDocx(items, passage, lang) {
    var built = buildComparisonBody(items, passage, lang);
    var bname = bookName(passage.book, null, passage, lang);
    return CE.docxFromBody(built.body, {
      sectPr: built.sectPr,
      title: t('cmpTitle', lang) + ' · ' + bname + ' ' + passage.label(':'),
      subject: 'Bible comparison',
      author: 'Bible Versions'
    });
  }

  /* ------------------------------------------------------- 파일 이름 */
  function safeFile(s) {
    return String(s).replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_')
      .replace(/_+/g, '_').replace(/^_+|_+$/g, '').slice(0, 120);
  }

  function versionFileName(version, passage, lang) {
    var b = bookName(passage.book, version, passage, lang);
    return safeFile(version.no + '_' + vname(version, lang) + '_' + b + '_' + passage.label('_')) + '.docx';
  }

  function comparisonFileName(passage, lang) {
    var b = bookName(passage.book, null, passage, lang);
    return safeFile('00_' + t('cmpFile', lang) + '_' + b + '_' + passage.label('_')) + '.docx';
  }

  /* ======================================================================
   * 가져오기 — Jina Reader 로 출판사 페이지 HTML 을 받아 파싱한다.
   *   · 요청 시작 간격 1.2초 이상, 동시 3개, 실패하면 4초 뒤 한 번 더
   *   · (역본·장)마다 한 번씩, 결과는 세션 메모리에 캐시
   * ==================================================================== */
  var RATE_MS = 1200;
  var CONCURRENT = 3;
  var RETRY_MS = 4000;

  var _queue = [], _active = 0, _lastStart = 0, _pumping = false;
  var _htmlCache = {};
  var _chapterCache = {};

  function schedule(fn) {
    return new Promise(function (resolve, reject) {
      _queue.push({ fn: fn, resolve: resolve, reject: reject });
      pump();
    });
  }

  function pump() {
    if (_pumping) return;
    if (!_queue.length) return;
    if (_active >= CONCURRENT) return;
    var wait = _lastStart + RATE_MS - Date.now();
    if (wait > 0) {
      _pumping = true;
      setTimeout(function () { _pumping = false; pump(); }, wait);
      return;
    }
    var job = _queue.shift();
    _active++;
    _lastStart = Date.now();
    Promise.resolve().then(job.fn).then(function (v) {
      _active--; job.resolve(v); pump();
    }, function (e) {
      _active--; job.reject(e); pump();
    });
    pump();
  }

  function hostOf(url) {
    var m = /^https?:\/\/([^\/]+)/.exec(url);
    return m ? m[1] : url;
  }

  function getHtmlOnce(url, lang) {
    return fetch(url, { headers: { 'X-Return-Format': 'html' } }).then(function (r) {
      if (!r.ok) throw err('errStatus', lang, { host: hostOf(url), code: r.status });
      return r.text();
    }).then(function (html) {
      if (!html || !/<(html|body|table|div|p)[\s>]/i.test(html)) {
        throw err('errEmpty', lang, { host: hostOf(url) });
      }
      return html;
    }, function (e) {
      if (e && e.bvKey) throw e;
      throw err('errConnect', lang, { host: hostOf(url) });
    });
  }

  function delay(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }

  function getHtml(url, lang) {
    if (_htmlCache[url]) return _htmlCache[url];
    var p = schedule(function () {
      return getHtmlOnce(url, lang).catch(function (first) {
        return delay(RETRY_MS).then(function () { return getHtmlOnce(url, lang); })
          .catch(function () { throw first; });
      });
    });
    _htmlCache[url] = p;
    p.catch(function () { delete _htmlCache[url]; });
    return p;
  }

  /* 한 역본·한 장 가져오기 → Chapter */
  function fetchChapter(version, book, chap, lang) {
    var key = version.site + ':' + version.code + ':' + book.code + ':' + chap;
    if (_chapterCache[key]) return _chapterCache[key];
    var url = sourceUrl(version, book, chap);
    if (!url) {
      return Promise.reject(err('errEmpty', lang, { host: version.site }));
    }
    var p = getHtml(jinaUrl(url), lang).then(function (html) {
      if (typeof DOMParser === 'undefined') throw err('errEmpty', lang, { host: hostOf(url) });
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var ch = parseChapter(version.site, doc, book, chap, url, lang);
      return ch;
    });
    _chapterCache[key] = p;
    p.catch(function () { delete _chapterCache[key]; });
    return p;
  }

  /* 여러 역본·여러 장 한꺼번에. 결과: [{version, ok, chapters:[[장, Chapter]], error}] */
  function fetchVersions(versions, passage, lang, onProgress) {
    var chaps = passage.chapters();
    var total = versions.length * chaps.length;
    var done = 0;
    var results = [];
    var chains = [];
    for (var i = 0; i < versions.length; i++) {
      (function (v) {
        var rec = { version: v, ok: true, chapters: [], error: '' };
        results.push(rec);
        var chain = Promise.resolve();
        var failed = false;
        for (var c = 0; c < chaps.length; c++) {
          (function (chap) {
            chain = chain.then(function () {
              if (failed) { done++; return; }
              if (onProgress) onProgress({ phase: 'start', version: v, chap: chap, done: done, total: total });
              return fetchChapter(v, passage.book, chap, lang).then(function (ch) {
                rec.chapters.push([chap, ch]);
                done++;
                if (onProgress) onProgress({ phase: 'done', version: v, chap: chap, done: done, total: total });
              }, function (e) {
                failed = true;
                rec.ok = false;
                rec.error = (e && e.message) ? e.message : String(e);
                rec.chapters = [];
                done++;
                if (onProgress) onProgress({
                  phase: 'fail', version: v, chap: chap, error: rec.error, done: done, total: total
                });
              });
            });
          })(chaps[c]);
        }
        chains.push(chain);
      })(versions[i]);
    }
    return Promise.all(chains).then(function () {
      for (var r = 0; r < results.length; r++) {
        results[r].chapters.sort(function (a, b) { return a[0] - b[0]; });
      }
      return results;
    });
  }

  /* 비교표 열 순서: 원어 → 한국어 → 영어 (원본 app.py 와 같음) */
  function comparisonOrder(versions, keys) {
    var order = { he: 0, el: 0, ko: 1, en: 2 };
    var picked = [];
    for (var i = 0; i < versions.length; i++) {
      if (keys.indexOf(versions[i].key) >= 0) picked.push(versions[i]);
    }
    picked.sort(function (a, b) {
      var oa = order[a.lang] === undefined ? 3 : order[a.lang];
      var ob = order[b.lang] === undefined ? 3 : order[b.lang];
      if (oa !== ob) return oa - ob;
      return parseInt(a.no, 10) - parseInt(b.no, 10);
    });
    return picked.slice(0, 5);
  }

  function clearCache() {
    _htmlCache = {};
    _chapterCache = {};
  }

  /* ---------------------------------------------------------------- 공개 */
  return {
    BOOKS: BOOKS,
    BOOK_BY_CODE: BOOK_BY_CODE,
    VERSIONS: VERSIONS,
    VERSION_BY_KEY: VERSION_BY_KEY,
    FULL_NAMES: FULL_NAMES,
    STR: STR,
    t: t,
    findBook: findBook,
    parsePassage: parsePassage,
    passageText: passageText,
    verseOk: verseOk,
    versionsFor: versionsFor,
    vname: vname,
    fullName: fullName,
    bookName: bookName,
    sourceUrl: sourceUrl,
    jinaUrl: jinaUrl,
    parseChapter: parseChapter,
    chapterFromHeading: chapterFromHeading,
    filterChapter: filterChapter,
    tidySegs: tidySegs,
    verseMap: verseMap,
    buildVersionBody: buildVersionBody,
    versionDocx: versionDocx,
    buildComparisonBody: buildComparisonBody,
    comparisonDocx: comparisonDocx,
    versionFileName: versionFileName,
    comparisonFileName: comparisonFileName,
    safeFile: safeFile,
    fetchChapter: fetchChapter,
    fetchVersions: fetchVersions,
    comparisonOrder: comparisonOrder,
    clearCache: clearCache,
    _caches: function () { return { html: _htmlCache, chapters: _chapterCache }; }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = BV;

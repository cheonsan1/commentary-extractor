/* ============================================================================
 * 성경 본문(역본) — 공용 로직 (브라우저 + 테스트 양쪽에서 사용)
 *  - 본문 입력 해석(한국어·영어 책 이름·약어·절 범위·장 범위)
 *  - 역본 6종 정의(BHS · ESV · 개역개정 · NA28 · 새번역 · 태국어 표준역 THSV11)와 원문 사이트 주소
 *  - 원문 페이지 HTML/JSON(DOMParser 문서) → 장(Chapter) 구조로 파싱
 *  - BHS: catholiclibrary.org(BHS) → 안 되거나 빠진 곳은 bolls.life(WLC)로 폴백,
 *         히브리어 원문 장·절 번호를 한국어 성경 번호에 맞춰 준다(versification 표).
 *  - NA28: bolls.life JSON 직접 호출(CORS 허용). THSV11: bible.com(YouVersion).
 *  - 역본별 Word(.docx) 문서 · 절별 비교표 문서 생성 (CE 의 OOXML 도우미 사용)
 *  - Jina Reader 를 통한 실시간 가져오기(분당 한도 안에서 간격을 두고 · 1회 재시도)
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

  /* ---------------------------------------------------------- 역본 6종 */
  /*
   * site      : 'bskorea'(대한성서공회) | 'biblehub' | 'cathlib'(catholiclibrary.org BHS,
   *             bolls.life WLC 폴백) | 'bolls'(bolls.life JSON) | 'biblecom'(bible.com / YouVersion)
   * code      : 그 사이트의 역본 코드   testament: OT | NT | ALL
   * lang      : he(히브리어) | el(헬라어) | en | ko | th(태국어)
   * fileBook  : 한국어판 파일 이름에 쓸 책 이름 'en' | 'ko'
   * style     : paragraph(문단형) | verse(한 절씩)
   */
  var VERSIONS = [
    { no: '01', key: 'BHS', name: 'BHS', nameEn: 'BHS', site: 'cathlib', code: 'BHS',
      testament: 'OT', lang: 'he', fileBook: 'en', style: 'paragraph', def: true },
    { no: '02', key: 'ESV', name: 'ESV', nameEn: 'ESV', site: 'biblehub', code: 'esv',
      testament: 'ALL', lang: 'en', fileBook: 'en', style: 'paragraph', def: true },
    { no: '03', key: 'GAE', name: '개역개정', nameEn: 'NKRV', site: 'bskorea', code: 'GAE',
      testament: 'ALL', lang: 'ko', fileBook: 'ko', style: 'verse', def: true },
    { no: '04', key: 'NA28', name: 'NA28', nameEn: 'NA28', site: 'bolls', code: 'NA28',
      testament: 'NT', lang: 'el', fileBook: 'ko', style: 'paragraph', def: true },
    { no: '05', key: 'SAENEW', name: '새번역', nameEn: 'RNKSV', site: 'bskorea', code: 'SAENEW',
      testament: 'ALL', lang: 'ko', fileBook: 'ko', style: 'verse', def: true },
    { no: '06', key: 'THSV11', name: '태국어 표준역', nameEn: 'THSV11', site: 'biblecom', code: 'THSV11',
      testament: 'ALL', lang: 'th', fileBook: 'ko', style: 'paragraph', def: false }
  ];
  var VERSION_BY_KEY = {};
  for (var vi = 0; vi < VERSIONS.length; vi++) VERSION_BY_KEY[VERSIONS[vi].key] = VERSIONS[vi];

  /* 화면에 보여 줄 긴 이름 */
  var FULL_NAMES = {
    BHS: { ko: 'BHS (히브리어)', en: 'BHS (Biblia Hebraica Stuttgartensia)' },
    ESV: { ko: 'ESV', en: 'ESV (English Standard Version)' },
    GAE: { ko: '개역개정', en: 'NKRV (New Korean Revised Version)' },
    NA28: { ko: 'NA28 (헬라어)', en: 'NA28 (Nestle-Aland 28th ed.)' },
    SAENEW: { ko: '새번역', en: 'RNKSV (Revised New Korean Standard Version)' },
    THSV11: { ko: '태국어 표준역 (THSV11)', en: 'THSV11 (Thai Standard Version 2011)' }
  };

  /* ------------------------------------------------------- 화면·문서 문자열 */
  var STR = {
    ko: {
      ot: '구약', nt: '신약',
      footnotes: '각주',
      cmpTitle: '본문 비교', cmpVerse: '절', cmpSources: '출처', cmpFile: '비교',
      srcBskorea: '출처: 대한성서공회 (www.bskorea.or.kr)',
      srcEsv: 'ESV Text Edition® (2016). 출처: biblehub.com',
      srcBhs: '출처: BHS (Biblia Hebraica Stuttgartensia) · catholiclibrary.org',
      srcWlc: '출처: WLC (Westminster Leningrad Codex) · bolls.life',
      srcNa28: '출처: NA28 (Nestle-Aland 28th ed.) · bolls.life',
      srcThsv: '태국어 표준역 THSV11 (© Thailand Bible Society, 출처: bible.com / YouVersion)',
      errFormat: '본문 형식을 알 수 없습니다: ‘{text}’ (예: 창세기 12, 창 12:1-9, 마 1)',
      errBook: '책 이름을 찾을 수 없습니다: ‘{name}’',
      errCross: '장을 넘어가는 절 범위는 지원하지 않습니다. 장 단위로 입력해 주십시오 (예: 창 12-13).',
      errOrder: '끝 장이 시작 장보다 앞에 있습니다.',
      errConnect: '사이트에 연결하지 못했습니다 ({host}). 인터넷 연결을 확인하거나 잠시 뒤 다시 시도해 주십시오.',
      errStatus: '사이트가 응답하지 않습니다 ({host}, 상태 코드 {code})',
      errEmpty: '본문을 받아오지 못했습니다 ({host}). 잠시 뒤 다시 시도해 주십시오.',
      errBskArea: '대한성서공회 페이지에서 본문 영역을 찾지 못했습니다.',
      errBskNone: '대한성서공회 페이지에서 절을 하나도 찾지 못했습니다. 장 번호를 확인해 주십시오.',
      errBhsArea: 'catholiclibrary.org 페이지에서 본문을 찾지 못했습니다. 사이트 구조가 바뀌었거나 없는 장일 수 있습니다.',
      errBhsNone: 'catholiclibrary.org에서 절을 하나도 찾지 못했습니다.',
      errWlcNone: 'bolls.life(WLC)에서 절을 하나도 찾지 못했습니다.',
      errNaArea: 'bolls.life에서 본문을 받지 못했습니다. 잠시 뒤 다시 시도해 주십시오.',
      errNaNone: 'bolls.life에서 절을 하나도 찾지 못했습니다.',
      errYvArea: 'bible.com 페이지에서 본문을 찾지 못했습니다. 장 번호를 확인해 주십시오.',
      errYvNone: 'bible.com 페이지에서 절을 하나도 찾지 못했습니다.',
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
      srcBhs: 'Source: BHS (Biblia Hebraica Stuttgartensia) · catholiclibrary.org',
      srcWlc: 'Source: WLC (Westminster Leningrad Codex) · bolls.life',
      srcNa28: 'Source: NA28 (Nestle-Aland 28th ed.) · bolls.life',
      srcThsv: 'Thai Standard Version THSV11 (© Thailand Bible Society, Source: bible.com / YouVersion)',
      errFormat: 'Cannot read this passage: ‘{text}’ (e.g. Genesis 12, Gen 12:1-9, Matt 1)',
      errBook: 'Unknown book name: ‘{name}’',
      errCross: 'Verse ranges across chapters are not supported. Please enter whole chapters (e.g. Gen 12-13).',
      errOrder: 'The last chapter comes before the first chapter.',
      errConnect: 'Could not connect to the website ({host}). Please check your connection and try again.',
      errStatus: 'The website did not respond properly ({host}, status code {code})',
      errEmpty: 'Could not get the text ({host}). Please try again in a moment.',
      errBskArea: 'Could not find the text area on the Korean Bible Society page.',
      errBskNone: 'No verses were found on the Korean Bible Society page. Please check the chapter number.',
      errBhsArea: 'Could not find the text on catholiclibrary.org. The site may have changed, or the chapter may not exist.',
      errBhsNone: 'No verses were found on catholiclibrary.org.',
      errWlcNone: 'No verses were found on bolls.life (WLC).',
      errNaArea: 'Could not get the text from bolls.life. Please try again in a moment.',
      errNaNone: 'No verses were found on bolls.life.',
      errYvArea: 'Could not find the text on the bible.com page. Please check the chapter number.',
      errYvNone: 'No verses were found on the bible.com page.',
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

  /* ---------------------------------------------------- 원문 사이트 주소 */
  function sourceUrl(v, book, chap) {
    if (v.site === 'bskorea') {
      return 'https://www.bskorea.or.kr/bible/korbibReadpage.php?version=' + v.code +
        '&book=' + (BSKOREA_CODE[book.code] || book.code.toLowerCase()) +
        '&chap=' + chap + '&sec=1';
    }
    if (v.site === 'biblehub') {
      return 'https://biblehub.com/' + v.code + '/' + book.hub + '/' + chap + '.htm';
    }
    if (v.site === 'cathlib') {
      var ocs = bhsOrgChaps(book.code, chap);
      if (bhsUseWlc(book.code, ocs[0])) return wlcUrl(book.code, ocs[0]);
      return cathlibUrl(book.code, ocs[0]);
    }
    if (v.site === 'bolls') {
      return 'https://bolls.life/get-text/' + v.code + '/' + BOOK_NO[book.code] + '/' + chap + '/';
    }
    if (v.site === 'biblecom') {
      return 'https://www.bible.com/bible/174/' + book.code + '.' + chap + '.' + v.code;
    }
    return '';
  }

  function jinaUrl(url) {
    return 'https://r.jina.ai/' + url;
  }

  /* ---------- BHS(히브리어) 장·절 번호 ↔ 개신교(한국어·영어) 번호 맞춤표
   * 원천: Copenhagen Alliance versification-specification (eng → org, CC BY-SA 4.0)
   *   - max : 개신교 번호 기준 장별 절 수
   *   - rule: [개신교 장, 시작절, 끝절, 히브리어 장, 시작절] — 같은 길이의 절끼리 1:1
   * 규칙에 없는 절은 번호가 같고, 히브리어에만 있는 절(시편 표제 등)은 번호 없이 들어간다. */
  var BHS_MAP = {
    GEN: { max: [31,25,24,26,32,22,24,22,29,32,32,20,18,24,21,16,27,33,38,18,34,24,20,67,34,35,46,22,35,43,55,32,20,31,29,43,36,30,23,23,57,38,34,34,28,34,31,22,33,26], rules: [[31,55,55,32,1],[32,1,32,32,2]] },
    EXO: { max: [22,25,22,31,23,30,25,32,35,29,10,51,22,31,27,36,16,27,25,26,36,31,33,18,40,37,21,43,46,38,18,35,23,35,35,38,29,31,43,38], rules: [[8,1,4,7,26],[8,5,32,8,1],[22,1,1,21,37],[22,2,31,22,1]] },
    LEV: { max: [17,16,17,35,19,30,38,36,24,20,47,8,59,57,33,34,16,30,37,27,24,33,44,23,55,46,34], rules: [[6,1,7,5,20],[6,8,30,6,1]] },
    NUM: { max: [54,34,51,49,31,27,89,26,23,36,35,16,33,45,41,50,13,32,22,29,35,41,30,25,18,65,23,31,40,16,54,42,56,29,34,13], rules: [[16,36,50,17,1],[17,1,13,17,16],[29,40,40,30,1],[30,1,16,30,2]] },
    DEU: { max: [46,37,29,49,33,25,26,20,29,22,32,32,18,29,23,22,20,22,21,20,23,30,25,22,19,19,26,68,29,20,30,52,29,12], rules: [[12,32,32,13,1],[13,1,18,13,2],[22,30,30,23,1],[23,1,25,23,2],[29,1,1,28,69],[29,2,29,29,1]] },
    JOS: { max: [18,24,17,24,15,27,26,35,27,43,23,24,33,15,63,10,18,28,51,9,45,34,16,33], rules: [] },
    JDG: { max: [36,23,31,24,31,40,25,35,57,18,40,15,25,20,20,31,13,31,30,48,25], rules: [] },
    RUT: { max: [22,23,18,22], rules: [] },
    '1SA': { max: [28,36,21,22,12,21,17,22,27,27,15,25,23,52,35,23,58,30,24,42,15,23,29,22,44,25,12,25,11,31,13], rules: [[20,42,42,21,1],[21,1,15,21,2],[23,29,29,24,1],[24,1,22,24,2]] },
    '2SA': { max: [27,32,39,12,25,23,29,18,13,19,27,31,39,33,37,23,29,33,43,26,22,51,39,25], rules: [[18,33,33,19,1],[19,1,43,19,2]] },
    '1KI': { max: [53,46,28,34,18,38,51,66,28,29,43,33,34,31,34,34,24,46,21,43,29,53], rules: [[4,21,34,5,1],[5,1,18,5,15],[22,43,53,22,44]] },
    '2KI': { max: [18,25,27,44,27,33,20,29,37,36,21,21,25,29,38,20,41,37,37,21,26,20,37,20,30], rules: [[11,21,21,12,1],[12,1,21,12,2]] },
    '1CH': { max: [54,55,24,43,26,81,40,40,44,14,47,40,14,17,29,43,27,17,19,8,30,19,32,31,31,32,34,21,30], rules: [[6,1,15,5,27],[6,16,81,6,1],[12,4,40,12,5]] },
    '2CH': { max: [17,18,17,22,14,42,22,18,31,19,23,16,22,15,19,14,19,34,11,37,20,12,21,27,28,23,9,27,36,27,21,33,25,33,27,23], rules: [[2,1,1,1,18],[2,2,18,2,1],[14,1,1,13,23],[14,2,15,14,1]] },
    EZR: { max: [11,70,13,24,17,22,28,36,15,44], rules: [] },
    NEH: { max: [11,20,32,23,19,19,73,18,38,39,36,47,31], rules: [[4,1,6,3,33],[4,7,23,4,1],[7,69,73,7,68],[9,38,38,10,1],[10,1,39,10,2]] },
    EST: { max: [22,23,15,17,14,14,10,17,32,3], rules: [] },
    JOB: { max: [22,13,26,21,27,30,21,22,35,22,20,25,28,22,35,22,16,21,29,29,34,30,17,25,6,14,23,28,25,31,40,22,33,37,16,33,24,41,30,24,34,17], rules: [[41,1,8,40,25],[41,9,34,41,1]] },
    PSA: { max: [6,12,8,8,12,10,17,9,20,18,7,8,6,7,5,11,15,50,14,9,13,31,6,10,22,12,14,9,11,12,24,11,22,22,28,12,40,22,13,17,13,11,5,26,17,11,9,14,20,23,19,9,6,7,23,13,11,11,17,12,8,12,11,10,13,20,7,35,36,5,24,20,28,23,10,12,20,72,13,19,16,8,18,12,13,17,7,18,52,17,16,15,5,23,11,13,12,9,9,5,8,28,22,35,45,48,43,13,31,7,10,10,9,8,18,19,2,29,176,7,8,9,4,8,5,6,5,6,8,8,3,18,3,3,21,26,9,8,24,13,10,7,12,15,21,10,20,14,9,6], rules: [[3,0,8,3,1],[4,0,8,4,1],[5,0,12,5,1],[6,0,10,6,1],[7,0,17,7,1],[8,0,9,8,1],[9,0,20,9,1],[12,0,8,12,1],[13,0,5,13,1],[18,0,50,18,1],[19,0,14,19,1],[20,0,9,20,1],[21,0,13,21,1],[22,0,31,22,1],[30,0,12,30,1],[31,0,24,31,1],[34,0,22,34,1],[36,0,12,36,1],[38,0,22,38,1],[39,0,13,39,1],[40,0,17,40,1],[41,0,13,41,1],[42,0,11,42,1],[44,0,26,44,1],[45,0,17,45,1],[46,0,11,46,1],[47,0,9,47,1],[48,0,14,48,1],[49,0,20,49,1],[51,0,0,51,2],[51,1,19,51,3],[52,0,0,52,2],[52,1,9,52,3],[53,0,6,53,1],[54,0,0,54,2],[54,1,7,54,3],[55,0,23,55,1],[56,0,13,56,1],[57,0,11,57,1],[58,0,11,58,1],[59,0,17,59,1],[60,0,0,60,2],[60,1,12,60,3],[61,0,8,61,1],[62,0,12,62,1],[63,0,11,63,1],[64,0,10,64,1],[65,0,13,65,1],[67,0,7,67,1],[68,0,35,68,1],[69,0,36,69,1],[70,0,5,70,1],[75,0,10,75,1],[76,0,12,76,1],[77,0,20,77,1],[80,0,19,80,1],[81,0,16,81,1],[83,0,18,83,1],[84,0,12,84,1],[85,0,13,85,1],[88,0,18,88,1],[89,0,52,89,1],[92,0,15,92,1],[102,0,28,102,1],[108,0,13,108,1],[140,0,13,140,1],[142,0,7,142,1]] },
    PRO: { max: [33,22,35,27,23,35,27,36,18,32,31,28,25,35,33,33,28,24,29,30,31,29,35,34,28,28,27,28,27,33,31], rules: [] },
    ECC: { max: [18,26,22,16,20,12,29,17,18,20,10,14], rules: [[5,1,1,4,17],[5,2,20,5,1]] },
    SNG: { max: [17,17,11,16,16,13,13,14], rules: [[6,13,13,7,1],[7,1,13,7,2]] },
    ISA: { max: [31,22,26,6,30,13,25,22,21,34,16,6,22,32,9,14,14,7,25,6,17,25,18,23,12,21,13,29,24,33,9,20,24,17,10,22,38,22,8,31,29,25,28,28,25,13,15,22,26,11,23,15,12,17,13,12,21,14,21,22,11,12,19,12,25,24], rules: [[9,1,1,8,23],[9,2,21,9,1],[64,2,12,64,1]] },
    JER: { max: [19,37,25,31,31,30,34,22,26,25,23,17,27,22,21,21,27,23,15,18,14,30,40,10,38,24,22,17,32,24,40,44,26,22,19,32,21,28,18,16,18,22,13,30,5,28,7,47,39,46,64,34], rules: [[9,1,1,8,23],[9,2,26,9,1]] },
    LAM: { max: [22,22,66,22,22], rules: [] },
    EZK: { max: [28,10,27,17,17,14,27,18,11,22,25,28,23,23,8,63,24,32,14,49,32,31,49,27,17,21,36,26,21,26,18,32,33,31,15,38,28,23,29,49,26,20,27,31,25,24,23,35], rules: [[20,45,46,21,1],[20,47,47,21,3],[20,48,49,21,4],[21,1,32,21,6]] },
    DAN: { max: [21,49,30,37,31,28,28,27,27,21,45,13], rules: [[4,1,3,3,31],[4,4,37,4,1],[5,31,31,6,1],[6,1,28,6,2]] },
    HOS: { max: [11,23,5,19,15,11,16,14,17,15,12,14,16,9], rules: [[1,10,11,2,1],[2,1,23,2,3],[11,12,12,12,1],[12,1,14,12,2],[13,16,16,14,1],[14,1,9,14,2]] },
    JOL: { max: [20,32,21], rules: [[2,28,32,3,1],[3,1,21,4,1]] },
    AMO: { max: [15,16,15,13,27,14,17,14,15], rules: [] },
    OBA: { max: [21], rules: [] },
    JON: { max: [17,10,10,11], rules: [[1,17,17,2,1],[2,1,10,2,2]] },
    MIC: { max: [16,13,12,13,15,16,20], rules: [[5,1,1,4,14],[5,2,15,5,1]] },
    NAM: { max: [15,13,19], rules: [[1,15,15,2,1],[2,1,13,2,2]] },
    HAB: { max: [17,20,19], rules: [] },
    ZEP: { max: [18,15,20], rules: [] },
    HAG: { max: [15,23], rules: [] },
    ZEC: { max: [21,13,10,14,11,15,14,23,17,12,17,14,9,21], rules: [[1,18,21,2,1],[2,1,13,2,5]] },
    MAL: { max: [14,17,18,6], rules: [[4,1,6,3,19]] }
  };

  /* catholiclibrary.org BHS 문서: USFM → [docId, 첫 장 chunk.id]. 장이 하나 늘 때마다 chunk.id 가 2씩 커진다. */
  var CATHLIB = {
    GEN: ['Gen', 3], EXO: ['Exod', 103], LEV: ['Lev', 183], NUM: ['Num', 237], DEU: ['Deut', 309],
    JOS: ['Josh', 377], JDG: ['Judg', 425], RUT: ['Ruth', 467], '1SA': ['1Sam', 475], '2SA': ['2Sam', 537],
    '1KI': ['1Kgs', 585], '2KI': ['2Kgs', 629], '1CH': ['1Chr', 679], '2CH': ['2Chr', 737], EZR: ['Ezra', 807],
    NEH: ['Neh', 827], EST: ['Esth', 853], JOB: ['Job', 873], PSA: ['Ps', 957], PRO: ['Prov', 1257],
    ECC: ['Eccl', 1319], SNG: ['Song', 1343], ISA: ['Isa', 1359], JER: ['Jer', 1491], LAM: ['Lam', 1595],
    EZK: ['Ezek', 1605], DAN: ['Dan', 1701], HOS: ['Hos', 1725], JOL: ['Joel', 1753], AMO: ['Amos', 1761],
    OBA: ['Obad', 1779], JON: ['Jonah', 1781], MIC: ['Mic', 1789], NAM: ['Nah', 1803], HAB: ['Hab', 1809],
    ZEP: ['Zeph', 1815], HAG: ['Hag', 1821], ZEC: ['Zech', 1825], MAL: ['Mal', 1853]
  };
  /* catholiclibrary.org 에서는 전도서·아가·말라기가 어느 장을 열어도 같은 장(전도서 2장·아가 2장·말라기 2장)만
     돌려주어 본문을 믿을 수 없다. 이 책들과 catholiclibrary.org 에 없는 장(2대하 36장)은 bolls.life 의 WLC 로 받는다. */
  var CATHLIB_WLC = { ECC: 1, SNG: 1, MAL: 1 };
  var CATHLIB_MISSING_FROM = { '2CH': 36 };

  var BOOK_NO = {};
  for (var bn = 0; bn < BOOKS.length; bn++) BOOK_NO[BOOKS[bn][0]] = bn + 1;

  function pad8(n) { var s = String(n); while (s.length < 8) s = '0' + s; return s; }
  function bhsUseWlc(code, orgChap) {
    return !!CATHLIB_WLC[code] || (CATHLIB_MISSING_FROM[code] && orgChap >= CATHLIB_MISSING_FROM[code]);
  }
  function cathlibUrl(code, orgChap) {
    var e = CATHLIB[code];
    if (!e) return '';
    return 'https://catholiclibrary.org/bible/view?chunk.id=' + pad8(e[1] + 2 * (orgChap - 1)) +
      '&docId=' + e[0] + '.bhs.html';
  }
  function wlcUrl(code, orgChap) {
    return 'https://bolls.life/get-text/WLC/' + BOOK_NO[code] + '/' + orgChap + '/';
  }
  /* 개신교(한국어) 번호의 절 → 히브리어(원문) 장·절 (규칙에 없으면 번호 그대로) */
  function bhsEngRule(code, ec, ev) {
    var m = BHS_MAP[code]; if (!m) return null;
    var rs = m.rules;
    for (var i = 0; i < rs.length; i++) {
      var r = rs[i];
      if (r[0] === ec && ev >= r[1] && ev <= r[2]) return [r[3], r[4] + (ev - r[1])];
    }
    return null;
  }
  function bhsEngToOrg(code, ec, ev) {
    var r = bhsEngRule(code, ec, ev);
    return r || [ec, ev];
  }
  /* 히브리어 장·절 → 개신교 번호의 장·절. 개신교 쪽에 번호가 없는 절(시편 표제 등)은 null. */
  function bhsOrgToEng(code, oc, ov) {
    var m = BHS_MAP[code]; if (!m) return null;
    var rs = m.rules;
    for (var i = 0; i < rs.length; i++) {
      var r = rs[i];
      if (r[3] === oc && ov >= r[4] && ov <= r[4] + (r[2] - r[1])) return [r[0], r[1] + (ov - r[4])];
    }
    if (oc >= 1 && oc <= m.max.length && ov >= 1 && ov <= m.max[oc - 1] && !bhsEngRule(code, oc, ov)) return [oc, ov];
    return null;
  }
  /* 한 장(개신교 번호)을 그리는 데 필요한 히브리어 장 번호 목록(오름차순) */
  function bhsOrgChaps(code, chap) {
    var m = BHS_MAP[code];
    if (!m || chap < 1 || chap > m.max.length) return [chap];
    var need = [], out = [];
    var mx = m.max[chap - 1];
    for (var v = 1; v <= mx; v++) {
      var oc = bhsEngToOrg(code, chap, v)[0];
      if (!need[oc]) { need[oc] = 1; out.push(oc); }
    }
    out.sort(function (a, b) { return a - b; });
    return out.length ? out : [chap];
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

  /* ------------------- 2) BHS (히브리어) — catholiclibrary.org · bolls.life WLC
   * catholiclibrary.org 페이지는 장 하나가 <div class="content"> 안에
   *   <span class="verseref" verseID="Gen.12.1"><span class="versenum">1</span>
   *     <span class="verse">히브리어 본문</span></span> … 로 들어 있다.
   * 원문은 히브리어 성경의 장·절 번호를 쓰므로, BHS_MAP 으로 한국어(개신교) 번호에 맞춘다. */
  function parseCathlibDoc(doc) {
    var box = doc.querySelector('#doctexts .content') || doc.querySelector('div.content');
    if (!box) return { heading: '', verses: [] };
    var h3 = box.querySelector('h3');
    var refs = box.querySelectorAll('span.verseref');
    var verses = [];
    for (var i = 0; i < refs.length; i++) {
      var ref = refs[i];
      var id = ref.getAttribute('verseID') || '';
      var m = /\.(\d+)\.(\d+)$/.exec(id);
      var num = m ? parseInt(m[2], 10) : 0;
      if (!num) {
        var vn = ref.querySelector ? ref.querySelector('span.versenum') : null;
        num = vn ? parseInt(trimText(textOf(vn)), 10) || 0 : 0;
      }
      if (!num) continue;
      var vEl = ref.querySelector ? ref.querySelector('span.verse') : null;
      var txt = trimText(cleanText(textOf(vEl || ref)));
      if (txt) verses.push({ verse: num, text: txt });
    }
    return { heading: h3 ? trimText(cleanText(textOf(h3))) : '', verses: verses };
  }

  /* bolls.life JSON([{verse, text}]) → [{verse, text}] */
  function parseBollsVerses(body, na28) {
    var rows;
    try { rows = JSON.parse(body); } catch (e) { return []; }
    if (!rows || typeof rows.length !== 'number') return [];
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {};
      var n = typeof r.verse === 'number' ? r.verse : parseInt(r.verse, 10);
      var t = String(r.text === null || r.text === undefined ? '' : r.text);
      t = na28 ? cleanNa28(t) : t.replace(/<[^>]+>/g, '');
      t = trimText(cleanText(t));
      if (n > 0 && t) out.push({ verse: n, text: t });
    }
    return out;
  }

  /* NA28(bolls.life) 본문에서 비평 기호(<sup>⸀</sup> · <sup>°</sup> 등)는 뺀다.
   * 단어를 묶는 대괄호([ … ])는 NA28 본문 표기이므로 그대로 둔다. <b> 등 태그는 벗긴다. */
  function cleanNa28(html) {
    var x = String(html)
      .replace(/<sup>([\s\S]*?)<\/sup>/g, function (all, inner) {
        var plain = inner.replace(/<[^>]+>/g, '');
        var keep = '';
        for (var i = 0; i < plain.length; i++) {
          var ch = plain.charAt(i);
          if (ch === '[' || ch === ']') keep += ch;
        }
        return keep;
      })
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      /* <sup> 를 걷어 낸 자리에 남은 공백이 문장 부호 앞에 오면 붙인다: 'Ἰησοῦ .' → 'Ἰησοῦ.' */
      .replace(/ +([.,·;:!?])/g, '$1');
    return x;
  }

  function parseNa28(body, book, chap, url, lang) {
    var verses = parseBollsVerses(body, true);
    if (!verses.length) throw err(verses.length ? 'errNaNone' : 'errNaArea', lang);
    var ch = new Chapter(url);
    ch.heading = book.en + ' ' + chap;
    for (var i = 0; i < verses.length; i++) {
      var v = verses[i].verse, txt = verses[i].text;
      ch.blocks.push(new Block('para', '', tidySegs([new Seg('v', String(v), v), new Seg('t', txt, v)])));
    }
    return finishChapter(ch, lang, 'bolls');
  }

  /* ------------------------------ 3) 태국어 표준역 THSV11 — bible.com (YouVersion)
   * HTML 구조(클래스 접두어 cat7xG_ 는 사이트가 바뀌면 달라질 수 있어 뒷부분만 본다):
   *   div.cat7xG_chapter[data-usfm="PSA.1"] > div (q1/q2/p/s/ms/mr/b …)
   *     div 안의 span.cat7xG_verse[data-usfm="PSA.1.1"] > span.cat7xG_label(절 번호)
   *                                            + span.cat7xG_content(본문) + span.cat7xG_note(각주·관주)
   * 한 절이 여러 줄(q1/q2)로 나뉘면 같은 data-usfm 의 span 이 줄마다 이어진다. */
  function yvKinds(el) {
    var out = {};
    if (!el || !el.getAttribute) return out;
    var cls = el.getAttribute('class') || '';
    var parts = cls.split(/\s+/);
    for (var i = 0; i < parts.length; i++) {
      var c = parts[i].replace(/^[A-Za-z0-9]+_/, '');
      if (c) out[c] = 1;
    }
    return out;
  }
  var YV_HEADINGS = { s: 1, s1: 1, s2: 1, s3: 1, ms: 1, ms1: 1, ms2: 1, mr: 1, r: 1, sr: 1, sp: 1, d: 1, qa: 1, cl: 1, mt: 1, mt1: 1, mt2: 1 };

  function yvHasKind(node, kinds) {
    var o = yvKinds(node);
    for (var k in kinds) if (o[k]) return true;
    return false;
  }
  function yvNotesOut(box) {
    var all = box.querySelectorAll ? box.querySelectorAll('*') : [];
    for (var i = 0; i < all.length; i++) {
      if (yvHasKind(all[i], { note: 1 })) {
        if (all[i].parentNode) all[i].parentNode.removeChild(all[i]);
      }
    }
  }

  function findYvChapter(doc, bookCode, chap) {
    var usfm = bookCode + '.' + chap;
    var cands = doc.querySelectorAll('[data-usfm="' + usfm + '"]');
    for (var i = 0; i < cands.length; i++) {
      var el = cands[i];
      if (/chapter/i.test(el.getAttribute('class') || '')) return el;
    }
    for (var j = 0; j < cands.length; j++) {
      var e2 = cands[j];
      if (e2.querySelector && e2.querySelector('[data-usfm^="' + usfm + '."]')) return e2;
    }
    return null;
  }

  function parseBiblecom(doc, book, chap, url, lang) {
    var root = findYvChapter(doc, book.code, chap);
    if (!root) throw err('errYvArea', lang);
    var ch = new Chapter(url);
    var h1 = doc.querySelector('h1');
    ch.heading = h1 ? trimText(cleanText(textOf(h1))) : (book.en + ' ' + chap);
    checkChapter(ch, book, chap, lang);
    var letters = 'abcdefghijklmnopqrstuvwxyz';
    var fnCount = 0;

    var divs = childElements(root);
    for (var i = 0; i < divs.length; i++) {
      var div = divs[i], kinds = yvKinds(div);
      if (kinds.label) continue;                       /* 장 번호 */
      if (kinds.b) { ch.blocks.push(new Block('blank', '', null, 'b')); continue; }
      if (yvHasKind(div, YV_HEADINGS)) {
        var copy = div.cloneNode(true);
        yvNotesOut(copy);
        var ht = trimText(cleanText(textOf(copy)));
        if (ht) {
          var hcss = kinds.d ? 'psalm-title' : ((kinds.r || kinds.mr || kinds.sr) ? 'ref' : 's');
          ch.blocks.push(new Block('heading', ht, null, hcss));
        }
        continue;
      }
      var css = 'p', pre = /^(q\d?|p|m|mi|pi\d?|li\d?|pc|nb|pm|pmo|pr)$/;
      for (var kk in kinds) {
        if (kinds.hasOwnProperty(kk) && pre.test(kk)) { css = kk; break; }
      }
      var segs = [];
      var vspans = div.querySelectorAll ? div.querySelectorAll('[data-usfm]') : [];
      for (var v = 0; v < vspans.length; v++) {
        var vspan = vspans[v];
        if (!yvHasKind(vspan, { verse: 1 })) continue;
        var us = vspan.getAttribute('data-usfm') || '';
        var vm = /\.(\d+)$/.exec(us);
        var verse = vm ? parseInt(vm[1], 10) : null;
        var kids = childElements(vspan);
        for (var c = 0; c < kids.length; c++) {
          var child = kids[c], ck = yvKinds(child);
          if (ck.label) {
            var numTxt = trimText(textOf(child));
            if (/^\d+$/.test(numTxt)) segs.push(new Seg('v', numTxt, verse));
          } else if (ck.note) {
            if (ck.x) continue;                      /* 관주(교차 참조)는 넣지 않는다 */
            var body = null, ks = childElements(child);
            for (var q = 0; q < ks.length; q++) if (yvKinds(ks[q]).body) { body = ks[q]; break; }
            var note = body ? trimText(cleanText(textOf(body))) : '';
            if (note) {
              var mark = letters.charAt(fnCount % 26);
              fnCount++;
              segs.push(new Seg('fn', mark, verse));
              ch.footnotes.push([mark, verse, note]);
            }
          } else if (ck.content) {
            segs.push(new Seg('t', cleanText(textOf(child)), verse));
          } else {
            segs.push(new Seg('t', cleanText(textOf(child)), verse));
          }
        }
      }
      segs = tidySegs(segs);
      if (segs.length) ch.blocks.push(new Block('para', '', segs, css));
      else if (css.charAt(0) === 'q') continue;
    }
    for (var p = 0; p < ch.blocks.length; p++) {
      if (ch.blocks[p].kind === 'para') return finishChapter(ch, lang, 'biblecom');
    }
    throw err('errYvNone', lang);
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
    biblehub: 'srcEsv',
    cathlib: 'srcBhs',
    wlc: 'srcWlc',
    bolls: 'srcNa28',
    biblecom: 'srcThsv'
  };

  function finishChapter(ch, lang, site) {
    if (!ch.copyright) ch.copyright = t(SRCFOR[site] || 'srcBhs', lang);
    return ch;
  }

  /* 사이트별 파서 호출 (HTML 페이지들이 쓰는 것) */
  function parseChapter(site, doc, book, chap, url, lang) {
    if (site === 'bskorea') return parseBskorea(doc, book, chap, url, lang);
    if (site === 'biblehub') return parseBiblehub(doc, book, chap, url, lang);
    if (site === 'biblecom') return parseBiblecom(doc, book, chap, url, lang);
    throw err('errBhsArea', lang);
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
    he: ['SBL Hebrew', 14], el: ['SBL Greek', 12], ko: [BASE_FONT, 11], en: [BASE_FONT, 11],
    th: ['Tahoma', 12]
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
   * 가져오기 — 출판사 사이트에서 실시간으로 받아 파싱한다.
   *   · Jina Reader(r.jina.ai)를 거치는 요청(대한성서공회 · Bible Hub · catholiclibrary.org ·
   *     bible.com)은 무료 한도(분당 20회)를 넘지 않게 간격을 두고 보낸다.
   *   · bolls.life(NA28 · WLC)는 CORS 가 열려 있어 JSON 을 바로 받는다.
   *   · 요청 시작 간격 1.2초 이상 · 동시 3개, 실패하면 4초 뒤 한 번 더(한도 초과면 12초 뒤)
   *   · (역본·장)마다 한 번씩, 결과는 세션 메모리에 캐시
   * ==================================================================== */
  var RATE_MS = 1200;
  var CONCURRENT = 3;
  var RETRY_MS = 4000;
  var JINA_WINDOW_MS = 61000;
  var JINA_MAX = 16;

  var _queue = [], _active = 0, _lastStart = 0, _pumping = false;
  var _htmlCache = {};
  var _textCache = {};
  var _chapterCache = {};
  var _bhsCache = {};
  var _jinaTimes = [];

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

  function delay(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }

  /* Jina Reader 무료 한도(분당 20회)를 넘지 않게 60초에 16회까지만 보낸다 */
  function jinaWait() {
    var now = Date.now(), keep = [], i;
    for (i = 0; i < _jinaTimes.length; i++) if (now - _jinaTimes[i] < JINA_WINDOW_MS) keep.push(_jinaTimes[i]);
    _jinaTimes = keep;
    if (_jinaTimes.length < JINA_MAX) return Promise.resolve();
    var wait = _jinaTimes[0] + JINA_WINDOW_MS - now;
    return delay(wait > 0 ? wait : 0).then(jinaWait);
  }

  function fetchOnce(url, lang, kind) {
    var isJina = url.indexOf('https://r.jina.ai/') === 0;
    var go = function () {
      if (isJina) _jinaTimes.push(Date.now());
      var opt = kind === 'html' ? { headers: { 'X-Return-Format': 'html' } } : {};
      return fetch(url, opt).then(function (r) {
        if (r.status === 429) {
          var er = err('errStatus', lang, { host: hostOf(url), code: 429 });
          er.rate = true;
          throw er;
        }
        if (!r.ok) throw err('errStatus', lang, { host: hostOf(url), code: r.status });
        return r.text();
      }, function (e) {
        if (e && e.bvKey) throw e;
        throw err('errConnect', lang, { host: hostOf(url) });
      }).then(function (body) {
        if (!body) throw err('errEmpty', lang, { host: hostOf(url) });
        if (kind === 'html' && !/<(html|body|table|div|p)[\s>]/i.test(body)) {
          throw err('errEmpty', lang, { host: hostOf(url) });
        }
        return body;
      });
    };
    return isJina ? jinaWait().then(go) : go();
  }

  function getBody(url, lang, kind) {
    var cache = kind === 'html' ? _htmlCache : _textCache;
    if (cache[url]) return cache[url];
    var p = schedule(function () {
      return fetchOnce(url, lang, kind).catch(function (first) {
        var wait = (first && first.rate) ? 12000 : RETRY_MS;
        return delay(wait).then(function () { return fetchOnce(url, lang, kind); })
          .catch(function () { throw first; });
      });
    });
    cache[url] = p;
    p.catch(function () { delete cache[url]; });
    return p;
  }

  function getHtml(url, lang) { return getBody(url, lang, 'html'); }
  function getText(url, lang) { return getBody(url, lang, 'text'); }

  function getDoc(url, lang) {
    return getHtml(url, lang).then(function (html) {
      if (typeof DOMParser === 'undefined') throw err('errEmpty', lang, { host: hostOf(url) });
      return new DOMParser().parseFromString(html, 'text/html');
    });
  }

  /* -------- BHS: 히브리어 원문 장(히브리어 번호) 하나 통째로 읽기 — catholiclib 또는 WLC -------- */
  function loadCathlibOrg(book, orgChap, lang) {
    var url = cathlibUrl(book.code, orgChap);
    if (!url) return Promise.reject(err('errBhsArea', lang));
    return getDoc(jinaUrl(url), lang).then(function (doc) {
      var out = parseCathlibDoc(doc);
      if (!out.verses.length) throw err('errBhsNone', lang);
      var hn = chapterFromHeading(out.heading);
      if (hn !== null && hn !== orgChap) throw err('errBhsNone', lang);
      return { provider: 'cathlib', url: url, heading: out.heading, verses: out.verses };
    });
  }

  function loadWlcOrg(book, orgChap, lang) {
    var url = wlcUrl(book.code, orgChap);
    return getText(url, lang).then(function (body) {
      var verses = parseBollsVerses(body, false);
      if (!verses.length) throw err('errWlcNone', lang);
      return { provider: 'wlc', url: url, heading: book.en + ' ' + orgChap, verses: verses };
    });
  }

  function loadBhsOrg(book, orgChap, lang) {
    var key = book.code + ':' + orgChap;
    if (_bhsCache[key]) return _bhsCache[key];
    var p;
    if (bhsUseWlc(book.code, orgChap) || !CATHLIB[book.code] || !CATHLIB[book.code][0]) {
      p = loadWlcOrg(book, orgChap, lang);
    } else {
      p = loadCathlibOrg(book, orgChap, lang).catch(function () {
        return loadWlcOrg(book, orgChap, lang);     /* catholiclibrary.org 에서 못 받으면 WLC 로 */
      });
    }
    _bhsCache[key] = p;
    p.catch(function () { delete _bhsCache[key]; });
    return p;
  }

  /* BHS 한 장(한국어 번호) → Chapter. 히브리어 원문의 장·절을 BHS_MAP 으로 맞춰 담는다. */
  function fetchBhs(book, chap, lang) {
    var m = BHS_MAP[book.code];
    if (!m) return Promise.reject(err('errEmpty', lang, { host: 'BHS' }));
    if (chap < 1 || chap > m.max.length) {
      return Promise.reject(err('errChapter', lang, { name: (lang === 'en' ? book.en : book.ko), chap: chap }));
    }
    var ocs = bhsOrgChaps(book.code, chap);
    var loads = [];
    for (var i = 0; i < ocs.length; i++) loads.push(loadBhsOrg(book, ocs[i], lang));
    return Promise.all(loads).then(function (list) {
      var ch = new Chapter('');
      var urls = [], providers = [], hasPara = false;
      for (var k = 0; k < list.length; k++) {
        var src = list[k], oc = ocs[k];
        if (urls.indexOf(src.url) < 0) urls.push(src.url);
        if (providers.indexOf(src.provider) < 0) providers.push(src.provider);
        for (var j = 0; j < src.verses.length; j++) {
          var ov = src.verses[j].verse, txt = src.verses[j].text;
          var e = bhsOrgToEng(book.code, oc, ov);
          if (e && e[0] === chap && e[1] >= 1) {
            ch.blocks.push(new Block('para', '', [new Seg('v', String(e[1]), e[1]), new Seg('t', txt, e[1])]));
            hasPara = true;
          } else if (!e || (e[0] === chap && e[1] === 0)) {
            /* 개신교 성경에 번호가 없는 히브리어 절(시편 표제 등) — 번호 없이 제목 줄로 */
            ch.blocks.push(new Block('heading', txt, null, 'title'));
          }
        }
      }
      if (!hasPara) throw err('errBhsNone', lang);
      ch.url = urls.join('\n');
      ch.heading = book.en + ' ' + chap;
      var cps = [];
      for (var p = 0; p < providers.length; p++) cps.push(t(SRCFOR[providers[p]], lang));
      ch.copyright = cps.join(' · ');
      return ch;
    });
  }

  /* 한 역본·한 장 가져오기 → Chapter */
  function fetchChapter(version, book, chap, lang) {
    var key = version.site + ':' + version.code + ':' + book.code + ':' + chap;
    if (_chapterCache[key]) return _chapterCache[key];
    var p;
    if (version.site === 'cathlib') {
      p = fetchBhs(book, chap, lang);
    } else if (version.site === 'bolls') {
      var burl = sourceUrl(version, book, chap);
      p = getText(burl, lang).then(function (body) {
        return parseNa28(body, book, chap, burl, lang);
      });
    } else {
      var url = sourceUrl(version, book, chap);
      if (!url) {
        return Promise.reject(err('errEmpty', lang, { host: version.site }));
      }
      p = getDoc(jinaUrl(url), lang).then(function (doc) {
        return parseChapter(version.site, doc, book, chap, url, lang);
      });
    }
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

  /* 비교표 열 순서: 원어 → 한국어 → 영어 → 태국어 (원본 app.py 와 같음) */
  function comparisonOrder(versions, keys) {
    var order = { he: 0, el: 0, ko: 1, en: 2, th: 3 };
    var picked = [];
    for (var i = 0; i < versions.length; i++) {
      if (keys.indexOf(versions[i].key) >= 0) picked.push(versions[i]);
    }
    picked.sort(function (a, b) {
      var oa = order[a.lang] === undefined ? 4 : order[a.lang];
      var ob = order[b.lang] === undefined ? 4 : order[b.lang];
      if (oa !== ob) return oa - ob;
      return parseInt(a.no, 10) - parseInt(b.no, 10);
    });
    return picked.slice(0, 5);
  }

  function clearCache() {
    _htmlCache = {};
    _textCache = {};
    _chapterCache = {};
    _bhsCache = {};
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
    cathlibUrl: cathlibUrl,
    wlcUrl: wlcUrl,
    bhsOrgChaps: bhsOrgChaps,
    bhsOrgToEng: bhsOrgToEng,
    bhsEngToOrg: bhsEngToOrg,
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
    _caches: function () { return { html: _htmlCache, text: _textCache, chapters: _chapterCache, bhs: _bhsCache }; }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = BV;

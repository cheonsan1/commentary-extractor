/* ============================================================================
 * 성경 주석 범위 추출 — 화면/동작
 * ========================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var S = {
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
    started: false
  };

  var DB_NAME = 'commentary-extractor';
  var DB_STORE = 'indexes';

  /* ------------------------------------------------------------ 작은 도구 */
  function toast(msg, ms) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, ms || 2200);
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
    $('backBtn').hidden = name === 'home';
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  function setHeader(title, sub) {
    $('pageTitle').textContent = title;
    $('pageSub').textContent = sub || '';
  }

  /* ------------------------------------------------------------- 첫 화면 */
  function renderHome() {
    var list = $('commentaryList');
    list.innerHTML = '';
    S.manifest.commentaries.forEach(function (c) {
      var btn = el('button', 'card');
      btn.type = 'button';
      btn.appendChild(el('span', 'card-kicker', c.lang + ' · ' + c.books.length + '권'));
      btn.appendChild(el('span', 'card-name', c.name));
      btn.appendChild(el('span', 'card-meta', c.full));
      var badges = el('div', 'card-badges');
      badges.appendChild(el('em', 'badge', '책 ' + c.books.length + '권'));
      if (c.id === 'calvin') {
        badges.appendChild(el('em', 'badge', '율법·복음서 조화주석 포함'));
      }
      if (c.id === 'kd') badges.appendChild(el('em', 'badge', '구약 39권 전체'));
      if (c.id === 'mh') badges.appendChild(el('em', 'badge', '66권 전체'));
      btn.appendChild(badges);
      btn.addEventListener('click', function () { openCommentary(c); });
      list.appendChild(btn);
    });
    renderSavedIndexes();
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
        info.appendChild(el('span', null, (r.books || []).length + '권 · 장 ' + chc + '개 · ' + fmtBytes(r.size) + ' · ' + (r.indexedAt ? new Date(r.indexedAt).toLocaleDateString('ko-KR') : '')));
        item.appendChild(info);
        var open = el('button', null, '열기');
        open.addEventListener('click', function () { reopenSaved(r); });
        item.appendChild(open);
        var del = el('button', 'del', '삭제');
        del.addEventListener('click', function () {
          idbDel(r.key).then(function () { renderSavedIndexes(); toast('목록에서 지웠습니다.'); });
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
    renderBooks(c.name + ' — 책 선택', c.note || '', c.books);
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
    ot.appendChild(el('h3', null, '구약 39권'));
    nt.appendChild(el('h3', null, '신약 27권'));
    var got = el('div', 'bookgrid'), gnt = el('div', 'bookgrid');
    ot.appendChild(got); nt.appendChild(gnt);

    CE.BIBLE.forEach(function (b) {
      var meta = byId[b[0]];
      var btn = el('button', meta ? 'bookbtn' : 'bookbtn');
      btn.type = 'button';
      btn.appendChild(document.createTextNode(b[1]));
      var small = el('small');
      if (meta) {
        small.textContent = meta.nums.length + '장';
        if (meta.source) small.textContent += ' · 조화';
        btn.addEventListener('click', function () { openBook(b[0], meta); });
        if (meta.source) btn.classList.add('harmony');
        var dot = el('span', 'dot');
        btn.appendChild(dot);
      } else {
        small.textContent = '수록 없음';
        btn.disabled = true;
      }
      btn.appendChild(small);
      (b[5] === 'ot' ? got : gnt).appendChild(btn);
    });
  }

  /* 업로드 PDF 의 책 목록 (성경 순서로 아는 책 먼저, 나머지는 뒤에) */
  function renderUploadBooks(index) {
    setHeader(index.name + ' — 책 선택', '목차에서 찾은 ' + index.books.length + '권');
    var info = $('bookInfo');
    info.innerHTML = '';
    info.appendChild(el('h2', index.name));
    info.appendChild(el('p', null, '장 ' + index.books.reduce(function (a, b) { return a + b.chapters.length; }, 0) + '개를 찾았습니다. 책을 고르세요.'));

    var known = [], unknown = [];
    index.books.forEach(function (b) { (CE.BOOK_BY_ID[b.id] ? known : unknown).push(b); });
    known.sort(function (a, b) { return CE.ORDER[a.id] - CE.ORDER[b.id]; });

    var ot = $('testamentOT'), nt = $('testamentNT');
    ot.innerHTML = ''; nt.innerHTML = '';
    ot.appendChild(el('h3', null, '구약'));
    nt.appendChild(el('h3', null, '신약'));
    var got = el('div', 'bookgrid'), gnt = el('div', 'bookgrid');
    ot.appendChild(got); nt.appendChild(gnt);

    known.forEach(function (b) {
      var btn = el('button', 'bookbtn');
      btn.type = 'button';
      btn.appendChild(document.createTextNode(CE.BOOK_BY_ID[b.id][1]));
      var small = el('small', null, b.chapters.length + '장');
      btn.appendChild(small);
      btn.addEventListener('click', function () { openUploadBook(b); });
      var isOt = CE.BOOK_BY_ID[b.id][5] === 'ot';
      (isOt ? got : gnt).appendChild(btn);
    });

    if (unknown.length) {
      ot.appendChild(el('h3', null, '기타 (목차에서 찾은 구분)'));
      var gx = el('div', 'bookgrid');
      unknown.forEach(function (b) {
        var btn = el('button', 'bookbtn');
        btn.type = 'button';
        btn.appendChild(document.createTextNode(b.name));
        btn.appendChild(el('small', null, b.chapters.length + '개 항목'));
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
    busy(true, '본문을 불러오는 중…');
    loadBook(S.commentary.id, bookId).then(function (obj) {
      busy(false);
      var chapters = obj.chapters.map(function (c) { return { n: c.n, label: c.label, text: c.text }; });
      S.chapters = chapters;
      renderChapters(CE.BOOK_BY_ID[bookId][1], meta, chapters);
      show('chapters');
    }).catch(function (e) {
      busy(false);
      toast('본문을 불러오지 못했습니다: ' + e.message, 3500);
    });
  }

  function openUploadBook(b) {
    S.bookId = b.id;
    S.bookMeta = b;
    S.source = 'upload';
    S.chapters = b.chapters.map(function (c) { return { n: c.n, label: c.label, start: c.start, end: c.end }; });
    renderChapters(b.name, { source: null }, S.chapters);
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

  function renderChapters(bookName, meta, chapters) {
    var cur = S.commentary ? S.commentary.name : 'PDF';
    setHeader(bookName, cur + ' · ' + chapters.length + '장');
    var head = $('chapterHead');
    head.innerHTML = '';
    head.appendChild(el('h2', null, bookName));
    if (meta && meta.source) head.appendChild(el('span', 'src', meta.source === 'Harmony of the Law' ? '율법 조화주석' : '복음서 조화주석'));

    var sc = $('startCh'), ec = $('endCh');
    sc.innerHTML = ''; ec.innerHTML = '';
    chapters.forEach(function (c, i) {
      var label;
      if (c.n === 0) label = '서론';
      else if (c.label && c.label.length < 46 && !/^(CHAPTER|Chapter)/.test(c.label) && /[A-Za-z가-힣]/.test(c.label)) label = c.label;
      else label = chapterLabel(c);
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
    [['전체', 0, chapters.length - 1], ['처음 1장', 0, 0], ['첫 5장', 0, Math.min(4, chapters.length - 1)]]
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
    if (c.n === 0) return '서론';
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
    if (S.source === 'upload') return S.bookMeta.name;
    return CE.BOOK_BY_ID[S.bookId][1];
  }

  function metaObj(rangeText) {
    return {
      title: (S.commentary ? S.commentary.name : 'PDF 주석') + ' — ' + rangeText,
      subtitle: rangeText,
      commentary: S.commentary ? S.commentary.name + ' (' + S.commentary.full + ')' : (S.upload.file ? S.upload.file.name : 'PDF'),
      book: rangeText,
      source: S.commentary ? (S.commentary.source || '') : (S.upload.file ? S.upload.file.name : 'PDF'),
      created: todayStr(),
      cover: coverFor(rangeText)
    };
  }

  /* ------------------------------------------------------- 표지·저작권(앞장) */
  function coverChecked() {
    var box = $('coverChk');
    return box ? !!box.checked : true;
  }

  function coverFor(rangeText) {
    if (!coverChecked()) return null;
    if (S.source === 'builtin' && S.commentary) {
      var base = S.commentary.cover || {};
      var vol = (S.bookMeta && S.bookMeta.volume) || null;
      var cv = {
        title: (vol && vol.title) || base.title || S.commentary.full || S.commentary.name,
        subtitle: rangeText + ' · ' + S.commentary.name,
        author: base.author,
        publisher: base.publisher,
        edition: base.edition,
        firstPublished: (vol && vol.firstPublished) || base.firstPublished,
        publicationHistory: (vol && vol.publicationHistory) || base.publicationHistory,
        printBasis: (vol && vol.printBasis) || base.printBasis,
        source: (vol && vol.codes && vol.codes.length) ?
          (base.source ? base.source : '') + ' · ' + vol.codes.join(', ') : base.source,
        url: (vol && vol.url) || base.url,
        rights: (vol && vol.rights) || base.rights,
        terms: base.terms,
        note: base.note,
        range: rangeText,
        created: todayStr()
      };
      return cv;
    }
    /* 직접 올린 PDF — 원본 앞부분(표지·서지·저작권)을 그대로 함께 넣는다 */
    var front = S.upload.front || null;
    var fname = S.upload.file ? S.upload.file.name : 'PDF 주석';
    var cv2 = {
      title: (front && front.title) || fname.replace(/\.pdf$/i, ''),
      subtitle: rangeText + ' · 직접 올린 PDF',
      author: front && front.author,
      publisher: front && front.publisher,
      source: fname + (S.upload.pdf ? ' · ' + S.upload.pdf.numPages + '쪽' : ''),
      rights: front && front.rights,
      note: front && front.text ?
        '표지·저작권 정보는 올린 PDF 앞부분에서 자동으로 읽어 넣었습니다. 원문 그대로 확인하세요.' :
        '올린 PDF 앞 8쪽에서는 표지·저작권 페이지를 찾지 못해 파일 이름만 표지로 넣었습니다.',
      range: rangeText,
      created: todayStr(),
      front: front && front.text,
      frontPages: front && front.pages
    };
    if (!cv2.title) return null;
    return cv2;
  }

  function rangeText() {
    var sel = selectedChapters();
    if (!sel.length) return bookName();
    var nums = sel.map(function (c) { return c.n; });
    var name = bookName();
    if (sel.length === 1) return name + ' ' + (sel[0].n === 0 ? '서론' : sel[0].n + '장');
    var consecutive = true;
    for (var i = 1; i < nums.length; i++) if (nums[i] !== nums[i - 1] + 1) consecutive = false;
    if (consecutive) return name + ' ' + nums[0] + '-' + nums[nums.length - 1] + '장';
    return name + ' ' + nums[0] + '장 외 ' + (nums.length - 1) + '장';
  }

  function fileName(ext) {
    var cname = S.commentary ? S.commentary.name.replace(/\s*주석.*$/, '') : 'PDF주석';
    var base = CE.safeName(cname + ' ' + rangeText());
    return base + '.' + ext;
  }

  function updateHint() {
    var ext = S.format === 'md' ? 'md' : S.format;
    if (S.mode === 'each') {
      $('fileNameHint').textContent = '장별 파일 ' + selectedChapters().length + '개를 ZIP 하나로 묶어 ' + fileName('zip') + ' 로 저장합니다.';
    } else {
      $('fileNameHint').textContent = fileName(ext) + ' · ' + selectedChapters().length + '개 장';
    }
  }

  /* 내장 데이터는 이미 텍스트가 있고, 업로드 PDF 는 이때 페이지를 읽는다 */
  function collectChapters() {
    var sel = selectedChapters();
    if (S.source === 'builtin') {
      return Promise.resolve(sel.map(function (c) {
        return { heading: (c.n === 0 ? bookName() + ' 서론' : bookName() + ' ' + c.n + '장'), n: c.n, text: c.text || '' };
      }));
    }
    busy(true, '0 / ' + sel.length + ' 읽는 중…');
    var out = [];
    var chain = Promise.resolve();
    sel.forEach(function (c, i) {
      chain = chain.then(function () {
        busy(true, (i + 1) + ' / ' + sel.length + ' 쪽 읽는 중…');
        return extractPages(c.start, c.end).then(function (text) {
          out.push({ heading: c.label && c.n ? bookName() + ' ' + c.n + '장' : (c.label || bookName()), n: c.n, text: text });
        });
      });
    });
    return chain.then(function () { busy(false); return out; });
  }

  function toBlocks(list) {
    return list.map(function (c) {
      return { heading: c.heading, blocks: CE.parseBlocks(c.text) };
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
    if (!sel.length) { toast('장을 선택해 주세요.'); return; }
    busy(true, '문서를 만드는 중…');
    collectChapters().then(function (list) {
      var chs = toBlocks(list);
      var meta = metaObj(rangeText());
      if (S.mode === 'each') {
        var files = [];
        chs.forEach(function (ch, i) {
          var m = metaObj(ch.heading);
          if (S.format === 'md') {
            files.push({ name: CE.safeName(fileBase(ch.heading) + '.md'), data: CE.chapterMarkdown(m, ch) });
          } else if (S.format === 'doc') {
            files.push({ name: CE.safeName(fileBase(ch.heading) + '.doc'),
              data: '\ufeff' + CE.renderDocHtml(m, [ch]) });
          } else {
            files.push({ name: CE.safeName(fileBase(ch.heading) + '.docx'),
              data: CE.renderDocx(m, [ch]) });
          }
        });
        var bytes = CE.zipFiles(files);
        download(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }), fileName('zip'));
        busy(false);
        toast(sel.length + '개 파일을 ZIP으로 저장했습니다.');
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
      toast('내려받았습니다. 파일 앱 → 다운로드에서 확인하세요.', 3200);
    }).catch(function (e) {
      busy(false);
      toast('문서를 만들지 못했습니다: ' + e.message, 4000);
    });
  }

  function fileBase(heading) {
    var cname = S.commentary ? S.commentary.name.replace(/\s*주석.*$/, '') : 'PDF주석';
    return cname + ' ' + heading;
  }

  function doCopy() {
    busy(true, '복사할 내용을 준비하는 중…');
    collectChapters().then(function (list) {
      busy(false);
      var md = CE.renderMarkdown(metaObj(rangeText()), toBlocks(list));
      var done = function () { toast('본문을 복사했습니다. 붙여넣기 하세요.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(md).then(done).catch(fallback);
      } else fallback();
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = md;
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { toast('복사가 막혀 있습니다.'); }
        document.body.removeChild(ta);
      }
    }).catch(function (e) { busy(false); toast('복사 실패: ' + e.message); });
  }

  function doPreview() {
    var box = $('preview');
    if (!box.hidden) { box.hidden = true; return; }
    busy(true, '미리보기를 만드는 중…');
    collectChapters().then(function (list) {
      busy(false);
      var md = CE.renderMarkdown(metaObj(rangeText()), toBlocks(list));
      var cut = md.length > 12000 ? md.slice(0, 12000) + '\n\n… (미리보기는 여기까지)' : md;
      box.innerHTML = '';
      box.appendChild(el('h3', null, '미리보기 (' + md.length.toLocaleString() + '자)'));
      box.appendChild(document.createTextNode(cut));
      box.hidden = false;
    }).catch(function (e) { busy(false); toast('미리보기 실패: ' + e.message); });
  }

  /* ------------------------------------------------------- 업로드한 PDF */
  function loadPdf(file) {
    if (typeof pdfjsLib === 'undefined') return Promise.reject(new Error('PDF 엔진을 불러오지 못했습니다. 새로고침 해 주세요.'));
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
              var t = CE.itemsToLines(tc.items).replace(/\s+$/, '');
              if (t.trim()) pages.push({ page: p, text: t });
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
      meta.pages = keep.length ? (keep[0].page + (keep.length > 1 ? '–' + keep[keep.length - 1].page : '') + '쪽') : '';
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
      toast('PDF 파일만 올릴 수 있습니다.'); return;
    }
    S.source = 'upload';
    S.commentary = null;
    if (file.size > 90 * 1024 * 1024) {
      toast('큰 파일(' + fmtBytes(file.size) + ')입니다. 인덱싱까지 조금 걸릴 수 있습니다.', 3500);
    }
    busy(true, 'PDF를 여는 중…');
    var kind = 'outline';
    loadPdf(file).then(function (pdf) {
      S.upload.file = file;
      S.upload.pdf = pdf;
      busy(true, '목차를 읽는 중…');
      return outlineToToc(pdf, function (n) { busy(true, '목차 ' + n + '개 읽는 중…'); }).then(function (toc) {
        var books = null;
        if (toc && toc.length) books = CE.indexFromOutline(toc);
        if (!books || !books.length) {
          kind = 'text';
          busy(true, '목차가 없어 본문에서 장을 찾는 중…');
          return textIndex(pdf, function (p, t) { busy(true, '본문 ' + p + ' / ' + t + ' 쪽 보는 중…'); })
            .then(function (b) { books = b; return b; });
        }
        return books;
      }).then(function (books) {
        busy(false);
        if (!books || !books.length) {
          toast('책·장을 찾지 못했습니다. 이 PDF는 목차도 장 표제도 없습니다.', 5000);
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
        busy(true, '표지·저작권 앞부분을 읽는 중…');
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
      toast('PDF를 열지 못했습니다: ' + (e && e.message ? e.message : e), 4500);
    });
  }

  function reopenSaved(rec) {
    var inp = $('fileInput');
    inp.value = '';
    toast('「' + rec.name + '」 파일을 다시 선택해 주세요.', 4000);
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      if (f.name !== rec.name || f.size !== rec.size) {
        toast('목록을 만들 때와 다른 파일입니다. 같은 파일을 선택해 주세요.', 4500);
        return;
      }
      busy(true, 'PDF를 여는 중…');
      loadPdf(f).then(function (pdf) {
        S.source = 'upload';
        S.commentary = null;
        S.upload = { file: f, pdf: pdf, index: rec, key: rec.key, front: rec.front || null };
        var shown = function () { busy(false); renderUploadBooks(rec); };
        if (rec.front) { shown(); return; }
        busy(true, '표지·저작권 앞부분을 읽는 중…');
        readFrontMatter(pdf, firstChapterPage(rec.books)).then(function (front) {
          S.upload.front = front;
          rec.front = front;
          idbPut(rec);
          shown();
        }).catch(shown);
      }).catch(function (e) { busy(false); toast('PDF를 열지 못했습니다: ' + e.message, 4000); });
    };
    inp.click();
  }

  function extractPages(startPage, endPage) {
    var pdf = S.upload.pdf;
    if (!pdf) return Promise.reject(new Error('PDF가 연결되어 있지 않습니다. 파일을 다시 선택해 주세요.'));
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
      return out.filter(function (t) { return t && t.trim(); }).join('\n\n');
    });
  }

  /* -------------------------------------------------------------- 이벤트 */
  function bind() {
    $('backBtn').addEventListener('click', function () {
      if (!$('screenChapters').hidden) {
        if (S.source === 'upload') renderUploadBooks(S.upload.index);
        else renderBooks(S.commentary.name + ' — 책 선택', S.commentary.note || '', S.commentary.books);
        show('books');
      } else if (!$('screenBooks').hidden) {
        setHeader('성경 주석 범위 추출', '주석에서 원하는 책·장만 골라 Markdown · Word로 저장합니다');
        show('home');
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
  }

  /* ---------------------------------------------------------------- 시작 */
  function start() {
    if (S.started) return;
    S.started = true;
    bind();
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
      $('commentaryList').textContent = '데이터를 불러오지 못했습니다: ' + e.message;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

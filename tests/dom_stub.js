/* 아주 작은 DOM 스텁 — 브라우저 없이 app.js 를 실행해 보기 위한 테스트용 */
(function (global) {
  'use strict';

  function TextNode(v) { this.nodeType = 3; this.nodeValue = v; }

  function Element(tag) {
    this.nodeType = 1;
    this.tagName = (tag || 'div').toUpperCase();
    this.children = [];
    this.childNodes = [];
    this.attributes = {};
    this.style = {};
    this.dataset = {};
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this._text = '';
    this._classes = [];
    var self = this;
    this.classList = {
      add: function (c) { if (self._classes.indexOf(c) < 0) self._classes.push(c); self.className = self._classes.join(' '); },
      remove: function (c) { self._classes = self._classes.filter(function (x) { return x !== c; }); self.className = self._classes.join(' '); },
      contains: function (c) { return self._classes.indexOf(c) >= 0; }
    };
  }
  Object.defineProperty(Element.prototype, 'id', {
    get: function () { return this._id || ''; },
    set: function (v) { this._id = v; if (v) ids[v] = this; }
  });
  Object.defineProperty(Element.prototype, 'className', {
    get: function () { return this._classes.join(' '); },
    set: function (v) { this._classes = String(v).split(/\s+/).filter(Boolean); }
  });
  Object.defineProperty(Element.prototype, 'textContent', {
    get: function () {
      var s = this._text || '';
      for (var i = 0; i < this.childNodes.length; i++) {
        s += this.childNodes[i].nodeType === 3 ? this.childNodes[i].nodeValue : this.childNodes[i].textContent;
      }
      return s;
    },
    set: function (v) { this._text = v == null ? '' : String(v); this.childNodes = []; this.children = []; }
  });
  Object.defineProperty(Element.prototype, 'innerHTML', {
    get: function () { return this.textContent; },
    set: function (v) { this._text = ''; this.childNodes = []; this.children = []; }
  });
  Element.prototype.appendChild = function (n) {
    n.parent = this;
    this.childNodes.push(n);
    if (n.nodeType === 1) this.children.push(n);
    return n;
  };
  Element.prototype.removeChild = function (n) {
    this.childNodes = this.childNodes.filter(function (x) { return x !== n; });
    this.children = this.children.filter(function (x) { return x !== n; });
  };
  Element.prototype.addEventListener = function (ev, fn) {
    this._ev = this._ev || {};
    (this._ev[ev] = this._ev[ev] || []).push(fn);
  };
  Element.prototype.dispatch = function (ev, detail) {
    var e = detail || {};
    e.type = ev;
    e.target = e.target || this;
    var node = this;
    while (node) {
      var fns = (node._ev && node._ev[ev]) || [];
      for (var i = 0; i < fns.length; i++) fns[i].call(node, e);
      if (ev === 'click' && typeof node.onclick === 'function' && node === this) node.onclick.call(node, e);
      node = node.parent;
    }
    return e;
  };
  Element.prototype.click = function () { this.dispatch('click', {}); };
  Element.prototype.closest = function (sel) {
    var tag = sel.replace(/^\./, '').toUpperCase();
    var cls = sel.charAt(0) === '.' ? sel.slice(1) : null;
    var n = this;
    while (n) {
      if (n.nodeType === 1) {
        if (cls ? n.classList.contains(cls) : n.tagName === tag) return n;
      }
      n = n.parent;
    }
    return null;
  };
  Element.prototype.setAttribute = function (k, v) { this.attributes[k] = v; };
  Element.prototype.getAttribute = function (k) { return this.attributes[k]; };

  var ids = {};

  /* 아주 단순한 HTML 파서: id/class/data-* 속성과 중첩 구조만 본다 */
  function parseHTML(html) {
    var body = new Element('body');
    var stack = [body];
    var re = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;
    var m;
    while ((m = re.exec(html))) {
      if (m[1]) {
        if (stack.length > 1) stack.pop();
      } else if (m[2]) {
        var tag = m[2].toLowerCase();
        var attrs = m[3] || '';
        var el = new Element(tag);
        var idm = attrs.match(/id="([^"]+)"/);
        if (idm) { el.id = idm[1]; ids[idm[1]] = el; }
        var clm = attrs.match(/class="([^"]+)"/);
        if (clm) el.className = clm[1];
        var vm = attrs.match(/data-v="([^"]+)"/);
        if (vm) el.dataset.v = vm[1];
        if (/\bdisabled\b/.test(attrs.replace(/\w+="[^"]*"/g, ''))) el.disabled = true;
        if (/\bchecked\b/.test(attrs.replace(/\w+="[^"]*"/g, ''))) el.checked = true;
        if (/\bhidden\b/.test(attrs.replace(/\w+="[^"]*"/g, ''))) el.hidden = true;
        var tm = attrs.match(/type="([^"]+)"/);
        if (tm) el.type = tm[1];
        stack[stack.length - 1].appendChild(el);
        var selfClose = /^(meta|link|img|br|hr|input|source)$/.test(tag) || m[4] === '/';
        if (!selfClose) stack.push(el);
      } else if (m[5] && m[5].trim()) {
        stack[stack.length - 1].appendChild(new TextNode(m[5].replace(/\s+/g, ' ')));
      }
    }
    return body;
  }

  global.document = {
    readyState: 'complete',
    body: null,
    createElement: function (t) { return new Element(t); },
    createTextNode: function (v) { return new TextNode(v); },
    getElementById: function (id) { return ids[id] || null; },
    addEventListener: function () {},
    querySelector: function () { return null; }
  };
  global.window = global;
  global.window.scrollTo = function () {};
  global.Option = function (text, value) {
    var e = new Element('option');
    e.text = text;
    e.textContent = text;
    e.value = value;
    return e;
  };
  global.navigator = { clipboard: { writeText: function () { return Promise.resolve(); } } };
  global.indexedDB = {
    open: function () {
      var req = {};
      setTimeout(function () {
        req.result = {
          objectStoreNames: { contains: function () { return true; } },
          transaction: function () {
            return {
              objectStore: function () {
                return {
                  put: function () {}, getAll: function () { var r = {}; setTimeout(function () { r.result = []; if (r.onsuccess) r.onsuccess(); }); return r; }, delete: function () {}
                };
              },
              oncomplete: null
            };
          }
        };
        if (req.onsuccess) req.onsuccess();
      }, 0);
      return req;
    }
  };

  var downloads = [];
  global.Blob = function (parts, opts) { this.parts = parts; this.type = (opts || {}).type; this.size = parts && parts[0] && parts[0].length ? parts[0].length : 0; };
  global.URL = {
    createObjectURL: function (blob) { downloads.push(blob); return 'blob:test/' + (downloads.length - 1); },
    revokeObjectURL: function () {}
  };
  global.__downloads = downloads;
  global.__lastAnchor = null;

  global.setTimeout = global.setTimeout || function (f) { f(); return 0; };

  global.__dom = { ids: ids, parseHTML: parseHTML, Element: Element };
})(this);

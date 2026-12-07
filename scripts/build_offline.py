#!/usr/bin/env python3
"""Build single-file offline HTML editions of the commentary app.

Each file contains the app (HTML/CSS/JS) and one commentary's JSON data, so it
opens by double-click on Windows or macOS without a server or install.
Bible-text fetching still needs internet; PDF upload is left to the online app.
"""
import argparse
import json
import os
import re
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "offline")

PRELUDE = """
window.__OFFLINE_EDITION__ = true;
(function () {
  var els = {};
  var nodes = document.querySelectorAll('script[type="application/json"][data-key]');
  for (var i = 0; i < nodes.length; i++) els[nodes[i].getAttribute('data-key')] = nodes[i];
  var orig = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (url, opts) {
    var key = String(url);
    if (Object.prototype.hasOwnProperty.call(els, key)) {
      return Promise.resolve(new Response(els[key].textContent, {
        status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' }
      }));
    }
    return orig ? orig(url, opts) : Promise.reject(new Error('offline'));
  };
})();
"""

EXTRA_CSS = """
.offline-edition{
  margin:0 0 14px;padding:9px 12px;border-radius:11px;background:#f0e6cf;color:#6b5222;
  font-size:12.5px;font-weight:600;line-height:1.45;
}
.upload{display:none !important}
#manualLink{display:none !important}
.offline{display:none !important}
#offlineNow{display:none !important}
"""

README = """성경 주석 · 본문 추출 — 오프라인판
=====================================

1. 이 HTML 파일을 더블클릭하면 브라우저에서 바로 열립니다.
   설치나 인터넷 연결이 필요 없습니다. (윈도우·맥 공통)

2. 들어 있는 주석: {name}
   - 책을 고르고 장 범위를 정해 Markdown / Word(.docx, .doc)로 저장할 수 있습니다.
   - 표지·저작권 안내도 그대로 들어 있습니다.

3. 인터넷이 필요한 기능
   - '성경 본문(역본)' 탭: BHS·ESV·개역개정·NA28·새번역을 출판사 사이트에서
     실시간으로 가져오므로 인터넷이 필요합니다.
   - 'PDF 주석 올리기': 온라인 앱(https://cheonsan1.github.io/commentary-extractor/)에서
     사용해 주세요.

4. 데이터 출처
{source}

5. 저작권
{rights}
{terms}

문의: 천산중앙교회 · 박재덕 목사
"""


def esc_json(text):
    """Make JSON safe inside a <script type=application/json> block."""
    return text.replace("</", "<\\/")


def build_one(cid, name, only_book=None):
    man = json.load(open(os.path.join(ROOT, "data", "manifest.json"), encoding="utf-8"))
    c = next(x for x in man["commentaries"] if x["id"] == cid)
    c = json.loads(json.dumps(c))
    if only_book:
        c["books"] = [b for b in c["books"] if b["id"] == only_book]
        if not c["books"]:
            raise SystemExit("no such book: " + only_book)
    man2 = dict(man)
    man2["commentaries"] = [c]

    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    css = open(os.path.join(ROOT, "assets", "style.css"), encoding="utf-8").read()
    lib = open(os.path.join(ROOT, "assets", "lib.js"), encoding="utf-8").read()
    bible = open(os.path.join(ROOT, "assets", "bible.js"), encoding="utf-8").read()
    app = open(os.path.join(ROOT, "assets", "app.js"), encoding="utf-8").read()

    # inline CSS and drop PWA/external links
    html = html.replace('<link rel="stylesheet" href="assets/style.css">', "<style>\n" + css + "\n" + EXTRA_CSS + "\n</style>")
    html = re.sub(r'\n<link rel="manifest"[^>]*>', "", html)
    html = re.sub(r'\n<link rel="icon"[^>]*>', "", html)
    html = re.sub(r'\n<link rel="apple-touch-icon"[^>]*>', "", html)
    html = html.replace('<script src="vendor/pdf.min.js"></script>\n', "")

    # offline banner on the home screen
    banner = ('<p class="offline-edition">오프라인판 · ' + c["name"] +
              " — 인터넷 없이 열립니다. 성경 본문(역본)만 인터넷이 필요합니다.</p>")
    html = html.replace('<main id="screenHome" class="screen">',
                        '<main id="screenHome" class="screen">' + banner)

    # title
    html = html.replace('<title id="docTitle">성경 주석 범위 추출</title>',
                        '<title id="docTitle">' + c["name"] + ' — 오프라인</title>')
    html = html.replace('<h1 id="pageTitle">성경 주석 범위 추출</h1>',
                        '<h1 id="pageTitle">' + c["name"] + '</h1>')

    # embedded data blocks
    blocks = ['<script type="application/json" data-key="data/manifest.json">' +
              esc_json(json.dumps(man2, ensure_ascii=False)) + "</script>"]
    for b in c["books"]:
        path = os.path.join(ROOT, b["file"])
        raw = open(path, encoding="utf-8").read()
        blocks.append('<script type="application/json" data-key="' + b["file"] + '">' +
                      esc_json(raw) + "</script>")
    payload = "\n".join(blocks)

    scripts = ("<script>" + PRELUDE + "</script>\n" +
               "<script>" + lib + "</script>\n" +
               "<script>" + bible + "</script>\n" +
               "<script>" + app + "</script>")
    html = html.replace("<script src=\"assets/lib.js\"></script>\n"
                        "<script src=\"assets/bible.js\"></script>\n"
                        "<script src=\"assets/app.js\"></script>", payload + "\n" + scripts)

    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, ("%s-offline.html" % cid) if not only_book else ("%s-%s-offline.html" % (cid, only_book)))
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    return out, c


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only-book", default=None, help="test build with one book")
    args = ap.parse_args()

    targets = [("calvin", "칼빈 주석"), ("kd", "카일·델리치 구약주석"), ("mh", "매튜 헨리 주석")]
    made = []
    for cid, name in targets:
        out, c = build_one(cid, name, args.only_book)
        size = os.path.getsize(out) / 1000000
        print("%-8s %7.1f MB  %s" % (cid, size, out))
        made.append(out)

    if not args.only_book:
        man = json.load(open(os.path.join(ROOT, "data", "manifest.json"), encoding="utf-8"))
        readme = README.format(
            name="칼빈 주석 · 카일·델리치 구약주석 · 매튜 헨리 주석",
            source="\n".join("   - " + x["name"] + ": " + x["source"] for x in man["commentaries"]),
            rights="\n".join("   - " + x["name"] + ": " + x["cover"].get("rights", "") for x in man["commentaries"]),
            terms="\n".join("   - " + x["name"] + ": " + x["cover"].get("terms", "") for x in man["commentaries"]))
        readme_path = os.path.join(OUT_DIR, "README-오프라인.txt")
        open(readme_path, "w", encoding="utf-8").write(readme)

        zip_path = os.path.join(OUT_DIR, "commentary-offline-ko.zip")
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for p in made:
                z.write(p, os.path.basename(p))
            z.write(readme_path, os.path.basename(readme_path))
        print("zip      %7.1f MB  %s" % (os.path.getsize(zip_path) / 1000000, zip_path))


if __name__ == "__main__":
    main()

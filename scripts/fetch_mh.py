#!/usr/bin/env python3
"""
매튜 헨리 주석 데이터(66권)를 내려받아 scripts/_mh_raw/ 에 저장한다.

내장 데이터(data/mh/*.json)는 이미 만들어져 있으므로, 처음부터 다시 만들 때만
이 스크립트가 필요하다. 원본은 기존 앱(commentary-extract-cheonsan.vercel.app)이
공개하는 장별 JSON 이며, 132MB 원본 PDF 는 런타임 다운로드 한도(64MB)를 넘어
직접 받을 수 없어 이 경로를 쓴다.

사용법: python3 scripts/fetch_mh.py
"""
import json
import os
import urllib.request

BASE = "https://commentary-extract-cheonsan.vercel.app"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_mh_raw")
IDS = ["gen", "exo", "lev", "num", "deu", "jos", "jdg", "rut", "1sa", "2sa", "1ki", "2ki",
       "1ch", "2ch", "ezr", "neh", "est", "job", "psa", "pro", "ecc", "sng", "isa", "jer",
       "lam", "eze", "dan", "hos", "jol", "amo", "oba", "jon", "mic", "nah", "hab", "zep",
       "hag", "zec", "mal", "mat", "mrk", "luk", "jhn", "act", "rom", "1co", "2co", "gal",
       "eph", "php", "col", "1th", "2th", "1ti", "2ti", "tit", "phm", "heb", "jas", "1pe",
       "2pe", "1jn", "2jn", "3jn", "jud", "rev"]


def main():
    os.makedirs(OUT, exist_ok=True)
    manifest = {}
    with urllib.request.urlopen(f"{BASE}/data/manifest.json", timeout=30) as r:
        manifest = json.load(r)
    mh = [c for c in manifest["commentaries"] if c["id"] == "mh"][0]
    print("원본 목록:", len(mh["books"]), "권,", round(sum(b["bytes"] for b in mh["books"].values()) / 1e6, 1), "MB")
    for i, bid in enumerate(IDS, 1):
        path = os.path.join(OUT, bid + ".json")
        if os.path.exists(path):
            continue
        with urllib.request.urlopen(f"{BASE}/data/mh/{bid}.json", timeout=120) as r:
            data = r.read()
        open(path, "wb").write(data)
        print(f"  {i:2d}/{len(IDS)} {bid} {len(data)//1024}KB")


if __name__ == "__main__":
    main()

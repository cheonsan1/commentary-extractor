#!/usr/bin/env python3
"""내장 데이터 검증: 주석별 책·장 수, 정경 대조, 빈 본문 확인."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")

CANON = {
    "genesis": 50, "exodus": 40, "leviticus": 27, "numbers": 36, "deuteronomy": 34, "joshua": 24,
    "judges": 21, "ruth": 4, "1samuel": 31, "2samuel": 24, "1kings": 22, "2kings": 25,
    "1chronicles": 29, "2chronicles": 36, "ezra": 10, "nehemiah": 13, "esther": 10, "job": 42,
    "psalms": 150, "proverbs": 31, "ecclesiastes": 12, "song": 8, "isaiah": 66, "jeremiah": 52,
    "lamentations": 5, "ezekiel": 48, "daniel": 12, "hosea": 14, "joel": 3, "amos": 9,
    "obadiah": 1, "jonah": 4, "micah": 7, "nahum": 3, "habakkuk": 3, "zephaniah": 3, "haggai": 2,
    "zechariah": 14, "malachi": 4, "matthew": 28, "mark": 16, "luke": 24, "john": 21, "acts": 28,
    "romans": 16, "1corinthians": 16, "2corinthians": 13, "galatians": 6, "ephesians": 6,
    "philippians": 4, "colossians": 4, "1thessalonians": 5, "2thessalonians": 3, "1timothy": 6,
    "2timothy": 4, "titus": 3, "philemon": 1, "hebrews": 13, "james": 5, "1peter": 5,
    "2peter": 3, "1john": 5, "2john": 1, "3john": 1, "jude": 1, "revelation": 22,
}
KO = {"genesis": "창세기", "exodus": "출애굽기", "leviticus": "레위기", "numbers": "민수기",
      "deuteronomy": "신명기", "joshua": "여호수아", "judges": "사사기", "ruth": "룻기",
      "1samuel": "사무엘상", "2samuel": "사무엘하", "1kings": "열왕기상", "2kings": "열왕기하",
      "1chronicles": "역대상", "2chronicles": "역대하", "ezra": "에스라", "nehemiah": "느헤미야",
      "esther": "에스더", "job": "욥기", "psalms": "시편", "proverbs": "잠언",
      "ecclesiastes": "전도서", "song": "아가", "isaiah": "이사야", "jeremiah": "예레미야",
      "lamentations": "예레미야애가", "ezekiel": "에스겔", "daniel": "다니엘", "hosea": "호세아",
      "joel": "요엘", "amos": "아모스", "obadiah": "오바댜", "jonah": "요나", "micah": "미가",
      "nahum": "나훔", "habakkuk": "하박국", "zephaniah": "스바냐", "haggai": "학개",
      "zechariah": "스가랴", "malachi": "말라기", "matthew": "마태복음", "mark": "마가복음",
      "luke": "누가복음", "john": "요한복음", "acts": "사도행전", "romans": "로마서",
      "1corinthians": "고린도전서", "2corinthians": "고린도후서", "galatians": "갈라디아서",
      "ephesians": "에베소서", "philippians": "빌립보서", "colossians": "골로새서",
      "1thessalonians": "데살로니가전서", "2thessalonians": "데살로니가후서",
      "1timothy": "디모데전서", "2timothy": "디모데후서", "titus": "디도서", "philemon": "빌레몬서",
      "hebrews": "히브리서", "james": "야고보서", "1peter": "베드로전서", "2peter": "베드로후서",
      "1john": "요한일서", "2john": "요한이서", "3john": "요한삼서", "jude": "유다서",
      "revelation": "요한계시록"}


def main():
    man = json.load(open(os.path.join(DATA, "manifest.json"), encoding="utf-8"))
    problems = 0
    report = []
    for c in man["commentaries"]:
        print("=" * 78)
        print(f"{c['name']} ({c['id']}) — {len(c['books'])}권, {c['totalChars']:,}자")
        total_ch = 0
        for b in c["books"]:
            obj = json.load(open(os.path.join(DATA, c["id"], b["id"] + ".json"), encoding="utf-8"))
            nums = [x["n"] for x in obj["chapters"]]
            total_ch += len([n for n in nums if n > 0])
            canon = CANON[b["id"]]
            extra = [n for n in nums if n == 0]
            missing = [n for n in range(1, canon + 1) if n not in nums]
            empty = [x["n"] for x in obj["chapters"] if len(x["text"].strip()) < 200]
            flag = ""
            if missing or empty:
                flag = "  <-- " + ("빠진 장 " + str(missing) if missing else "") + \
                       (" 빈 장 " + str(empty) if empty else "")
                problems += len(missing) + len(empty)
            report.append((c["id"], b["id"], len(nums), canon, missing, empty))
            print(f"  {KO[b['id']]:8s} {len(nums):3d}장 (정경 {canon:3d})"
                  f"{' +서론' if extra else ''}{flag}")
        print(f"  → 장 합계 {total_ch:,}")
    print("=" * 78)
    print("문제:", problems)

    # 빈 장/빠진 장 요약
    miss = [(cid, bid, m) for cid, bid, _, _, m, _ in report if m]
    if miss:
        print("\n빠진 장 요약:")
        for cid, bid, m in miss:
            print(f"  {cid}/{KO[bid]}: {m}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

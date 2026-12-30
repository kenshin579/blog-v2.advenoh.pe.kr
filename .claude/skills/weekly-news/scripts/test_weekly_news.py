"""python3 -B .claude/skills/weekly-news/scripts/test_weekly_news.py"""
import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path

import weekly_news as wn

WEEK = dt.date(2026, 12, 28)


def candidate(number, group="rare", site=None, **extra):
    return {"id": number, "group": group, "site": site or f"블로그{number}", "title": f"제목 {number}", "url": f"https://a.example/{number}", **extra}


def pick(number, **extra):
    top = extra.get("top")
    return {"id": number, "category": "Development", "summary": ("가" * 90 if top else "가" * 20) + ".", "why": "까닭", **extra}


class DateTest(unittest.TestCase):
    def test_week(self):
        self.assertEqual(wn.last_week(dt.date(2027, 1, 4)), WEEK, "월요일에는 어제 끝난 주")
        self.assertEqual(wn.last_week(dt.date(2027, 1, 3)), dt.date(2026, 12, 21), "일요일에는 아직 끝나지 않았다")
        self.assertEqual(wn.slug_of(WEEK), "news-2027-01-04")

    def test_label_follows_thursday(self):
        for day, label in {(2026, 12, 28): "12월 5주", (2027, 1, 4): "1월 1주", (2027, 1, 25): "1월 4주", (2027, 2, 1): "2월 1주"}.items():
            self.assertEqual(wn.week_label(dt.date(*day)), label)


class TextTest(unittest.TestCase):
    def test_clean_url(self):
        for url, want in {
            "https://news.hada.io/topic?id=39989&utm_source=geeknews&utm_medium=rss": "https://news.hada.io/topic?id=39989",
            "https://medium.com/daangn/글-ab12?source=rss----4505f82a2dbd---4": "https://medium.com/daangn/%EA%B8%80-ab12",
            "https://a.example/x_(y)?source=home#top": "https://a.example/x_%28y%29?source=home",
        }.items():
            self.assertEqual(wn.clean_url(url), want)
        with self.assertRaises(SystemExit):
            wn.clean_url("javascript:alert(1)")
        self.assertEqual(wn.url_key("https://www.a.example/x/?utm_source=b"), wn.url_key("https://a.example/x"))

    def test_site_name(self):
        for title, want in {
            "GeekNews - 개발/기술/스타트업 뉴스 서비스": "GeekNews", "당근 기술 블로그 - Medium": "당근 기술 블로그",
            "MUSINSA techblog — 무신사 테크 블로그 - Medium": "MUSINSA techblog", "요즘IT": "요즘IT",
        }.items():
            self.assertEqual(wn.site_name(title), want)

    def test_markdown_text(self):
        self.assertEqual(wn.markdown_text("24~25일 $5와 [링크] <b> `a_b$` a_b"), r"24\~25일 \$5와 \[링크\] &lt;b&gt; `a_b$` a\_b")


class SlotTest(unittest.TestCase):
    now = dt.datetime(2027, 1, 4, 6, tzinfo=wn.KST)

    def ago(self, *days):
        return [self.now - dt.timedelta(days=d) for d in days]

    def test_groups(self):
        busy = [self.now - dt.timedelta(minutes=30 * i) for i in range(57)]
        self.assertEqual(wn.group_of(wn.weekly_rate(busy, self.now)), "many", "구독한 지 하루 지났어도 많은 곳은 많다")
        self.assertEqual(wn.group_of(wn.weekly_rate(self.ago(10) * 30 + self.ago(9, 8, 7, 6, 5, 4, 3, 2, 1), self.now)), "often", "구독할 때 한꺼번에 들어온 글은 세지 않는다")
        self.assertEqual(wn.group_of(wn.weekly_rate(self.ago(0.5, 200), self.now)), "rare")
        self.assertEqual(wn.weekly_rate([], self.now), 0)


class PicksTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.items = {n: candidate(n) for n in range(1, 9)} | {n: candidate(n, "many", "GeekNews") for n in range(10, 17)}
        for n in self.items:
            (self.folder / f"{n}.txt").write_text("가" * 300)
        self.picks = {"headline": "큰 소식 하나", "items": [pick(1, top=True), pick(2, top=True), pick(10, top=True), pick(3)]}

    def errors(self, *items):
        return " / ".join(wn.check_picks({**self.picks, "items": [*self.picks["items"], *items]}, self.items, self.folder)[0])

    def test_good(self):
        self.assertEqual(self.errors(), "")

    def test_bad(self):
        self.assertIn("후보에 없는", self.errors(pick(999)))
        self.assertIn("두 번 고른", self.errors(pick(3)))
        self.assertIn("top 은 3개", self.errors(pick(4, top=True)))
        self.assertIn("category", self.errors(pick(4, category="기타")))
        self.assertIn("요약은 15~110자", self.errors(pick(4, summary="짧다.")))
        self.assertIn("마침표", self.errors(pick(4, summary="가" * 20)))
        self.assertIn("주소나 태그", self.errors(pick(4, summary="https://b.example 에서 볼 수 있다고 한다.")))
        self.assertIn("5개까지", self.errors(*(pick(n) for n in range(11, 16))))
        (self.folder / "4.txt").write_text("짧다")
        self.assertIn("본문을 읽지 못한", self.errors(pick(4)))

    def test_render(self):
        text = wn.render(WEEK, self.picks, self.items)
        self.assertIn('title: "12월 5주 IT 뉴스: 큰 소식 하나"', text)
        self.assertIn("date: 2027-01-04\nupdate: 2027-01-04", text)
        self.assertIn("## 📰 이번 주 세 가지\n\n**[제목 1](https://a.example/1)** · 블로그1", text)
        self.assertEqual(text.count("## 💻 Development"), 1)
        self.assertIn("* **[제목 3](https://a.example/3)** · 블로그3\\\n  가", text)
        self.assertIn("update: 2027-01-05", wn.render(WEEK, self.picks, self.items, dt.date(2027, 1, 5)))

    def test_not_verified(self):
        row = {"id": 1, "title": "제목", "summary": "요약."}
        good = {"id": 1, "hash": wn.item_hash(row), "ok": True}
        (self.folder / "to_verify.json").write_text(json.dumps([{**row, "hash": good["hash"]}]))
        for answer, passed in ((good, True), ({**good, "ok": False}, False), ({**good, "ok": "true"}, False), ({**good, "hash": "옛것"}, False)):
            (self.folder / "verify.json").write_text(json.dumps([answer]))
            self.assertEqual(wn.not_verified(self.folder) == [], passed, answer)


if __name__ == "__main__":
    unittest.main()

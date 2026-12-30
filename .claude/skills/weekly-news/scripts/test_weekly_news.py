"""python3 -B .claude/skills/weekly-news/scripts/test_weekly_news.py"""
import argparse
import contextlib
import datetime as dt
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import weekly_news as wn

WEEK = dt.date(2026, 12, 28)


def candidate(number, group="rare", site=None, **extra):
    return {"id": number, "group": group, "site": site or f"블로그{number}", "title": f"제목 {number}", "url": f"https://a.example/{number}", **extra}


def pick(number, **extra):
    text = {"what": "가" * 40 + ".", "matters": "나" * 30 + "."} if extra.get("top") else {"summary": "가" * 20 + "."}
    return {"id": number, "category": "Development", **text, "why": "까닭", **extra}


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
        for url in ("javascript:alert(1)", "/posts/1", "", "https://[x"):
            with self.assertRaises(ValueError):
                wn.clean_url(url)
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
        self.assertIn("요약(summary)은 15~110자", self.errors(pick(4, summary="짧다.")))
        self.assertIn("마침표", self.errors(pick(4, summary="가" * 20)))
        self.assertIn("주소나 태그", self.errors(pick(4, summary="https://b.example 에서 볼 수 있다고 한다.")))
        self.assertIn("5개까지", self.errors(*(pick(n) for n in range(11, 16))))
        (self.folder / "4.txt").write_text("짧다")
        self.assertIn("본문을 읽지 못한", self.errors(pick(4)))

    def test_bad_top(self):
        def errors(**extra):
            return " / ".join(wn.check_picks({**self.picks, "items": [pick(1, top=True, **extra), *self.picks["items"][1:]]}, self.items, self.folder)[0])

        self.assertEqual(errors(todo="glibc 를 업데이트한다."), "")
        self.assertEqual(errors(todo=""), "", "할 일은 없어도 된다")
        self.assertIn("왜 중요한가(matters)은 20~150자", errors(matters=""))
        self.assertIn("할 일(todo)이 마침표로", errors(todo="glibc 를 업데이트한다"))
        self.assertIn("무슨 일(what)에 주소나 태그", errors(what="<b>" + "가" * 40 + "."))
        self.assertIn("summary 대신", errors(summary="가" * 90 + "."))

    def test_render(self):
        text = wn.render(WEEK, self.picks, self.items)
        self.assertIn('title: "12월 5주 IT 뉴스: 큰 소식 하나"', text)
        self.assertIn("date: 2027-01-04\nupdate: 2027-01-04", text)
        self.assertIn("## 이번 주 세 가지\n\n<div class=\"news-top\">\n\n**[제목 1](https://a.example/1)**\\\n<small>블로그1</small>\n\n* **무슨 일** 가", text)
        self.assertNotIn("할 일", text)
        self.assertIn("* **할 일** `su` 를 막는다.\n\n</div>", wn.render(WEEK, {**self.picks, "items": [pick(1, top=True, todo="`su` 를 막는다.")]}, self.items))
        self.assertEqual(text.count("## Development"), 1)
        self.assertIn("* **[제목 3](https://a.example/3)**\\\n  " + "가" * 20 + ".\\\n  <small>블로그3</small>\n\n</div>", text)
        self.assertEqual(text.count("<div"), text.count("</div>"))
        self.assertIn("update: 2027-01-05", wn.render(WEEK, self.picks, self.items, dt.date(2027, 1, 5)))

    def test_not_verified(self):
        def left(answers, picks=self.picks):
            (self.folder / "verify.json").write_text(json.dumps(answers))
            return wn.not_verified(self.folder, picks, self.items)

        good = [{"id": r["id"], "hash": r["hash"], "ok": True} for r in wn.verify_rows(self.picks, self.items)]
        self.assertEqual(left(good), [])
        for answer in ({**good[0], "ok": False}, {**good[0], "ok": "true"}, {**good[0], "hash": "옛것"}):
            self.assertEqual(len(left([answer, *good[1:]])), 1, answer)
        self.assertEqual(len(left(good[1:])), 1)
        first, *rest = self.picks["items"]
        for changed in ({**first, "what": "다" * 40 + "."}, {**first, "matters": "다" * 40 + "."}, {**first, "todo": "이것을 한다고 한다."}, {**first, "title": "바꾼 제목"}, pick(4, top=True)):
            self.assertEqual(len(left(good, {**self.picks, "items": [changed, *rest]})), 1, "확인한 뒤에 picks 를 바꿨다")


class CollectTest(unittest.TestCase):
    def test_broken_url_drops_only_that_item(self):
        def item(number, url):
            return {"id": number, "subscription_id": 7, "date": "2026-12-30T09:00:00+09:00", "title": f"제목 {number}", "url": url, "intro": ""}

        answers = {
            "/api/subscriptions": {"folders": [{"id": i, "name": n} for i, n in enumerate(wn.FOLDERS)],
                                   "items": [{"id": 7, "folder_id": 0, "title": "블로그", "site_url": "https://a.example", "failing_since": None}]},
            "/api/feed-items": {"items": [item(1, "/posts/1"), item(2, "https://a.example/2"), item(3, "https://a.example/3")], "next_cursor": ""},
        }
        with tempfile.TemporaryDirectory() as name, \
                mock.patch.multiple(wn, CACHE=Path(name), run=mock.Mock(return_value=""), repo_root=lambda: Path(name),
                                    published_urls=lambda root: {"a.example/3"}, summora=lambda path: answers[path.split("?")[0]]), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            wn.cmd_collect(argparse.Namespace(week=WEEK))
            got = json.loads((Path(name) / str(WEEK) / "candidates.json").read_text())["items"]
        self.assertEqual({c["id"] for c in got}, {2})
        self.assertIn("주소가 이상해서 뺀 글\n[1] 블로그 | 제목 1", out.getvalue())


class BodyTest(unittest.TestCase):
    def test_geeknews_is_left_to_claude(self):
        asked = []

        def http(url, **kwargs):
            asked.append(url)
            return 200, json.dumps({"content": "가" * 3000}).encode()

        items = {1: candidate(1, url="https://news.hada.io/topic?id=1"), 2: candidate(2)}
        with tempfile.TemporaryDirectory() as name, mock.patch.multiple(wn, CACHE=Path(name), http=http, candidate_map=lambda folder: items), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            wn.cmd_body(argparse.Namespace(week=WEEK, ids=[1, 2], again=False))
            sizes = [len((Path(name) / str(WEEK) / "bodies" / f"{n}.txt").read_text()) for n in items]
        self.assertEqual(sizes, [0, 3000], "잘린 글을 읽은 것으로 치지 않는다")
        self.assertEqual(asked, [f"{wn.SUMMORA}/api/feed-items/2"])
        self.assertIn("WebFetch 로 https://news.hada.io/topic?id=1", out.getvalue())


class MergeTest(unittest.TestCase):
    def merge(self, views, pages):
        """gh 와 페이지가 차례로 이렇게 답할 때 merge 가 부른 gh 명령."""
        calls, views, pages = [], iter(views), iter(pages)

        def gh(*args, check=True):
            calls.append(args[:2])
            return next(views) if args[1] == "view" else ""

        clock = mock.Mock(monotonic=mock.Mock(side_effect=range(0, 100000, 15)))
        with tempfile.TemporaryDirectory() as name, \
                mock.patch.multiple(wn, CACHE=Path(name), gh=gh, time=clock, open_pr=lambda slug: [{"number": 9, "url": "https://pr.example/9"}],
                                    page_ok=lambda url, texts: next(pages, False)), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            folder = wn.work(WEEK)
            wn.save(folder / "picks.json", {"headline": "큰 소식"})
            wn.save(folder / "to_verify.json", [{"title": "제목"}])
            with contextlib.suppress(SystemExit):
                wn.cmd_merge(argparse.Namespace(week=WEEK))
        return [c[1] for c in calls if c[1] != "view"]

    def test_merge(self):
        def view(conclusion):
            return json.dumps({"statusCheckRollup": [{"name": "preview", "conclusion": conclusion}]})

        self.assertEqual(self.merge(["", view(""), view("SUCCESS")], [False, True, True]), ["merge"], "한두 번 끊겨도 머지한다")
        self.assertEqual(self.merge([view("FAILURE")], []), ["comment"])
        self.assertEqual(self.merge([view("SUCCESS")], []), ["comment"], "글이 끝내 안 열리면 멈추고 까닭을 남긴다")
        self.assertEqual(self.merge(iter(lambda: "", 1), []), ["comment"], "끝내 못 읽으면 멈추고 까닭을 남긴다")


if __name__ == "__main__":
    unittest.main()

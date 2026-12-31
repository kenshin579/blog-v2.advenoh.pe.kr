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
        (self.folder / "bodies").mkdir()
        for n in self.items:
            (self.folder / "bodies" / f"{n}.txt").write_text("가" * 300)
        self.picks = {"headline": "큰 소식 하나", "items": [pick(1, top=True), pick(2, top=True), pick(10, top=True), pick(3)]}

    def errors(self, *items):
        return " / ".join(wn.check_picks({**self.picks, "items": [*self.picks["items"], *items]}, self.items, self.folder)[0])

    def test_good(self):
        self.assertEqual(self.errors(), "")

    def test_bad(self):
        self.assertIn("후보에 없는", self.errors(pick(999)))
        self.assertIn("두 번 고른", self.errors(pick(3)))
        self.assertIn("top 은 3개", self.errors(pick(4, top=True)))
        self.assertIn("요약(summary)은 15~110자", self.errors(pick(4, summary="짧다.")))
        self.assertIn("마침표", self.errors(pick(4, summary="가" * 20)))
        self.assertIn("주소나 태그", self.errors(pick(4, summary="https://b.example 에서 볼 수 있다고 한다.")))
        self.assertIn("5개까지", self.errors(*(pick(n) for n in range(11, 16))))
        (self.folder / "bodies" / "4.txt").write_text("짧다")
        self.assertIn("본문을 읽지 못한", self.errors(pick(4)))

    def test_category(self):
        for name in ("Security", "Career", "Data", "Open Source", "데이터"):
            self.assertEqual(self.errors(pick(4, category=name)), "", name)
        for name in (None, "", "A", "가" * 21, "<b>Data</b>", "Data\n", "Data [1]", "# Data"):
            self.assertIn("2~20자", self.errors(pick(4, category=name)), name)
        self.assertIn("AI / ML 로 적는다", self.errors(pick(4, category="AI/ML")))
        self.assertIn("Security 로 적는다", self.errors(pick(4, category="security")))
        kinds = [pick(n, category=f"새 분류 {n}") for n in (4, 5, 6, 11, 12)]
        self.assertEqual(self.errors(*kinds), "")
        self.assertIn("6개까지다: 7개", self.errors(*kinds, pick(13, category="새 분류 13")))

        rows = [pick(1, top=True, category="Cloud & Infra"), *(pick(n, category=c) for n, c in enumerate(("Misc", "Data", "Security", "Career", "Data", "AI / ML"), 3))]
        text = wn.render(WEEK, {**self.picks, "items": rows}, self.items)
        self.assertEqual([line for line in text.splitlines() if line.startswith("## ")][1:], ["## AI / ML", "## Security", "## Data", "## Career", "## Misc"])
        self.assertLess(text.index("제목 4"), text.index("제목 7"))
        self.assertLess(text.index("제목 7"), text.index("## Career"))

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

        self.items[10]["url"] = "https://news.hada.io/topic?id=1"
        good = [{"id": r["id"], "hash": r["hash"], "ok": True, "web": True} for r in wn.verify_rows(self.picks, self.items, self.folder)]
        self.assertEqual(left(good), [])
        self.assertIn("[10] 확인하는 쪽이 https://news.hada.io/topic?id=1 을", "".join(left([{**a, "web": None} for a in good])))
        self.assertIn("[제목] 확인하지 않았거나", "".join(left(good, {**self.picks, "headline": "다른 큰 소식"})))
        for answer in ({**good[0], "ok": False}, {**good[0], "ok": "true"}, {**good[0], "hash": "옛것"}):
            self.assertEqual(len(left([answer, *good[1:]])), 1, answer)
        self.assertEqual(len(left(good[1:])), 1)
        first, *rest = self.picks["items"]
        for changed in ({**first, "what": "다" * 40 + "."}, {**first, "matters": "다" * 40 + "."}, {**first, "todo": "이것을 한다고 한다."}, {**first, "title": "바꾼 제목"}):
            self.assertEqual(len(left(good, {**self.picks, "items": [changed, *rest]})), 1, "확인한 뒤에 picks 를 바꿨다")
        swapped = left(good, {**self.picks, "items": [pick(4, top=True), *rest]})
        self.assertEqual([line.split()[0] for line in swapped], ["[제목]", "[4]"], "글을 바꾸면 제목도 다시 확인받는다")


    def image(self, number, data=b"\x89PNG", **extra):
        path = self.folder / "images" / str(number) / "1.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return {"file": "1.png", "alt": "처리 시간이 9시간에서 1시간으로 준 막대", **extra}

    def test_image(self):
        geek = candidate(10, "many", "GeekNews", url="https://news.hada.io/topic?id=1", image="https://a.example/feed.png")
        self.items[10] = geek
        self.assertEqual(self.errors(pick(4, image=self.image(4))), "")
        self.assertIn("받아 둔 파일", self.errors(pick(4, image={**self.image(4), "file": "../../secret.png"})))
        self.assertIn("받아 둔 파일", self.errors(pick(4, image={**self.image(4), "file": "2.png"})))
        self.assertIn("alt 는", self.errors(pick(4, image=self.image(4, alt="표"))))
        self.items[11] = {**geek, "id": 11}
        self.assertIn("원문이 어디인지", self.errors(pick(11, image=self.image(11))))
        (self.folder / "bodies" / "4.txt").write_text("가" * 300 + " 무단 전재와 복사, 배포 등을 금합니다.")
        self.assertIn("막는다고", self.errors(pick(4, image=self.image(4))))

        items = [pick(1, top=True, image=self.image(1)), pick(3, image=self.image(3)), pick(10, image=self.image(10, **{"from": "원문 GitHub"})), pick(5)]
        text = wn.render(WEEK, {**self.picks, "items": items}, self.items)
        self.assertIn("<small>블로그1</small>\n\n![처리 시간이 9시간에서 1시간으로 준 막대](1.png)\\\n<small>그림: 원문</small>\n\n* **무슨 일**", text)
        self.assertIn(".\\\n  ![처리 시간이 9시간에서 1시간으로 준 막대](3.png)\\\n  <small>글과 그림: 블로그3</small>", text)
        self.assertIn("<small>GeekNews, 그림: 원문 GitHub</small>", text)
        self.assertEqual(text.count("!["), 3)
        self.assertNotIn("feed.png", wn.render(WEEK, {**self.picks, "items": [pick(10)]}, self.items), "고르지 않은 그림은 싣지 않는다")

    def test_changed_image_needs_verify_again(self):
        def hashed(**extra):
            return wn.verify_rows({"headline": "큰 소식", "items": [pick(3, image=self.image(3, **extra))]}, self.items, self.folder)[1]["hash"]

        self.assertEqual(hashed(), hashed())
        self.assertEqual(len({hashed(), hashed(data=b"\x89PNG2"), hashed(alt="다른 설명을 적은 그림이다"), hashed(**{"from": "다른 곳"})}), 4)


class ImageTest(unittest.TestCase):
    def test_no_copy(self):
        for text in ("요즘IT의 모든 콘텐츠는 무단 전재와 복사, 배포 등을 금합니다.", "재배포를 금지합니다", "This may not be reproduced without permission."):
            self.assertTrue(wn.NO_COPY.search(text), text)
        for text in ("© LY Corporation", "Licensed under AGPL-3.0", "배포를 자동으로 멈춘다"):
            self.assertFalse(wn.NO_COPY.search(text), text)

    def test_is_public(self):
        for url in ("http://127.0.0.1/a.png", "http://192.168.0.1/", "http://[::1]/", "file:///etc/passwd", "https://", "https://[x"):
            self.assertFalse(wn.is_public(url), url)

    def test_page(self):
        page = wn.Page('<p>글</p><script>"무단 전재"</script><img src="a.png" alt="표"><img data-src="b.png" src="data:x"><img alt="빈">')
        self.assertEqual(page.images, [("a.png", "표"), ("b.png", "")])
        self.assertEqual(page.texts, ["글"])
        page = wn.Page('<picture><source media="(prefers-color-scheme: dark)" srcset="d.svg"><source media="(prefers-color-scheme: light)" srcset="l.svg 1x"><img src="d.svg"></picture><img src="c.png">')
        self.assertEqual([src for src, _ in page.images], ["l.svg", "c.png"])

    def test_images(self):
        def picture(width, height):
            with tempfile.TemporaryDirectory() as name:
                wn.subprocess.run([ffmpeg, "-v", "error", "-f", "lavfi", "-i", f"color=red:s={width}x{height}:d=0.04", "-frames:v", "1", f"{name}/a.png"], check=True)
                return Path(name, "a.png").read_bytes()

        ffmpeg = wn.shutil.which("ffmpeg")
        if not ffmpeg:
            self.skipTest("ffmpeg 이 없다")
        web = {"https://a.example/1": b'<img src="/icon.png"><img src="/big.png" alt="x"><img src="/big.png"><img src="/list.png">', "https://a.example/icon.png": picture(64, 64),
               "https://a.example/big.png": picture(1600, 800), "https://a.example/list.png": b"#EXTM3U\nfile:///etc/passwd", "https://a.example/feed.png": picture(800, 400),
               "https://a.example/2": "<p>무단 전재를 금합니다</p><img src='/big.png'>".encode(), "https://cdn-images-1.medium.com/a.png": picture(500, 300),
               "https://a.example/4": "<p>무단전재 및 재배포 금지</p><img src='/big.png'>".encode("cp949")}
        items = {1: candidate(1, image="https://a.example/feed.png"), 2: candidate(2), 3: candidate(3, url="https://news.hada.io/topic?id=1"), 4: candidate(4),
                 5: candidate(5, image="https://a.example/feed.png"), 6: candidate(6, image="https://cdn-images-1.medium.com/a.png"), 7: candidate(7, image="https://cdn-images-1.medium.com/a.png")}
        with tempfile.TemporaryDirectory() as name, mock.patch.multiple(wn, CACHE=Path(name), candidate_map=lambda folder: items, download=lambda url: web.get(url, b"")), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            (wn.work(WEEK) / "bodies" / "6.txt").write_text("가" * 300)
            wn.cmd_images(argparse.Namespace(week=WEEK, ids=list(items)))
            files = sorted(p.relative_to(Path(name) / str(WEEK)).as_posix() for p in Path(name).rglob("*.png"))
        self.assertEqual(files, ["images/1/1.png", "images/1/2.png", "images/6/1.png"], "아이콘, 같은 그림, 그림이 아닌 파일은 뺀다")
        self.assertIn("1.png 800x400", out.getvalue())
        self.assertIn("2.png 1200x600 x", out.getvalue())
        for n in (2, 4):
            self.assertRegex(out.getvalue(), rf"\[{n}\] .*\n  옮겨 싣기를 막는다")
        for n in (5, 7):
            self.assertRegex(out.getvalue(), rf"\[{n}\] .*\n  페이지를 열지 못해", "금지 문구를 볼 수 없으면 쓰지 않는다")
        self.assertRegex(out.getvalue(), r"\[3\] .*\n  다른 글을 소개하는 곳")


class PublishedTest(unittest.TestCase):
    def test_published_urls(self):
        with tempfile.TemporaryDirectory() as name:
            for slug, number in (("news-2027-01-04", 1), ("news-2027-01-11", 2)):
                post = Path(name, "contents", "weekly", slug, "index.md")
                post.parent.mkdir(parents=True)
                post.write_text(f"**[제목](https://a.example/{number})**\n")
            for args in (("init", "-q"), ("add", "."), ("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "x"), ("update-ref", "refs/remotes/origin/main", "HEAD")):
                wn.run("git", *args, cwd=Path(name))
            self.assertEqual(wn.published_urls(Path(name), "news-2027-01-18"), {wn.url_key("https://a.example/1"), wn.url_key("https://a.example/2")})
            self.assertEqual(wn.published_urls(Path(name), "news-2027-01-11"), {wn.url_key("https://a.example/1")}, "고치는 호의 글은 후보에 남긴다")

    def test_open_pr(self):
        def pr(number, branch, *labels):
            return {"number": number, "headRefName": branch, "labels": [{"name": n} for n in labels]}

        rows = [pr(1, "news/news-2027-01-04", wn.LABEL), pr(2, "news/news-2027-01-11", wn.LABEL), pr(3, "feat/x"), pr(4, "news/news-2027-01-04", "bug")]
        with mock.patch.object(wn, "gh", return_value=json.dumps(rows)) as gh:
            self.assertEqual([p["number"] for p in wn.open_pr()], [1, 2])
            self.assertEqual([p["number"] for p in wn.open_pr("news-2027-01-04")], [1])
        self.assertNotIn("--label", gh.call_args.args, "라벨로 물으면 방금 만든 PR 이 늦게 나온다")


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
                                    published_urls=lambda root, slug: {"a.example/3"}, summora=lambda path: answers[path.split("?")[0]]), \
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
    def merge(self, views, pages, image=b"\x89PNG", prs=()):
        """gh 와 페이지가 차례로 이렇게 답할 때 merge 가 부른 gh 명령."""
        calls, views, pages, prs = [], iter(views), iter(pages), iter(prs)

        def gh(*args, check=True):
            calls.append(args[:2])
            return next(views) if args[1] == "view" else ""

        clock = mock.Mock(monotonic=mock.Mock(side_effect=range(0, 100000, 15)))
        with tempfile.TemporaryDirectory() as name, \
                mock.patch.multiple(wn, CACHE=Path(name), gh=gh, time=clock, open_pr=lambda slug: next(prs, [{"number": 9, "url": "https://pr.example/9"}]),
                                    page_ok=lambda url, texts: next(pages, False), http=lambda url, **kwargs: (200, image)), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            folder = wn.work(WEEK)
            wn.save(folder / "picks.json", {"headline": "큰 소식", "items": [{"id": 1, "image": {"file": "1.png"}}]})
            wn.save(folder / "to_verify.json", [{"title": "큰 소식"}, {"title": "제목"}])
            with contextlib.suppress(SystemExit):
                wn.cmd_merge(argparse.Namespace(week=WEEK))
        return [c[1] for c in calls if c[1] != "view"]

    def test_merge(self):
        def view(conclusion):
            return json.dumps({"statusCheckRollup": [{"name": "preview", "conclusion": conclusion}]})

        self.assertEqual(self.merge(["", view(""), view("SUCCESS")], [False, True, True]), ["merge"], "한두 번 끊겨도 머지한다")
        self.assertEqual(self.merge([view("SUCCESS")], [True, True], prs=[[], []]), ["merge"], "방금 만든 PR 이 늦게 나와도 머지한다")
        self.assertEqual(self.merge([view("SUCCESS")], [True, True], prs=[[]] * 99), [], "PR 이 끝내 없으면 그만둔다")
        self.assertEqual(self.merge([view("FAILURE")], []), ["comment"])
        self.assertEqual(self.merge([view("SUCCESS")], [True] * 99, b"<html>"), ["comment"], "그림이 안 열리면 멈춘다")
        self.assertEqual(self.merge([view("SUCCESS")], []), ["comment"], "글이 끝내 안 열리면 멈추고 까닭을 남긴다")
        self.assertEqual(self.merge(iter(lambda: "", 1), []), ["comment"], "끝내 못 읽으면 멈추고 까닭을 남긴다")


if __name__ == "__main__":
    unittest.main()

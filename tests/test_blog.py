import re
from datetime import date
from pathlib import Path

import pytest
from starlette.requests import Request

from src.web import blog, pages

STATIC = Path(blog.__file__).parent / "static"


def write(folder: Path, slug: str, head: str, body: str = "Some words here.\n") -> Path:
    p = folder / f"{slug}.md"
    p.write_text(f"---\n{head}\n---\n\n{body}", encoding="utf-8")
    return p


HEAD = 'title: "T"\ntopic: tutorials\ndate: 2026-11-05\ndescription: "D"'


def test_parse_minimal(tmp_path):
    a = blog.parse(write(tmp_path, "hello-world", HEAD, "## Part\n\nText with a [link](/#explore).\n"))
    assert (a.slug, a.title, a.topic.id, a.date, a.minutes) == ("hello-world", "T", "tutorials", date(2026, 11, 5), 1)
    assert "<h2>Part</h2>" in a.html and '<a href="/#explore">link</a>' in a.html
    assert a.url == "/blog/hello-world"


@pytest.mark.parametrize("head, error", [
    ('title: "T"\ntopic: tutorials\ndate: 2026-11-05', "missing"),
    (HEAD + "\ncolour: red", "unknown"),
    (HEAD.replace("tutorials", "news"), "topic"),
    (HEAD.replace("2026-11-05", '"soon"'), "date"),
    (HEAD + '\ntry: "https://example.com"', "path of this site"),
])
def test_parse_rejects_bad_headers(tmp_path, head, error):
    with pytest.raises(ValueError, match=error):
        blog.parse(write(tmp_path, "post", head))


def test_parse_rejects_bad_slug(tmp_path):
    with pytest.raises(ValueError, match="file name"):
        blog.parse(write(tmp_path, "My_Post", HEAD))


def test_reading_time(tmp_path):
    a = blog.parse(write(tmp_path, "long", HEAD, "word " * 401))
    assert a.minutes == 3                       # 401 words / 200 per minute, rounded up


def test_load_order_drafts_and_translations(tmp_path):
    write(tmp_path, "old", HEAD.replace("2026-11-05", "2026-11-01"))
    write(tmp_path, "new", HEAD.replace("2026-11-05", "2026-11-09"))
    write(tmp_path, "draft", HEAD + "\ndraft: true")
    (tmp_path / "new.de.md").write_text("not read yet", encoding="utf-8")
    assert [a.slug for a in blog.load(tmp_path)] == ["new", "old"]


def test_next_in_topic_and_counts(tmp_path):
    write(tmp_path, "a", HEAD.replace("2026-11-05", "2026-11-09"))
    write(tmp_path, "b", HEAD.replace("tutorials", "dev").replace("2026-11-05", "2026-11-08"))
    write(tmp_path, "c", HEAD.replace("2026-11-05", "2026-11-07"))
    items = blog.load(tmp_path)
    by = {a.slug: a for a in items}
    assert blog.next_in_topic(by["a"], items).slug == "c"       # next older in the same topic, "b" skipped
    assert blog.next_in_topic(by["c"], items) is None           # the oldest has none
    assert blog.next_in_topic(by["b"], items) is None
    assert blog.counts(items) == {"all": 3, "tutorials": 2, "dev": 1}


def test_real_articles_are_valid():
    items = blog.load()
    assert {a.slug for a in items} >= {"what-is-spherex", "spot-moving-objects", "sky-sphere-guide"}
    for a in items:
        for path in (a.thumb, a.cover):
            if path:
                assert (STATIC / path.removeprefix("/static/")).is_file(), path
        for f in re.findall(r'src="/static/blog/([^"]+)"', a.html):     # diagrams in the text
            assert (STATIC / "blog" / f).is_file(), f


def request(path):
    return Request({"type": "http", "method": "GET", "path": path, "headers": [], "query_string": b"",
                    "scheme": "http", "server": ("testserver", 80)})


def test_blog_page_topic_filter():
    r = pages.blog_page(request("/blog"), topic="dev")
    html = r.body.decode()
    assert r.status_code == 200
    assert 'data-topic="dev" aria-pressed="true"' in html
    assert html.count(" hidden>") >= 1                          # tutorial cards hidden for the dev topic
    assert "No posts in this topic yet." in html
    html_all = pages.blog_page(request("/blog"), topic="nonsense").body.decode()
    assert 'data-topic="all" aria-pressed="true"' in html_all  # unknown topic -> All


def test_article_page_and_not_found():
    r = pages.article_page(request("/blog/what-is-spherex"), "what-is-spherex")
    html = r.body.decode()
    assert r.status_code == 200
    assert "<h1>What is SPHEREx, and why look at the same sky twice?</h1>" in html
    assert 'property="og:image" content="http://testserver/static/blog/orion-nebula.jpg"' in html
    assert "Next in Mini tutorials" in html and 'href="/blog/spot-moving-objects"' in html
    assert pages.article_page(request("/blog/nope"), "nope").status_code == 404


def test_header_links_to_the_tools():
    html = pages.blog_page(request("/blog"), topic="all").body.decode()
    assert 'href="/#explore">Explore</a>' in html and 'href="/#sphere">Sky sphere</a>' in html

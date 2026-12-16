import json
import re
from datetime import date

import psycopg
from starlette.requests import Request

from src.web import gallery, pages

ROWS = [
    {"id": 7, "title": "Orion <Nebula>", "description": "Gas & stars", "image_path": "gallery/orion.jpg",
     "link": "/?q=83.8221+-5.3911&mode=blink#explore", "is_featured": True, "position": 1,
     "observed_on": date(2025, 9, 6)},
    {"id": 3, "title": "R Draconis", "description": "", "image_path": "gallery/r-dra.jpg",
     "link": "/?q=248.1675+66.7550#explore", "is_featured": False, "position": 2, "observed_on": None},
]


def request(path="/gallery"):
    return Request({"type": "http", "method": "GET", "path": path, "headers": [], "query_string": b""})


def page(monkeypatch, items):
    monkeypatch.setattr(gallery, "items", items)
    r = pages.gallery_page(request())
    return r.status_code, r.body.decode()


def test_day():
    assert pages.day(date(2025, 9, 6)) == "6 Sep 2025"
    assert pages.day(None) == ""


def test_gallery_page_lists_photos(monkeypatch):
    status, html = page(monkeypatch, lambda featured=False: ROWS)
    assert status == 200
    assert html.count('class="g-item"') == 2
    assert "2 images" in html
    assert "6 Sep 2025" in html
    assert 'aria-current="page">Gallery' in html
    assert "Orion &lt;Nebula&gt;" in html                     # titles are escaped
    data = json.loads(re.search(r'id="photos">(.*?)</script>', html, re.S).group(1))
    assert [p["id"] for p in data] == [7, 3]                   # #photo-<id> uses the row id, order is kept
    assert data[0]["image"] == "/static/gallery/orion.jpg" and data[0]["date"] == "6 Sep 2025"
    assert data[1]["date"] == ""


def test_gallery_page_empty(monkeypatch):
    status, html = page(monkeypatch, lambda featured=False: [])
    assert status == 200
    assert "No photos in the gallery yet." in html
    assert 'class="viewer"' not in html


def test_gallery_page_database_down(monkeypatch):
    def down(featured=False):
        raise psycopg.OperationalError("connection refused")
    status, html = page(monkeypatch, down)
    assert status == 503
    assert "unavailable" in html


def test_app_header_matches_site_header():
    # the app page (static) and the server pages (templates/base.html) show the same menu
    app = open("src/web/static/app/index.html", encoding="utf-8").read()
    base = open("src/web/templates/base.html", encoding="utf-8").read()
    links = lambda html, cls: re.findall(r'class="' + cls + r'" href="([^"]+)"[^>]*>([^<]+)</a>', html)
    assert [(h.lstrip("/"), t) for h, t in links(base, "nav-link")] == [(h.lstrip("/"), t) for h, t in links(app, "h-link")] \
        == [("#explore", "Explore"), ("#sphere", "Sky sphere"), ("gallery", "Gallery"), ("blog", "Blog")]
    assert app.count('class="h-head"') == 1 and "<header>" not in app
    for html in (app, base):    # one support address, no language switcher yet
        assert 'href="mailto:support@blink-comparator.de"' in html and "linkedin.com/in/nazar-kozak-data/" in html
        assert "data-lang" not in html and "comparatorblink@" not in html
    # the scrollbar gutter is kept on every page, or the header jumps between scrolling and fitted pages
    css = open("src/web/static/site/site.css", encoding="utf-8").read()
    assert "html{scrollbar-gutter:stable}" in app and "html { scrollbar-gutter: stable; }" in css

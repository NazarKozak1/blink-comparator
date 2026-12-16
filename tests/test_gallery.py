import psycopg
import pytest

from src.web import gallery


@pytest.mark.parametrize("given, want", [
    ("orion.jpg", "gallery/orion.jpg"),
    ("gallery/orion.jpg", "gallery/orion.jpg"),
    ("src/web/static/gallery/orion.jpg", "gallery/orion.jpg"),
    ("src\\web\\static\\gallery\\orion.jpg", "gallery/orion.jpg"),
    ("/static/gallery/orion.jpg", "gallery/orion.jpg"),
])
def test_normalize_image(given, want):
    assert gallery.normalize_image(given) == want


def test_normalize_image_rejects_parent_dirs():
    with pytest.raises(ValueError):
        gallery.normalize_image("gallery/../../app.py")


@pytest.mark.parametrize("link", ["/?q=83.8221+-5.3911&mode=blink#explore", "#sphere"])
def test_check_link_accepts_site_pages(link):
    assert gallery.check_link(link) == link


@pytest.mark.parametrize("link", ["https://example.com", "//example.com/x", "javascript:alert(1)", ""])
def test_check_link_rejects_other_sites(link):
    with pytest.raises(ValueError):
        gallery.check_link(link)


def test_image_url():
    assert gallery.image_url("gallery/orion.jpg") == "/static/gallery/orion.jpg"


def test_items_without_table_is_empty(monkeypatch):
    class Conn:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def execute(self, sql): raise psycopg.errors.UndefinedTable("no table")
    monkeypatch.setattr(gallery, "connect", lambda: Conn())
    assert gallery.items(featured=True) == []

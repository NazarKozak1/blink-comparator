"""Server-rendered pages (templates/): the gallery, the blog and its articles.
The tool itself stays a single page at / (static/app)."""
from datetime import date
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import psycopg
from fastapi import APIRouter, Request
from fastapi.templating import Jinja2Templates

from . import blog, gallery
from .config import DETECTOR_RANGE_UM, N_BANDS, SITE_URL
from .spectral import band_edges

MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

router = APIRouter(include_in_schema=False)
templates = Jinja2Templates(directory=Path(__file__).parent / "templates")


def day(d: date | None) -> str:
    """6 Sep 2025, as dates are written on the site."""
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}" if d else ""


templates.env.filters["day"] = day


def band_text(link: str) -> str:
    """'D3 · 1.62–2.42 µm' from the det parameter of a gallery link, or one band's range with band=1..17;
    '' when the link names no detector."""
    q = parse_qs(urlsplit(link).query)
    try:
        det, band = int(q["det"][0]), int(q.get("band", ["0"])[0])
    except (KeyError, ValueError):
        return ""
    if det not in DETECTOR_RANGE_UM:
        return ""
    lo, hi = DETECTOR_RANGE_UM[det]
    if 1 <= band <= N_BANDS:
        edges = band_edges(det)
        lo, hi = edges[band - 1], edges[band]
    return f"D{det} · {lo:.2f}–{hi:.2f} µm"


def gallery_photos() -> list[dict] | None:
    """Gallery rows for the page, in display order; None when the database is down."""
    try:
        rows = gallery.items()
    except psycopg.OperationalError:
        return None
    return [{**r, "image": gallery.image_url(r["image_path"]), "band": band_text(r["link"])} for r in rows]


@router.get("/gallery")
def gallery_page(request: Request):
    photos = gallery_photos()
    data = [{"id": p["id"], "title": p["title"], "description": p["description"], "image": p["image"],
             "date": day(p["observed_on"]), "link": p["link"]} for p in photos or []]
    return templates.TemplateResponse(request, "gallery.html",
                                      {"current": "gallery", "starfield": True, "photos": photos, "viewer_data": data},
                                      status_code=503 if photos is None else 200)


def absolute(request: Request, path: str) -> str:
    """Full URL of a site path, for link previews."""
    return (SITE_URL or str(request.base_url).rstrip("/")) + path


def not_found(request: Request, what: str):
    return templates.TemplateResponse(request, "not_found.html", {"current": "", "starfield": True, "what": what},
                                      status_code=404)


@router.get("/blog")
def blog_page(request: Request, topic: str = "all"):
    items = blog.articles()
    if topic != "all" and topic not in blog.TOPIC:
        topic = "all"
    topics = [{"id": "all", "label": "All"}] + [{"id": t.id, "label": t.label} for t in blog.TOPICS]
    return templates.TemplateResponse(request, "blog.html", {
        "current": "blog", "starfield": True, "articles": items, "topics": topics, "counts": blog.counts(items),
        "topic": topic})


@router.get("/blog/{slug}")
def article_page(request: Request, slug: str):
    article = blog.find(slug)
    if not article:
        return not_found(request, "article")
    image = article.cover or ""
    return templates.TemplateResponse(request, "article.html", {
        "current": "blog", "starfield": False, "a": article, "next": blog.next_in_topic(article, blog.articles()),
        "url": absolute(request, article.url), "image": absolute(request, image) if image else ""})

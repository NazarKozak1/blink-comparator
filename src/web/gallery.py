"""Gallery of the best pictures made with the site: table `gallery` in the frame index database.
Rows are managed with `python -m src.utils.gallery`, which also applies SCHEMA_SQL (new columns included);
the image files live in src/web/static/gallery/."""
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

from .config import DSN

STATIC = Path(__file__).parent / "static"
FIELDS = ("title", "description", "image_path", "link", "is_featured", "position", "observed_on")

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS gallery (
    id          serial PRIMARY KEY,
    title       text        NOT NULL,
    description text        NOT NULL DEFAULT '',
    image_path  text        NOT NULL UNIQUE,    -- under src/web/static/, e.g. gallery/orion-nebula.jpg
    link        text        NOT NULL,           -- page a click opens, e.g. /?q=83.8221+-5.3911&mode=blink#explore
    is_featured boolean     NOT NULL DEFAULT false,   -- shown on the home page
    position    integer     NOT NULL DEFAULT 0,       -- display order (home and gallery page), smaller first
    created_at  timestamptz NOT NULL DEFAULT now()
);
-- added 2026-12-16: date of the SPHEREx visit shown in the picture
ALTER TABLE gallery ADD COLUMN IF NOT EXISTS observed_on date;
"""

LIST_SQL = """
SELECT id, title, description, image_path, link, is_featured, position, observed_on
  FROM gallery {where}
 ORDER BY position, id
"""


def connect() -> psycopg.Connection:
    # short timeout: the home page must not hang on a database that is down
    return psycopg.connect(DSN, connect_timeout=3, row_factory=dict_row)


def items(featured: bool = False) -> list[dict]:
    """Gallery rows in display order; featured=True: only those for the home page. No table yet -> []."""
    sql = LIST_SQL.format(where="WHERE is_featured" if featured else "")
    try:
        with connect() as conn:
            return conn.execute(sql).fetchall()
    except psycopg.errors.UndefinedTable:
        return []


def image_url(image_path: str) -> str:
    return "/static/" + image_path


def normalize_image(path: str) -> str:
    """'orion.jpg', 'gallery/orion.jpg' or 'src/web/static/gallery/orion.jpg' -> 'gallery/orion.jpg'."""
    p = path.replace("\\", "/").lstrip("/")
    for prefix in ("src/web/static/", "static/"):
        if p.startswith(prefix):
            p = p[len(prefix):]
    if "/" not in p:
        p = "gallery/" + p
    if ".." in p.split("/"):
        raise ValueError(f"bad image path: {path}")
    return p


def image_exists(image_path: str) -> bool:
    return (STATIC / image_path).is_file()


def check_link(link: str) -> str:
    """Only links inside the site: a click on a gallery tile must not lead elsewhere."""
    if not (link.startswith("/") or link.startswith("#")) or link.startswith("//"):
        raise ValueError(f"link must start with / or # (a page of this site): {link}")
    return link

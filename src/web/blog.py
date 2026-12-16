"""Blog articles: Markdown files with a YAML header in content/blog/<slug>.md (kept in git, shipped with the image).
Files are read again when one of them changes, so an edited article shows without a restart."""
import math
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import markdown
import yaml

CONTENT = Path(__file__).resolve().parents[2] / "content" / "blog"
WORDS_PER_MINUTE = 200
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


@dataclass(frozen=True)
class Topic:
    id: str
    label: str      # filter and "Next in ..."
    tag: str        # one post


# The one list of topics; "all" is added by the blog page.
TOPICS = (
    Topic("tutorials", "Mini tutorials", "Mini tutorial"),
    Topic("dev", "Development notes", "Development note"),
)
TOPIC = {t.id: t for t in TOPICS}


@dataclass(frozen=True)
class Article:
    slug: str
    title: str
    topic: Topic
    date: date
    description: str        # lead under the title and text of the card
    html: str               # body
    minutes: int            # reading time
    thumb: str = ""         # picture of the card
    cover: str = ""         # picture under the lead
    cover_alt: str = ""
    cover_caption: str = ""
    try_link: str = ""      # "Try it yourself": the patch of sky of the article
    try_text: str = ""
    draft: bool = False

    @property
    def url(self) -> str:
        return f"/blog/{self.slug}"


REQUIRED = ("title", "topic", "date", "description")
OPTIONAL = ("thumb", "cover", "cover_alt", "cover_caption", "try", "try_text", "draft")


def parse(path: Path) -> Article:
    """One article file; ValueError says what is wrong with it."""
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n(.*)$", text, re.S)
    if not m:
        raise ValueError(f"{path.name}: no '---' header")
    head, body = yaml.safe_load(m.group(1)) or {}, m.group(2)
    slug = path.stem
    if not SLUG.match(slug):
        raise ValueError(f"{path.name}: file name must be lowercase words joined by '-'")
    missing = [k for k in REQUIRED if not head.get(k)]
    unknown = sorted(set(head) - set(REQUIRED) - set(OPTIONAL))
    if missing or unknown:
        raise ValueError(f"{path.name}: missing {missing}, unknown {unknown}")
    if head["topic"] not in TOPIC:
        raise ValueError(f"{path.name}: topic must be one of {list(TOPIC)}")
    if not isinstance(head["date"], date):
        raise ValueError(f"{path.name}: date must be YYYY-MM-DD")
    for k in ("thumb", "cover", "try"):
        v = head.get(k, "")
        if v and not v.startswith("/"):
            raise ValueError(f"{path.name}: {k} must be a path of this site (start with /)")
    words = len(re.findall(r"\w+", body))
    return Article(
        slug=slug, title=head["title"], topic=TOPIC[head["topic"]], date=head["date"],
        description=head["description"], html=markdown.markdown(body),
        minutes=max(1, math.ceil(words / WORDS_PER_MINUTE)),
        thumb=head.get("thumb", ""), cover=head.get("cover", ""), cover_alt=head.get("cover_alt", ""),
        cover_caption=head.get("cover_caption", ""), try_link=head.get("try", ""),
        try_text=head.get("try_text", ""), draft=bool(head.get("draft", False)))


def load(folder: Path = CONTENT) -> list[Article]:
    """Published articles, newest first. Only <slug>.md: translations (<slug>.de.md) come later."""
    found = [parse(p) for p in sorted(folder.glob("*.md")) if "." not in p.stem]
    return sorted((a for a in found if not a.draft), key=lambda a: (a.date, a.slug), reverse=True)


_cache: tuple[tuple, list[Article]] = ((), [])


def articles() -> list[Article]:
    """load(), cached until a file is added, removed or changed."""
    global _cache
    stamp = tuple((p.name, p.stat().st_mtime_ns) for p in sorted(CONTENT.glob("*.md")))
    if stamp != _cache[0]:
        _cache = (stamp, load())
    return _cache[1]


def find(slug: str) -> Article | None:
    return next((a for a in articles() if a.slug == slug), None)


def next_in_topic(article: Article, items: list[Article]) -> Article | None:
    """The next older article of the same topic (the list is newest first); None for the oldest."""
    same = [a for a in items if a.topic == article.topic]
    i = same.index(article)
    return same[i + 1] if i + 1 < len(same) else None


def counts(items: list[Article]) -> dict[str, int]:
    """Posts per topic id, plus "all"."""
    c = {t.id: 0 for t in TOPICS}
    for a in items:
        c[a.topic.id] += 1
    return {"all": len(items), **c}

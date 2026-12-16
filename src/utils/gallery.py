"""Manage the gallery table (see src/web/gallery.py). The database is SPHEREX_DSN, as for the site.

Locally (index on localhost:5435):
    .venv/Scripts/python -m src.utils.gallery list
On the server (inside the app container, where SPHEREX_DSN points at the compose database):
    cd ~/blink-comparator/deploy && docker compose run --rm app python -m src.utils.gallery list

Commands:
    list                                     all rows in display order
    add IMAGE TITLE LINK [-d TEXT] [--date YYYY-MM-DD] [--featured] [--position N]
                                             IMAGE: file in src/web/static/gallery/ (name or path)
    set ID [--title T] [-d TEXT] [--date YYYY-MM-DD] [--image IMAGE] [--link L] [--featured | --not-featured]
        [--position N]
    remove ID
    dump                                     all rows as JSON (stdout)
    load FILE                                upsert rows from `dump` output by image path; FILE '-' = stdin
Copy the gallery from this computer to the server:
    .venv/Scripts/python -m src.utils.gallery dump > gallery.json
    (commit the images, deploy, copy gallery.json to the server, then)
    docker compose run --rm -T app python -m src.utils.gallery load - < gallery.json
"""
import argparse
import json
import sys
from datetime import date

from src.web.gallery import FIELDS, SCHEMA_SQL, check_link, connect, image_exists, normalize_image

INSERT_SQL = """
INSERT INTO gallery (title, description, image_path, link, is_featured, position, observed_on)
VALUES (%(title)s, %(description)s, %(image_path)s, %(link)s, %(is_featured)s, %(position)s, %(observed_on)s)
ON CONFLICT (image_path) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description,
    link = EXCLUDED.link, is_featured = EXCLUDED.is_featured, position = EXCLUDED.position,
    observed_on = EXCLUDED.observed_on
RETURNING id
"""


def image_arg(path: str) -> str:
    p = normalize_image(path)
    if not image_exists(p):
        sys.exit(f"no such file: src/web/static/{p} (put the picture there first)")
    return p


def rows(conn) -> list[dict]:
    return conn.execute("SELECT id, " + ", ".join(FIELDS) + " FROM gallery ORDER BY position, id").fetchall()


def cmd_list(conn, _a):
    for r in rows(conn):
        star = "*" if r["is_featured"] else " "
        print(f"{r['id']:>4} {star} pos={r['position']:<4} {str(r['observed_on'] or '-'):<10} {r['image_path']:<34} "
              f"{r['title']}  ->  {r['link']}")
    print("(* = on the home page)")


def cmd_add(conn, a):
    pos = a.position
    if pos is None:     # after the last one
        pos = conn.execute("SELECT coalesce(max(position), 0) + 1 AS p FROM gallery").fetchone()["p"]
    row = {"title": a.title, "description": a.description or "", "image_path": image_arg(a.image),
           "link": check_link(a.link), "is_featured": a.featured, "position": pos, "observed_on": a.date}
    print("id", conn.execute(INSERT_SQL, row).fetchone()["id"])


def cmd_set(conn, a):
    new = {"title": a.title, "description": a.description, "link": a.link and check_link(a.link),
           "image_path": a.image and image_arg(a.image), "is_featured": a.featured, "position": a.position,
           "observed_on": a.date}
    new = {k: v for k, v in new.items() if v is not None}
    if not new:
        sys.exit("nothing to change")
    sql = "UPDATE gallery SET " + ", ".join(f"{k} = %({k})s" for k in new) + " WHERE id = %(id)s"
    if conn.execute(sql, {**new, "id": a.id}).rowcount == 0:
        sys.exit(f"no row with id {a.id}")


def cmd_remove(conn, a):
    if conn.execute("DELETE FROM gallery WHERE id = %s", (a.id,)).rowcount == 0:
        sys.exit(f"no row with id {a.id}")
    print("removed; the image file is kept")


def cmd_dump(conn, _a):
    json.dump([{k: r[k] for k in FIELDS} for r in rows(conn)], sys.stdout, ensure_ascii=False, indent=2, default=str)
    print()


def cmd_load(conn, a):
    data = json.load(sys.stdin if a.file == "-" else open(a.file, encoding="utf-8"))
    for r in data:
        row = {k: r.get(k) for k in FIELDS}       # files dumped before observed_on have no date
        row["observed_on"] = row["observed_on"] and date.fromisoformat(row["observed_on"])
        row["image_path"] = image_arg(row["image_path"])
        check_link(row["link"])
        conn.execute(INSERT_SQL, row)
    print(f"loaded {len(data)} rows")


def main(argv=None):
    p = argparse.ArgumentParser(prog="python -m src.utils.gallery", description="Manage the site gallery.")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list")
    s = sub.add_parser("add")
    s.add_argument("image"); s.add_argument("title"); s.add_argument("link")
    s.add_argument("-d", "--description")
    s.add_argument("--date", type=date.fromisoformat, help="date of the SPHEREx visit shown, YYYY-MM-DD")
    s.add_argument("--featured", action="store_true")
    s.add_argument("--position", type=int)
    s = sub.add_parser("set")
    s.add_argument("id", type=int)
    s.add_argument("--title"); s.add_argument("-d", "--description"); s.add_argument("--image"); s.add_argument("--link")
    s.add_argument("--date", type=date.fromisoformat)
    f = s.add_mutually_exclusive_group()
    f.add_argument("--featured", dest="featured", action="store_true", default=None)
    f.add_argument("--not-featured", dest="featured", action="store_false")
    s.add_argument("--position", type=int)
    s = sub.add_parser("remove")
    s.add_argument("id", type=int)
    sub.add_parser("dump")
    s = sub.add_parser("load")
    s.add_argument("file")
    a = p.parse_args(argv)
    try:
        with connect() as conn:         # one transaction: commits on success
            conn.execute(SCHEMA_SQL)
            globals()["cmd_" + a.cmd](conn, a)
    except ValueError as e:
        sys.exit(str(e))


if __name__ == "__main__":
    main()

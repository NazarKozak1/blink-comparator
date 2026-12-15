"""Index run lock: a second run must skip before touching S3 or the schema."""
from src.utils.index import pipeline
from src.utils.index.config import IndexConfig


class FakeConn:
    def __init__(self):
        self.closed = False

    def close(self):
        self.closed = True


def test_run_skips_when_lock_is_held(monkeypatch):
    conn = FakeConn()
    monkeypatch.setattr(pipeline.db, "connect", lambda dsn: conn)
    monkeypatch.setattr(pipeline.db, "try_lock_run", lambda c: False)

    def must_not_run(*args, **kwargs):
        raise AssertionError("work started without the lock")

    monkeypatch.setattr(pipeline, "make_client", must_not_run)
    monkeypatch.setattr(pipeline.db, "ensure_schema", must_not_run)
    monkeypatch.setattr(pipeline.db, "start_run", must_not_run)

    assert pipeline.run(IndexConfig()) is None
    assert conn.closed

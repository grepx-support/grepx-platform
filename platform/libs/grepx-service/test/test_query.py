# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Fast reads (query.py): a service answers its read-only actions itself, over a private local call - the same answer
as through Nexus; a handler that writes, a wrong secret, an action not listed, a service that is down: all go
through Nexus as before. Old answers of reads are removed from the request table; written requests are kept."""
import io
import json
import threading
from enum import Enum
from wsgiref.simple_server import make_server

from grepx_service import ActionDispatcher
from grepx_service.query import FastReads, purge_reads, query_app, run_query


class A(str, Enum):
    LIST = "LIST"
    SAVE = "SAVE"
    SNEAKY = "SNEAKY"


def listing(ctx):
    rows = ctx.read.rows("things", tenant_id=ctx.text("tenant_id"))
    if ctx.text("bad"):
        return ctx.reject("BAD_FILTER", "no such filter")
    ctx.accept({"things": rows, "n": len(rows)})


def sneaky(ctx):
    ctx.emitter.submit("things", "x", "ACCEPTED", {})       # a "read" that writes


class FakeRead:
    def rows(self, table, **eq):
        return [{"id": 1, **eq}, {"id": 2, **eq}]


handle = ActionDispatcher({A.LIST: listing, A.SAVE: listing, A.SNEAKY: sneaky}, A, "x_requests")
Q = {"LIST", "SNEAKY"}


def test_a_read_is_answered_like_through_nexus_and_writes_are_refused():
    out = run_query(handle, {"action": "LIST", "tenant_id": "t1"}, {}, FakeRead(), "x_requests", Q)
    assert out["ok"] and out["fields"]["n"] == 2 and out["fields"]["tenant_id"] == "t1"      # the request's fields come back too
    assert run_query(handle, {"action": "LIST", "tenant_id": "t1", "bad": "1"}, {}, FakeRead(), "x_requests", Q) == \
        {"ok": False, "reason": "BAD_FILTER", "detail": "no such filter"}
    assert run_query(handle, {"action": "SAVE"}, {}, FakeRead(), "x_requests", Q) == {"fallback": "NOT_A_QUERY"}   # not listed
    assert run_query(handle, {"action": "SNEAKY"}, {}, FakeRead(), "x_requests", Q) == {"fallback": "QUERY_WRITES"}


def call(app, body, secret="s3cret", method="POST"):
    data = json.dumps(body).encode()
    got = {}
    env = {"PATH_INFO": "/query", "REQUEST_METHOD": method, "CONTENT_LENGTH": str(len(data)), "wsgi.input": io.BytesIO(data), "HTTP_X_GREPX_QUERY": secret}
    out = b"".join(app(env, lambda status, headers: got.update(status=status)))
    return got["status"], json.loads(out)


def test_the_web_app_needs_the_secret_and_keeps_health():
    health = lambda env, start: (start("200 OK", []), [b"ok"])[1]                # noqa: E731
    app = query_app(health, "s3cret", lambda f: run_query(handle, f, {}, FakeRead(), "x_requests", Q))
    assert call(app, {"fields": {"action": "LIST", "tenant_id": "t"}})[1]["fields"]["n"] == 2
    assert call(app, {"fields": {"action": "LIST"}}, secret="guess")[0].startswith("403")
    assert b"".join(app({"PATH_INFO": "/health"}, lambda *a: None)) == b"ok"


def test_the_bff_finds_the_service_and_falls_back_when_it_is_not_there(tmp_path):
    app = query_app(lambda e, s: [b""], "s3cret", lambda f: run_query(handle, f, {}, FakeRead(), "x_requests", Q))
    server = make_server("127.0.0.1", 0, app)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        (tmp_path / "x-service.json").write_text(json.dumps({"url": f"http://127.0.0.1:{server.server_port}/query", "queries": ["LIST"], "secret": "s3cret"}))
        fast = FastReads(folder=tmp_path, timeout=5)
        assert fast.ask("x-service", {"action": "LIST", "tenant_id": "t"})["fields"]["n"] == 2
        assert fast.ask("x-service", {"action": "SAVE"}) is None                  # a write: Nexus
        assert fast.ask("other-service", {"action": "LIST"}) is None              # publishes nothing: Nexus
    finally:
        server.shutdown()
        server.server_close()
    assert FastReads(folder=tmp_path, timeout=1).ask("x-service", {"action": "LIST"}) is None   # down: Nexus


class Row:
    def __init__(self, key, fields):
        self.key, self.fields = key, fields


class FakeClient:
    def __init__(self, rows):
        self.rows, self.deleted = rows, []

    def select(self, table, criteria):
        action = criteria.split("'")[1]
        start, end = criteria.split("'")[3], criteria.split("'")[5]
        return [r for r in self.rows if r.fields["action"] == action and start <= r.fields["occurred_at"] < end]

    def delete(self, table, key):
        self.deleted.append(key)


def test_old_answers_of_reads_go_written_requests_and_recent_ones_stay():
    from datetime import datetime, timedelta, timezone
    old = (datetime.now(timezone.utc) - timedelta(days=5)).isoformat(timespec="seconds")
    new = datetime.now(timezone.utc).isoformat(timespec="seconds")
    client = FakeClient([Row("r1", {"action": "LIST", "status": "ACCEPTED", "occurred_at": old}),
                         Row("r2", {"action": "LIST", "status": "ACCEPTED", "occurred_at": new}),
                         Row("r3", {"action": "SAVE", "status": "ACCEPTED", "occurred_at": old}),
                         Row("r4", {"action": "LIST", "status": "CLAIMED", "occurred_at": old})])
    assert purge_reads(client, "x_requests", ["LIST"], keep_days=2, sleep=0, back_days=10) == 1
    assert client.deleted == ["r1"]

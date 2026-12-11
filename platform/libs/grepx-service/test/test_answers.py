# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Answers pushed by Nexus (answers.py): every request still goes through Nexus with reply_to; the verdict is taken
from the notice the moment it is written (nothing is read back), a notice that never comes is found by looking, a
table that cannot be subscribed to is looked for as before; the timings record total and service time."""
import threading
import time
from types import SimpleNamespace

from grepx_service import RequestClient
from grepx_service.speed import Speed


class Nexus:
    """Stand-in: a service answers each request after a short while; subscribers get the verdict row (unless 'lost')."""

    def __init__(self, can_subscribe=True, lost=()):
        self.rows, self.subs, self.selects, self.can, self.lost = {}, [], 0, can_subscribe, set(lost)

    def subscribe(self, table, criteria, on_event, subscription_id=None):
        if not self.can:
            raise RuntimeError("no")
        tag = criteria.split("'")[1]
        self.subs.append((table, tag, on_event))
        return SimpleNamespace(close=lambda: None)

    def submit(self, table, key, fields):
        self.rows[key] = dict(fields)

        def answer():
            time.sleep(0.01)
            row = {**self.rows[key], "status": "REJECTED" if fields.get("action") == "bad" else "ACCEPTED", "handled_ms": 4, "n": 7}
            self.rows[key] = row
            if fields.get("action") in self.lost:
                return
            for t, tag, on_event in self.subs:
                if t == table and row.get("reply_to") == tag:
                    on_event(SimpleNamespace(key=key, fields=dict(row)))
        threading.Thread(target=answer, daemon=True).start()

    def select(self, table, criteria):
        self.selects += 1
        key = criteria.split("'")[1]
        return [SimpleNamespace(key=key, fields=dict(self.rows[key]))] if key in self.rows else []


def test_the_answer_comes_by_notice_through_nexus_and_is_timed(monkeypatch):
    import grepx_service.request_client as rc
    monkeypatch.setattr(rc, "SPEED", Speed())
    nexus = Nexus()
    client = RequestClient(nexus, "test-bff")
    started = time.perf_counter()
    v = client.call("x_requests", "x-service", {"action": "LIST"})
    assert v.ok and v.fields["n"] == 7 and v.fields["reply_to"].startswith("test-bff-")      # the request row carried reply_to
    assert time.perf_counter() - started < 0.15 and nexus.selects == 0                      # by the notice, nothing read back
    bad = client.call("x_requests", "x-service", {"action": "bad"})
    assert not bad.ok
    report = rc.SPEED.report()
    row = next(r for r in report["actions"] if r["action"] == "LIST")
    assert row["count"] == 1 and row["service_ms"] == 4 and row["typical_ms"] >= 10


def test_a_lost_notice_is_found_by_looking_and_no_subscription_means_looking():
    nexus = Nexus(lost={"LIST"})
    v = RequestClient(nexus, "test-bff").call("x_requests", "x-service", {"action": "LIST"})
    assert v.ok and nexus.selects >= 1                                                      # looked for after 200 ms
    old = Nexus(can_subscribe=False)
    client = RequestClient(old, "test-bff")
    assert client.call("x_requests", "x-service", {"action": "LIST"}).ok
    assert "reply_to" not in old.rows[next(iter(old.rows))]                                 # plain requests, looked for as before

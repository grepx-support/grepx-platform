# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""NexusClient's connection pool: calls from different threads run side by side, connections are reused and
capped, a dropped connection is replaced, and a half-read answer never goes back to the pool."""
import threading
import time
from typing import Optional

import pytest

from nexus_api.codec.fields import encode_fields
from nexus_api.impl import nexus_client
from nexus_api.impl.nexus_client import NexusClient
from nexus_api.interfaces.connection_interface import ConnectionInterface


class FakeServer:
    """Answers AUTH with OK and every other line after `delay` seconds; counts connections and calls in flight."""

    def __init__(self, delay: float = 0.0):
        self.delay, self.lock = delay, threading.Lock()
        self.opened, self.busy, self.most_busy, self.drop_next = 0, 0, 0, 0
        self.conns: list["FakeConn"] = []

    def factory(self, host: str, port: int) -> "FakeConn":
        with self.lock:
            self.opened += 1
            conn = FakeConn(self)
            self.conns.append(conn)
            return conn


class FakeConn(ConnectionInterface):
    def __init__(self, server: FakeServer):
        self.server, self.pending, self.closed = server, [], False

    def send_line(self, line: str) -> None:
        s = self.server
        if line.startswith("AUTH"):
            self.pending = ["OK"]
            return
        with s.lock:
            if s.drop_next:
                s.drop_next -= 1
                raise ConnectionResetError("dropped")
            s.busy += 1
            s.most_busy = max(s.most_busy, s.busy)
        time.sleep(s.delay)
        with s.lock:
            s.busy -= 1
        word = line.split(" ", 1)[0]
        self.pending = [f"ROW k1 {encode_fields({'a': 1})}", f"ROW k2 {encode_fields({'a': 2})}", "END"] if word == "SELECT" else ["OK 1"]

    def recv_line(self) -> Optional[str]:
        return self.pending.pop(0) if self.pending else None

    def close(self) -> None:
        self.closed = True


def client(server: FakeServer, monkeypatch, size: int = 8) -> NexusClient:
    monkeypatch.setenv("NEXUS_POOL_SIZE", str(size))
    return NexusClient("test-app", username="u", password="p", host="h", port=1, connection_factory=server.factory)


def run_together(n: int, fn) -> float:
    start = time.monotonic()
    threads = [threading.Thread(target=fn) for _ in range(n)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return time.monotonic() - start


def test_calls_from_several_threads_run_side_by_side(monkeypatch):
    server = FakeServer(delay=0.2)
    c = client(server, monkeypatch)
    took = run_together(6, lambda: c.select("t", "a = 1"))
    assert server.most_busy == 6                         # all six were at Nexus at once
    assert took < 0.6                                    # not 6 x 0.2 s one after another


def test_one_connection_is_reused_when_calls_come_one_at_a_time(monkeypatch):
    server = FakeServer()
    c = client(server, monkeypatch)
    for _ in range(20):
        assert [r.key for r in c.select("t")] == ["k1", "k2"]
        assert c.submit("t", "k", {"status": "NEW"}) == 1
    assert server.opened == 1


def test_never_more_connections_than_the_pool_size(monkeypatch):
    server = FakeServer(delay=0.05)
    c = client(server, monkeypatch, size=3)
    run_together(10, lambda: c.select("t"))
    assert server.opened == 3
    assert server.most_busy == 3


def test_pool_size_one_is_the_old_single_connection(monkeypatch):
    server = FakeServer(delay=0.05)
    c = client(server, monkeypatch, size=1)
    run_together(4, lambda: c.select("t"))
    assert server.opened == 1 and server.most_busy == 1


def test_a_dropped_connection_is_replaced_and_the_call_retried(monkeypatch):
    server = FakeServer()
    c = client(server, monkeypatch)
    c.select("t")                                        # one idle connection in the pool
    server.drop_next = 1
    assert [r.key for r in c.select("t")] == ["k1", "k2"]
    assert server.conns[0].closed and server.opened == 2


def test_two_drops_in_a_row_raise(monkeypatch):
    server = FakeServer()
    c = client(server, monkeypatch)
    server.drop_next = 2
    with pytest.raises(RuntimeError, match="no response from Nexus"):
        c.select("t")
    assert c._slots.acquire(blocking=False)               # the slot was given back
    c._slots.release()


def test_a_half_read_answer_is_not_put_back(monkeypatch):
    server = FakeServer()
    c = client(server, monkeypatch)
    real = FakeConn.recv_line

    def cut_after_first_row(self):
        line = real(self)
        if line and line.startswith("ROW k2"):
            return None                                  # the connection closes mid-answer
        return line

    monkeypatch.setattr(FakeConn, "recv_line", cut_after_first_row)
    with pytest.raises(RuntimeError):
        c.select("t")
    assert all(conn.closed for conn in server.conns)
    assert c._idle == []


def test_close_logs_out_every_idle_connection(monkeypatch):
    server = FakeServer(delay=0.05)
    c = client(server, monkeypatch)
    run_together(3, lambda: c.select("t"))
    c.close()
    assert c._idle == [] and all(conn.closed for conn in server.conns)
    c.select("t")                                        # usable again afterwards, as before
    assert server.opened == 4


def test_bad_pool_size_falls_back_to_the_default(monkeypatch):
    monkeypatch.setenv("NEXUS_POOL_SIZE", "lots")
    assert nexus_client.pool_size() == nexus_client.POOL_SIZE
    monkeypatch.setenv("NEXUS_POOL_SIZE", "0")
    assert nexus_client.pool_size() == 1

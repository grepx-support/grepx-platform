# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Fast reads: a service answers its read-only actions (lists, one record, a board ...) straight from its own memory,
over a private local HTTP call, instead of through Nexus. Writes still go through Nexus (claim, verdict, audit).

Why: through Nexus a read is four round trips - the BFF writes a request row, the service claims it, writes the whole
answer back into the row, the BFF polls until it sees it and reads it out - and every answer stays in Nexus for good.
A list of 50 jobs paid all that on every page view.

How:
- A service lists its read-only actions in config.yaml:  queries: [JOBS, JOB, BOARD]
- Its health app gains POST /query (on 127.0.0.1 by default) that runs the action's handler with a QueryContext: the
  same reader (and the same in-memory table cache) as a request, but writing is refused - a handler that tries
  answers QUERY_WRITES and the BFF sends that request through Nexus as before.
- The service publishes where it listens, its actions and a secret in data/run/endpoints/<service>.json (only this
  machine's user can read it); the BFF reads that file and sends the secret with each call.
- Anything wrong (no file, the service restarting, a timeout) and the BFF quietly uses Nexus: never worse than before.
- GREPX_FAST_READS=off turns it off everywhere.
"""
from __future__ import annotations

import json
import logging
import os
import secrets
import threading
import time
from pathlib import Path
from typing import Any, Callable, Optional

from .wire import plain, plain_fields

logger = logging.getLogger(__name__)
ON = os.environ.get("GREPX_FAST_READS", "on") != "off"


class QueryWrites(Exception):
    """A read-only action tried to write: it is answered through Nexus instead."""


class _NoWrites:
    def __getattr__(self, name: str):
        def refuse(*_a, **_k):
            raise QueryWrites(name)
        return refuse


class QueryContext:
    """What an action handler gets for a fast read: the request fields, the reader, accept / reject - and no writing."""

    def __init__(self, fields: dict, cfg: Any, read: Any, table: str):
        self.fields, self.cfg, self.read, self.table = dict(fields), cfg, read, table
        self.emitter = _NoWrites()
        self.done = self.rejected = False
        self.answer: dict = {}
        self.reason, self.detail = "", ""

    key = property(lambda self: str(self.fields.get("transaction_id") or "query"))
    row = property(lambda self: None)

    def get(self, field: Any, default: Any = None) -> Any:
        value = self.fields.get(plain(field), default)
        return default if value is None else value

    def text(self, field: Any) -> str:
        return str(self.get(field, "") or "").strip()

    def accept(self, fields: Optional[dict] = None, status: Any = None) -> int:
        self.done = True
        self.answer = {**self.fields, **plain_fields(fields or {})}
        self.answer.pop("reason", None)
        return 1

    def reject(self, reason: Any, detail: str = "", to_service: Optional[str] = None) -> int:
        self.done = self.rejected = True
        self.reason, self.detail = plain(reason), detail
        return 1

    def request(self, *_a, **_k) -> int:
        raise QueryWrites("request")


def run_query(dispatcher: Any, fields: dict, cfg: Any, read: Any, table: str, queries: set) -> dict:
    """{ok, fields} / {ok: false, reason, detail} - or {fallback: reason} when this must go through Nexus."""
    action = str(fields.get(getattr(dispatcher, "action_field", "action"), ""))
    handler = getattr(dispatcher, "routes", {}).get(action)
    if action not in queries or handler is None:
        return {"fallback": "NOT_A_QUERY"}
    ctx = QueryContext(fields, cfg, read, table)
    try:
        handler(ctx)
    except QueryWrites as exc:
        logger.warning("query %s tried to write (%s) - answered through Nexus; take it out of queries:", action, exc)
        return {"fallback": "QUERY_WRITES"}
    if ctx.rejected:
        return {"ok": False, "reason": ctx.reason, "detail": ctx.detail}
    return {"ok": True, "fields": ctx.answer if ctx.done else dict(fields)}


def query_app(health: Callable, secret: str, answer: Callable[[dict], dict]) -> Callable:
    """The health WSGI app plus POST /query {fields} (with the secret) -> run_query's answer as JSON."""
    def app(environ, start_response):
        if environ.get("PATH_INFO") != "/query":
            return health(environ, start_response)
        def reply(status: str, body: dict):
            data = json.dumps(body, default=str).encode()
            start_response(status, [("Content-Type", "application/json"), ("Content-Length", str(len(data)))])
            return [data]
        if environ.get("REQUEST_METHOD") != "POST" or not secrets.compare_digest(environ.get("HTTP_X_GREPX_QUERY", ""), secret):
            return reply("403 Forbidden", {"fallback": "FORBIDDEN"})
        try:
            size = int(environ.get("CONTENT_LENGTH") or 0)
            fields = json.loads(environ["wsgi.input"].read(size) or b"{}").get("fields") or {}
            return reply("200 OK", answer(fields))
        except Exception as exc:                                  # never break the caller: it uses Nexus instead
            logger.exception("query failed")
            return reply("200 OK", {"fallback": f"ERROR {type(exc).__name__}"})
    return app


# --- where each service's fast reads are found (one machine) -------------------------------------------------------

def endpoints_dir() -> Path:
    from grepx_config import workspace_root
    return Path(os.environ.get("GREPX_RUN_DIR") or workspace_root() / "data" / "run") / "endpoints"


def publish(service: str, queries: list, secret: str, wait: float = 20.0) -> None:
    """Once the health app has its port (run_server sets GREPX_PORT), write data/run/endpoints/<service>.json."""
    def go():
        deadline = time.time() + wait
        while not os.environ.get("GREPX_PORT") and time.time() < deadline:
            time.sleep(0.05)
        port = os.environ.get("GREPX_PORT")
        if not port:
            logger.warning("%s: no web port - fast reads stay off", service)
            return
        folder = endpoints_dir()
        folder.mkdir(parents=True, exist_ok=True)
        path, tmp = folder / f"{service}.json", folder / f".{service}.json.{os.getpid()}"
        host = os.environ.get("GREPX_BIND") or "127.0.0.1"
        tmp.write_text(json.dumps({"url": f"http://{'127.0.0.1' if host in ('0.0.0.0', '::') else host}:{port}/query", "queries": sorted(queries),
                                   "secret": secret, "pid": os.getpid(), "at": time.time()}))
        os.chmod(tmp, 0o600)
        os.replace(tmp, path)
        logger.info("%s: fast reads on port %s for %s", service, port, ", ".join(sorted(queries)))
    threading.Thread(target=go, daemon=True, name="publish-queries").start()


class FastReads:
    """The BFF side: for a service that publishes fast reads, send its read actions there; None = use Nexus."""

    def __init__(self, folder: Optional[Path] = None, timeout: float = 15.0, recheck: float = 10.0):
        self.folder, self.timeout, self.recheck = folder, timeout, recheck
        self._known: dict[str, tuple[float, Optional[dict]]] = {}
        self._lock = threading.Lock()

    def _endpoint(self, service: str) -> Optional[dict]:
        now = time.time()
        with self._lock:
            seen = self._known.get(service)
            if seen and now - seen[0] < self.recheck:
                return seen[1]
        try:
            info = json.loads(((self.folder or endpoints_dir()) / f"{service}.json").read_text())
        except (OSError, ValueError):
            info = None
        with self._lock:
            self._known[service] = (now, info)
        return info

    def forget(self, service: str) -> None:
        with self._lock:
            self._known.pop(service, None)

    def ask(self, service: str, fields: dict) -> Optional[dict]:
        """The service's answer ({ok, fields} or {ok: false, reason}) - None when it should go through Nexus."""
        if not ON:
            return None
        info = self._endpoint(service)
        if not info or str(fields.get("action", "")) not in set(info.get("queries") or []):
            return None
        import urllib.request
        body = json.dumps({"fields": fields}, default=str).encode()
        req = urllib.request.Request(info["url"], data=body, method="POST",
                                     headers={"Content-Type": "application/json", "X-Grepx-Query": info.get("secret", "")})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as res:
                out = json.loads(res.read() or b"{}")
        except Exception as exc:                       # restarting, moved, refused: Nexus this time, look again soon
            logger.info("fast read to %s not available (%s) - through Nexus", service, exc)
            self.forget(service)
            return None
        return None if "fallback" in out else out


# --- request rows of reads, kept no longer than needed ------------------------------------------------------------

def purge_reads(client: Any, table: str, actions: list, keep_days: float = 2.0, sleep: float = 0.002, back_days: int = 120) -> int:
    """Delete answered requests of read-only actions older than keep_days from the request table (their answers were
    stored there in full, for good). Written requests are kept. Looks an hour at a time (a busy day's answers are not
    read in one go); each row's time is checked again here before it is deleted. Returns how many went."""
    from datetime import datetime, timedelta, timezone
    cutoff = datetime.now(timezone.utc) - timedelta(days=keep_days)
    gone = 0
    for action in actions:
        for hour in range(int(back_days * 24)):
            end = cutoff - timedelta(hours=hour)
            start = end - timedelta(hours=1)
            crit = f"action = '{action}' AND occurred_at >= '{start.isoformat()[:19]}' AND occurred_at < '{end.isoformat()[:19]}'"
            try:
                rows = client.select(table, crit)
            except Exception as exc:
                logger.warning("purge of %s stopped: %s", table, exc)
                return gone
            for r in rows:
                f = r.fields
                if str(f.get("action")) == action and f.get("status") in ("ACCEPTED", "REJECTED") and str(f.get("occurred_at", "z")) < end.isoformat()[:19]:
                    client.delete(table, r.key)
                    gone += 1
                    if sleep:
                        time.sleep(sleep)
    return gone


def keep_tidy(cfg: Any, client_factory: Callable[[], Any], table: str, actions: list) -> None:
    """In the background: once at start (a long look back), then daily (the last few days)."""
    keep = float(cfg.get("request_keep_days") or os.environ.get("GREPX_REQUEST_KEEP_DAYS") or 2)
    if keep <= 0 or not actions:
        return

    def loop():
        back = 120
        while True:
            try:
                n = purge_reads(client_factory(), table, actions, keep, back_days=back)
                if n:
                    logger.info("%s: %d old read answers removed", table, n)
            except Exception:
                logger.exception("tidying %s failed", table)
            back = 3
            time.sleep(24 * 3600)
    threading.Thread(target=loop, daemon=True, name="tidy-requests").start()

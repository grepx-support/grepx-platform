# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""A service's own tables (`owns:` in config.yaml) kept in memory per company, so its lists stop reading every row
from Nexus on every request (a job list over 10,000 jobs: one memory scan instead of 10,000 rows over the wire).

- Filled once per company and table, on the first read (one Nexus SELECT of that company's rows).
- Kept current by this service's own writes (Emitter.submit) - read-after-write in the same process - and by the
  Nexus change events it already receives for those tables (projection.py): on an event the row is read back from
  Nexus, so any other instance's write, in any order, ends in the true row.
- Only reads with tenant_id and plain `field = value` filters are served here; anything else goes to Nexus as before.
- Off with GREPX_TABLE_CACHE=off.
"""
from __future__ import annotations

import itertools
import os
import threading
from typing import Any, Callable, Iterable

SIMPLE = (str, int, float, bool)


class TableCache:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._tables: set[str] = set()
        self._data: dict[tuple[str, str, str], dict[str, dict]] = {}

    def enable(self, tables: Iterable[str]) -> None:
        if os.environ.get("GREPX_TABLE_CACHE", "on") != "off":
            self._tables |= {str(t) for t in tables or []}

    def reset(self) -> None:
        with self._lock:
            self._tables, self._data = set(), {}

    def serves(self, table: str, criteria: str, equals: dict) -> bool:
        return table in self._tables and not criteria and "tenant_id" in equals and all(isinstance(v, SIMPLE) for v in equals.values())

    def rows(self, client: Any, table: str, equals: dict, load: Callable[[str], list]) -> list[dict]:
        """The company's rows matching equals; load(tenant) -> Nexus rows (key, fields) the first time."""
        tenant = str(equals["tenant_id"])
        with self._lock:
            data = self._data.get((where(client), table, tenant))
            if data is None:
                data = {r.key: dict(r.fields) for r in load(tenant)}
                self._data[(where(client), table, tenant)] = data
            return [{**f, "_key": k} for k, f in data.items() if all(_same(f.get(n), v) for n, v in equals.items())]

    def put(self, client: Any, table: str, key: str, fields: dict) -> None:
        """A row this process just wrote."""
        tenant = str(fields.get("tenant_id") or "")
        with self._lock:
            data = self._data.get((where(client), table, tenant))
            if data is not None:
                data[key] = dict(fields)

    def changed(self, client: Any, table: str, key: str, tenant: str, read: Callable[[], Any]) -> None:
        """A Nexus event for a row: read the true row back (a dict, None: gone) - only for companies already in memory."""
        at = (where(client), table, str(tenant))
        if table not in self._tables or at not in self._data:
            return
        row = read()
        with self._lock:
            data = self._data.get(at)
            if data is None:
                return
            if row is None:
                data.pop(key, None)
            else:
                data[key] = {k: v for k, v in row.items() if k != "_key"}


_tokens = itertools.count(1)


def where(client: Any) -> str:
    """Which Nexus the rows come from: a server process has one (every client of it is the same); tests make a new
    in-memory Nexus per test (its engine gets its own token), so one test never sees another's rows."""
    engine = getattr(client, "engine", None)
    if engine is None:
        return "nexus"
    token = getattr(engine, "_grepx_cache_token", None)
    if token is None:
        token = f"memory-{next(_tokens)}"
        try:
            setattr(engine, "_grepx_cache_token", token)
        except AttributeError:
            return f"memory-{id(engine)}"
    return token


def _same(have: Any, want: Any) -> bool:
    return have == want or str(have) == str(want)


CACHE = TableCache()

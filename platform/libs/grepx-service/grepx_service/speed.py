# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""How long requests take, kept in memory by the BFF: per action, how many, the typical and the slowest total wait,
and how much of it the service spent working (handled_ms, written by the service in its verdict) - the rest is the
trip through Nexus. Plus the latest slow requests with their trace id (the trace shows every hop)."""
from __future__ import annotations

import threading
import time
from collections import deque

SLOW_MS = 500


class Speed:
    def __init__(self, keep: int = 200, slow_keep: int = 100):
        self.lock = threading.Lock()
        self.by: dict[str, dict] = {}
        self.slow: deque = deque(maxlen=slow_keep)
        self.keep, self.since = keep, time.time()

    def record(self, table: str, action: str, total_ms: float, handled_ms: float | None, ok: bool, trace_id: str = "") -> None:
        name = f"{table}:{action or '?'}"
        with self.lock:
            s = self.by.setdefault(name, {"table": table, "action": action, "count": 0, "failed": 0, "totals": deque(maxlen=self.keep),
                                          "handled": deque(maxlen=self.keep)})
            s["count"] += 1
            s["failed"] += 0 if ok else 1
            s["totals"].append(total_ms)
            if handled_ms is not None:
                s["handled"].append(handled_ms)
            if total_ms >= SLOW_MS:
                self.slow.appendleft({"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "table": table, "action": action, "ms": round(total_ms),
                                      "service_ms": None if handled_ms is None else round(handled_ms), "trace_id": trace_id, "ok": ok})

    def report(self) -> dict:
        def pct(values, p):
            v = sorted(values)
            return round(v[min(len(v) - 1, int(round(p / 100 * len(v))) - 1 if len(v) > 1 else 0)]) if v else None
        with self.lock:
            rows = [{"table": s["table"], "action": s["action"], "count": s["count"], "failed": s["failed"],
                     "typical_ms": pct(s["totals"], 50), "slow_ms": pct(s["totals"], 95), "max_ms": round(max(s["totals"])) if s["totals"] else None,
                     "service_ms": pct(s["handled"], 50)} for s in self.by.values()]
            slow = list(self.slow)
        rows.sort(key=lambda r: (r["slow_ms"] or 0), reverse=True)
        return {"since": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(self.since)), "actions": rows, "slow": slow, "slow_from_ms": SLOW_MS}


SPEED = Speed()

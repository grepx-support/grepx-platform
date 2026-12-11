# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Answers pushed by Nexus: the BFF is told the moment a service writes its verdict, instead of asking Nexus again and
again. Everything still goes through Nexus - the request row, the claim, the verdict row - only the waiting changes.

- Each request carries reply_to = this BFF's tag for the current hour; the verdict row keeps it (a service answers
  with the request's fields), so one Nexus subscription per request table, `reply_to = '<tag>'`, delivers every
  verdict for this BFF as it is written (with its fields: nothing is read back).
- The tag changes every hour (and the old subscription closes once its requests are answered), so a subscription that
  reconnects and replays its rows replays at most about an hour of them.
- A verdict that comes before anyone waits for it is kept a minute; a notice that never comes is covered by a slower
  look in Nexus (every 200 ms), so this is never slower than before.
"""
from __future__ import annotations

import logging
import os
import threading
import time
from typing import Any, Optional

logger = logging.getLogger(__name__)
TERMINAL = ("ACCEPTED", "REJECTED")
HOUR = 3600


class Answers:
    def __init__(self, client: Any, name: str, period: float = HOUR):
        self.client, self.period = client, period
        self.base = f"{name}-{os.getpid()}-{int(time.time())}"
        self.cond = threading.Condition()
        self.got: dict[str, tuple[float, dict]] = {}          # key -> (when seen, verdict fields)
        self.subs: dict[tuple[str, int], Any] = {}            # (table, hour) -> subscription
        self.failed: set[str] = set()                          # tables Nexus would not let us subscribe to: plain polling

    def _bucket(self) -> int:
        return int(time.time() // self.period)

    def tag(self, table: str) -> Optional[str]:
        """reply_to for a request about to be sent on table (subscribing first) - None: wait the old way."""
        if table in self.failed:
            return None
        bucket = self._bucket()
        tag = f"{self.base}-{bucket}"
        with self.cond:
            if (table, bucket) not in self.subs:
                try:
                    self.subs[(table, bucket)] = self.client.subscribe(table, f"reply_to = '{tag}'", self._on_event,
                                                                       subscription_id=f"answers-{tag}-{table}")
                except Exception as exc:
                    logger.warning("answers for %s will be looked for (no subscription: %s)", table, exc)
                    self.failed.add(table)
                    return None
                for (t, b), sub in list(self.subs.items()):    # an hour's subscription closes once the next-but-one starts
                    if t == table and b < bucket - 1:
                        try:
                            sub.close()
                        except Exception:
                            pass
                        self.subs.pop((t, b), None)
        return tag

    def _on_event(self, row: Any) -> None:
        fields = dict(row.fields)
        if fields.get("status") not in TERMINAL:
            return
        now = time.monotonic()
        with self.cond:
            self.got[row.key] = (now, fields)
            if len(self.got) > 5000:                         # nobody waited for these (a timeout): forget after a minute
                for k, (seen, _) in list(self.got.items()):
                    if now - seen > 60:
                        self.got.pop(k, None)
            self.cond.notify_all()

    def take(self, key: str) -> Optional[dict]:
        with self.cond:
            hit = self.got.pop(key, None)
        return hit[1] if hit else None

    def wait(self, keys: set, timeout: float) -> None:
        """Until one of keys has an answer or timeout passes."""
        deadline = time.monotonic() + timeout
        with self.cond:
            while not (keys & self.got.keys()):
                left = deadline - time.monotonic()
                if left <= 0:
                    return
                self.cond.wait(left)

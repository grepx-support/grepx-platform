# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""A saved copy made every night for each open business: everything the first time and on Sundays, otherwise only the
rows changed since the copy before - kept with the others (Workbook page > Saved copies, the latest 14), so the data is
ready to take offline even when nobody exported. A marker per business per day: a second server, or a restart, does not
make it twice. Started by the product's server (`start(book, gw)`); not while tests run (memory database)."""
from __future__ import annotations

import logging
import os
import threading
import time
from datetime import datetime, timedelta

import grepx_contracts as gc
from grepx_common import Roles

from ..business import Business
from ..security import Principal
from .router import snapshot
from .spec import Book
from .store import Shelf

log = logging.getLogger(__name__)
WHO = "Nightly export"


def run_once(book: Book, gw, now: datetime) -> list[str]:
    """Each open business's copy for today -> the file names made."""
    made, day, roles = [], now.date().isoformat(), Roles.of(gw.cfg)
    for b in gw.rows(gc.business.BUSINESSES):
        tenant = str(b.get("_key") or b.get("business_id") or "")
        if not tenant or b.get("closed"):
            continue
        shelf = Shelf(gw.storage, tenant, "exports")
        if shelf.get(f"nightly-{day}"):
            continue
        k = Business(Principal("system:nightly", roles.staff[0], ["*"], roles, tenant, name=WHO), gw, b, WHO)
        try:
            name, _ = snapshot(book, book.adapt(k) if book.adapt else k, by=WHO, changes=now.weekday() != 6)
            gw.storage.put(f"workbook/{tenant}/exports/nightly-{day}", b"1", "text/plain")
            made.append(name)
        except Exception:                                      # noqa: BLE001 - one business's failure never stops the rest
            log.exception("nightly workbook for %s failed", tenant)
    return made


def next_run(now: datetime, hour: int) -> datetime:
    at = now.replace(hour=hour, minute=5, second=0, microsecond=0)
    return at if at > now else at + timedelta(days=1)


def start(book: Book, gw, hour: int = 2) -> threading.Thread | None:
    """Every night at hour:05 (the server's time). Off with GREPX_WORKBOOK_NIGHTLY=off, and with a memory database."""
    if os.environ.get("GREPX_WORKBOOK_NIGHTLY", "on") == "off" or os.environ.get("GREPX_DATABASE_URL", "").startswith("memory"):
        return None

    def loop():
        while True:
            time.sleep(max(60.0, (next_run(datetime.now(), hour) - datetime.now()).total_seconds()))
            try:
                log.info("nightly workbook: %d made", len(run_once(book, gw, datetime.now())))
            except Exception:                                  # noqa: BLE001
                log.exception("nightly workbook round failed")

    t = threading.Thread(target=loop, name="workbook-nightly", daemon=True)
    t.start()
    return t

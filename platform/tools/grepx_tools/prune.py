# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""scripts/run.sh prune [DAYS] | prune report - keep the Nexus database from growing forever (cron: nightly).

Every command leaves its row in a *_requests table with the answer inside (a jobs page, the live map), and every
write leaves an outbox entry; once answered nothing reads them again. Older than DAYS (default 30) this removes
answered (ACCEPTED / REJECTED) request rows and outbox entries already delivered. It works in small batches with a
pause between them, so the running server waits a few milliseconds at most. `report` shows what takes the space.
"""
from __future__ import annotations

import sqlite3
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from root import ROOT  # noqa: E402
from log import say  # noqa: E402

DB = ROOT / "platform" / "nexus-server" / "bin" / "nexus_data.db"
BATCH, PAUSE = 500, 0.05
ANSWERED = {"ACCEPTED", "REJECTED"}


def field(text: str, name: str) -> str:
    """One string field out of a stored row (name \\x1e s:value, pairs split by \\x1f)."""
    for pair in text.split("\x1f"):
        key, _, value = pair.partition("\x1e")
        if key == name:
            return value[2:] if value.startswith("s:") else ""
    return ""


def connect(path: Path) -> sqlite3.Connection:
    db = sqlite3.connect(str(path), timeout=5, isolation_level=None)
    db.execute("PRAGMA busy_timeout = 5000")
    return db


def request_tables(db: sqlite3.Connection) -> list[str]:
    return [r[0] for r in db.execute("SELECT DISTINCT table_name FROM nexus_rows WHERE table_name LIKE '%\\_requests' ESCAPE '\\'")]


def old_answers(db: sqlite3.Connection, table: str, cutoff: str):
    """Batches of keys of answered rows older than cutoff, read a page at a time along the primary key."""
    last = ""
    while True:
        page = db.execute("SELECT row_key, fields FROM nexus_rows WHERE table_name = ? AND row_key > ? ORDER BY row_key LIMIT ?",
                          (table, last, BATCH)).fetchall()
        if not page:
            return
        last = page[-1][0]
        yield [k for k, f in page if field(f, "status") in ANSWERED and "" < field(f, "occurred_at") < cutoff]


def prune(path: Path = DB, days: int = 30) -> dict:
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")
    db, gone = connect(path), {"requests": 0, "outbox": 0}
    for table in request_tables(db):
        for keys in old_answers(db, table, cutoff):
            if keys:
                db.executemany("DELETE FROM nexus_rows WHERE table_name = ? AND row_key = ?", [(table, k) for k in keys])
                gone["requests"] += len(keys)
                time.sleep(PAUSE)
    while True:
        n = db.execute("DELETE FROM outbox WHERE id IN (SELECT id FROM outbox WHERE published_at IS NOT NULL AND occurred_at < ? "
                       "ORDER BY id LIMIT ?)", (cutoff, BATCH * 4)).rowcount
        gone["outbox"] += n
        if n < BATCH * 4:
            break
        time.sleep(PAUSE)
    db.close()
    return gone


def report(path: Path = DB, top: int = 15) -> list[tuple]:
    db = connect(path)
    rows = db.execute("SELECT 'rows: ' || table_name, COUNT(*), SUM(LENGTH(fields)) FROM nexus_rows GROUP BY table_name UNION ALL "
                      "SELECT 'outbox: ' || table_name, COUNT(*), SUM(LENGTH(fields)) FROM outbox GROUP BY table_name "
                      "ORDER BY 3 DESC LIMIT ?", (top,)).fetchall()
    db.close()
    return rows


def main(args: list[str]) -> int:
    if not DB.exists():
        say("WARN", "prune", f"no Nexus database at {DB}")
        return 1
    if args[:1] == ["report"]:
        print(f"{'where':48} {'rows':>9} {'MB':>9}")
        for name, count, size in report():
            print(f"{name:48} {count:>9} {(size or 0) / 1e6:>9.1f}")
        print(f"file: {DB.stat().st_size / 1e6:.1f} MB")
        return 0
    days = int(args[0]) if args else 30
    gone = prune(DB, days)
    say("OK", "prune", f"pruned older than {days} days: {gone['requests']} answered requests, {gone['outbox']} outbox entries")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

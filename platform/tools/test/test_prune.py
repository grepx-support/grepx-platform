# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""prune removes only old answered request rows and old delivered outbox entries - never state, open requests or new rows."""
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "grepx_tools"))

import prune  # noqa: E402


def stored(**fields) -> str:
    return "\x1f".join(f"{k}\x1es:{v}" for k, v in fields.items())


def test_prune_keeps_state_and_recent_and_open(tmp_path, monkeypatch):
    monkeypatch.setattr(prune, "PAUSE", 0)
    monkeypatch.setattr(prune, "BATCH", 2)                    # several pages
    path = tmp_path / "nexus.db"
    db = sqlite3.connect(path)
    db.executescript("""CREATE TABLE nexus_rows (table_name TEXT, row_key TEXT, fields TEXT, version INTEGER DEFAULT 1, PRIMARY KEY (table_name, row_key));
        CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, table_name TEXT, transaction_id TEXT, from_status TEXT, to_status TEXT,
                             fields TEXT, occurred_at TEXT, published_at TEXT);""")
    rows = [("job_requests", "old1", stored(status="ACCEPTED", occurred_at="2020-01-01T00:00:00")),
            ("job_requests", "old2", stored(status="REJECTED", occurred_at="2020-01-02T00:00:00")),
            ("job_requests", "old-open", stored(status="NEW", occurred_at="2020-01-01T00:00:00")),
            ("job_requests", "new", stored(status="ACCEPTED", occurred_at="2999-01-01T00:00:00")),
            ("job_requests", "no-date", stored(status="ACCEPTED")),
            ("jobs", "j1", stored(status="ACCEPTED", occurred_at="2020-01-01T00:00:00"))]
    db.executemany("INSERT INTO nexus_rows (table_name, row_key, fields) VALUES (?, ?, ?)", rows)
    db.executemany("INSERT INTO outbox (table_name, transaction_id, to_status, fields, occurred_at, published_at) VALUES (?, ?, ?, ?, ?, ?)",
                   [("jobs", "j1", "ACCEPTED", "", "2020-01-01T00:00:00Z", "2020-01-01T00:00:01Z"),
                    ("jobs", "j1", "ACCEPTED", "", "2020-01-01T00:00:00Z", None),
                    ("jobs", "j1", "ACCEPTED", "", "2999-01-01T00:00:00Z", "2999-01-01T00:00:01Z")])
    db.commit()
    db.close()

    assert prune.prune(path, 30) == {"requests": 2, "outbox": 1}
    db = sqlite3.connect(path)
    assert sorted(r[0] for r in db.execute("SELECT row_key FROM nexus_rows")) == ["j1", "new", "no-date", "old-open"]
    assert db.execute("SELECT COUNT(*) FROM outbox").fetchone()[0] == 2
    assert prune.report(path)[0][0].startswith("rows: ")

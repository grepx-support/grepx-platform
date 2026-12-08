# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Own tables in memory: one Nexus read per company, own writes seen at once, other instances' writes through events
(read back, so order does not matter), anything not simple still goes to Nexus."""
from types import SimpleNamespace as NS

from grepx_service.reader import Reader
from grepx_service.table_cache import CACHE


class Fake:
    def __init__(self, rows):
        self.rows, self.selects = rows, []

    def select(self, table, criteria=""):
        self.selects.append((table, criteria))
        if criteria.startswith("transaction_id"):
            key = criteria.split("'")[1]
            return [NS(key=key, fields=f) for k, f in self.rows.items() if k == key]
        return [NS(key=k, fields=f) for k, f in self.rows.items() if f["tenant_id"] == criteria.split("'")[1]]


def test_reads_come_from_memory_and_stay_current():
    CACHE.reset()
    CACHE.enable(["trips"])
    nexus = Fake({"j1": {"tenant_id": "t1", "status": "ACCEPTED", "state": "new", "driver_id": "d1"},
                  "j2": {"tenant_id": "t1", "status": "ACCEPTED", "state": "jc", "driver_id": "d2"},
                  "x1": {"tenant_id": "t2", "status": "ACCEPTED", "state": "new"}})
    read = Reader(nexus)
    assert {r["_key"] for r in read.accepted("trips", tenant_id="t1")} == {"j1", "j2"}
    assert [r["_key"] for r in read.accepted("trips", tenant_id="t1", driver_id="d2")] == ["j2"]
    assert len(nexus.selects) == 1                                  # one Nexus read for the company
    CACHE.put(nexus, "trips", "j3", {"tenant_id": "t1", "status": "ACCEPTED", "state": "new"})     # this process wrote it
    assert len(read.accepted("trips", tenant_id="t1", state="new")) == 2
    nexus.rows["j1"] = {**nexus.rows["j1"], "state": "pob"}            # another instance changed j1: the event reads it back
    CACHE.changed(nexus, "trips", "j1", "t1", lambda: read.one("trips", "j1"))
    assert read.accepted("trips", tenant_id="t1", state="pob")[0]["_key"] == "j1"
    del nexus.rows["j2"]
    CACHE.changed(nexus, "trips", "j2", "t1", lambda: read.one("trips", "j2"))
    assert "j2" not in {r["_key"] for r in read.accepted("trips", tenant_id="t1")}
    read.rows("trips", "state = 'new'", tenant_id="t1")              # criteria text: Nexus, as before
    read.accepted("other", tenant_id="t1")                           # not an owned table: Nexus
    assert len([s for s in nexus.selects if not s[1].startswith("transaction_id")]) == 3
    CACHE.reset()

# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""The workbook: export -> edit in Excel -> import shows each change (new, changed field by field, deleted, errors,
clashes) -> applied through the sheet's own save, skipping clashes; money sheets stay read only; saved copies rotate."""
import io
from types import SimpleNamespace

from openpyxl import load_workbook

from grepx_bff.workbook.apply import apply
from grepx_bff.workbook.diff import compare, counts
from grepx_bff.workbook.export import build
from grepx_bff.workbook.parse import read
from grepx_bff.workbook.spec import Book, Column, Sheet
from grepx_bff.workbook.store import Imports, Shelf


class Memory:
    def __init__(self):
        self.files = {}

    def put(self, key, data, content_type=""):
        self.files[key] = data

    def get(self, key):
        return self.files.get(key)

    def delete(self, key):
        self.files.pop(key, None)


def world():
    db = {"drivers": {"d1": {"driver_id": "d1", "name": "Tiger", "pay": 150000, "since": "2025-01-02", "active": True, "type": "t1", "updated_at": "1"},
                      "d2": {"driver_id": "d2", "name": "Ali", "pay": 0, "since": "", "active": False, "type": "", "updated_at": "1"}},
          "invoices": {"i1": {"invoice_id": "i1", "number": "INV-1", "total": 12550, "updated_at": "1"}}}
    seq = iter(range(100))

    def save(k, values, current):
        if values.get("name") == "Bad":
            raise ValueError("NAME_TAKEN")
        rid = current["driver_id"] if current else f"n{next(seq)}"
        db["drivers"][rid] = {**(current or {"driver_id": rid}), **values, "updated_at": "2"}

    drivers = Sheet("Drivers", "driver_id", (Column("Name", "name"), Column("Pay", "pay", "money"), Column("Since", "since", "date"),
                                             Column("Active", "active", "yesno"), Column("Vehicle type", "type", "list", options=lambda k: [("t1", "Sedan"), ("t2", "Van")])),
                    rows=lambda k: list(db["drivers"].values()), save=save, delete=lambda k, i: db["drivers"].pop(i), perms=("fleet",))
    invoices = Sheet("Invoices", "invoice_id", (Column("Number", "number"), Column("Total", "total", "money")), rows=lambda k: list(db["invoices"].values()),
                     perms=("billing",))
    k = SimpleNamespace(can=lambda p: p in ("fleet", "billing"))
    return db, Book("fleetwise", (drivers, invoices)), k


def edited(data: bytes, change) -> dict:
    wb = load_workbook(io.BytesIO(data))
    change(wb)
    out = io.BytesIO()
    wb.save(out)
    return read(out.getvalue())


def test_export_edit_import_apply():
    db, book, k = world()
    sheets = book.mine(k)
    data = build("fleetwise", [(s, s.rows(k)) for s in sheets], "2026-12-08 06:00 UTC", "Owner")
    wb = load_workbook(io.BytesIO(data))
    assert wb.sheetnames == ["Read me", "Lists", "Drivers", "Invoices"] and wb["Lists"].sheet_state == "hidden"
    ws = wb["Drivers"]
    assert [c.value for c in ws[1]] == ["ID", "Changed at (do not edit)", "Name", "Pay", "Since", "Active", "Vehicle type", "Delete?"]
    assert [c.value for c in ws[2]][2:7] == ["Tiger", 1500.0, ws["E2"].value, "Yes", "Sedan"] and ws["E2"].value.year == 2025
    assert ws.column_dimensions["A"].hidden and wb["Invoices"].protection.sheet

    def change(wb):
        d = wb["Drivers"]
        d["D2"], d["G2"] = 1625.5, "Van"                         # Tiger: pay and type
        d["H3"] = "Yes"                                          # Ali: delete
        d.append([None, None, "Sam", 900, "31/12/2026", "Yes", "Sedan"])
        d.append([None, None, "Bad", "lots", None, None, None])
        d.append(["zz", None, "Ghost"])
        d["C1"].value = "NAME"                                   # headings matched loosely
        d["J1"] = "My notes"                                     # the user's own column: ignored
        wb["Invoices"]["D2"] = 99                                # read only: refused
    grids = edited(data, change)
    dd = compare(sheets[0], sheets[0].rows(k), grids["Drivers"])
    assert [c["field"] for c in dd["changed"][0]["changes"]] == ["pay", "type"]
    assert dd["changed"][0]["changes"][0] | {} == {"field": "pay", "heading": "Pay", "from": "1,500.00", "to": "1,625.50", "value": 162550}
    assert dd["changed"][0]["changes"][1]["to"] == "Van" and dd["changed"][0]["changes"][1]["value"] == "t2" and not dd["changed"][0]["clash"]
    assert dd["deleted"] == [{"row": 3, "id": "d2", "label": "Ali"}]
    assert dd["added"] == [{"row": 4, "label": "Sam", "values": {"name": "Sam", "pay": 90000, "since": "2026-12-31", "active": True, "type": "t1"}}]
    assert [e["row"] for e in dd["errors"]] == [5, 6] and "not an amount" in dd["errors"][0]["text"] and dd["ignored"] == ["My notes"]
    inv = compare(sheets[1], sheets[1].rows(k), grids["Invoices"])
    assert counts(inv)["errors"] == 1 and "read only" in inv["errors"][0]["text"] and not inv["changed"]

    result = apply(book, k, [dd])
    assert [d["what"] for d in result["done"]] == ["added", "changed", "deleted"] and not result["failed"]
    assert db["drivers"]["d1"]["pay"] == 162550 and db["drivers"]["d1"]["type"] == "t2" and "d2" not in db["drivers"]


def test_a_row_changed_in_the_app_after_export_is_a_clash_and_skipped():
    db, book, k = world()
    s = book.mine(k)[0]
    data = build("fleetwise", [(s, s.rows(k))], "now", "Owner")
    grids = edited(data, lambda wb: wb["Drivers"].__setitem__("C2", "Tiger Lim"))
    db["drivers"]["d1"]["pay"] = 160000                           # someone changed Tiger in the app meanwhile
    dd = compare(s, s.rows(k), grids["Drivers"])
    assert dd["changed"][0]["clash"] is True
    result = apply(book, k, [dd])
    assert result["skipped"][0]["label"] == "Tiger" and db["drivers"]["d1"]["name"] == "Tiger"


def test_the_product_refusing_a_row_is_listed_the_rest_go_on():
    db, book, k = world()
    s = book.mine(k)[0]
    dd = {"sheet": "Drivers", "added": [{"row": 4, "label": "Bad", "values": {"name": "Bad"}}, {"row": 5, "label": "Ok", "values": {"name": "Ok"}}],
          "changed": [], "deleted": []}
    result = apply(book, k, [dd])
    assert result["failed"] == [{"sheet": "Drivers", "row": 4, "label": "Bad", "why": "NAME_TAKEN"}] and result["done"][0]["label"] == "Ok"


def test_saved_copies_keep_the_newest_and_imports_are_kept():
    store = Memory()
    shelf = Shelf(store, "t1", "exports")
    for i in range(4):
        shelf.put(f"f{i}.xlsx", b"x", {"at": str(i)}, keep=2)
    assert [e["name"] for e in shelf.index()] == ["f3.xlsx", "f2.xlsx"] and "workbook/t1/exports/f0.xlsx" not in store.files
    imports = Imports(store, "t1")
    imports.save({"import_id": "imp-1", "state": "waiting", "diffs": []})
    imports.save({"import_id": "imp-1", "state": "applied", "diffs": []})
    assert imports.get("imp-1")["state"] == "applied" and [e["state"] for e in imports.list()] == ["applied"]
    assert shelf.get("../x") is None


def test_first_export_is_everything_then_only_what_changed():
    from grepx_bff.workbook.router import snapshot
    db, book, _ = world()
    k = SimpleNamespace(can=lambda p: p == "fleet", tenant="t1", name="Owner", gw=SimpleNamespace(storage=Memory()))
    first, data = snapshot(book, k, changes=True)                  # nothing saved yet: everything
    assert first.endswith("-all.xlsx") and load_workbook(io.BytesIO(data))["Drivers"].max_row == 3
    db["drivers"]["d2"]["name"] = "Ali Khan"
    second, data = snapshot(book, k, changes=True)
    ws = load_workbook(io.BytesIO(data))["Drivers"]
    assert second.endswith("-changes.xlsx") and ws.max_row == 2 and ws["C2"].value == "Ali Khan"
    assert "changes since" in load_workbook(io.BytesIO(data))["Read me"]["A1"].value
    assert [e["kind"] for e in Shelf(k.gw.storage, "t1", "exports").index()] == ["changes", "all"]


def test_nightly_copy_once_a_day_per_open_business(monkeypatch):
    from datetime import datetime
    from grepx_bff.workbook import nightly
    db, book, _ = world()
    store = Memory()
    gw = SimpleNamespace(storage=store, cfg=None, rows=lambda table: [{"_key": "t1"}, {"_key": "t2", "closed": True}])
    monkeypatch.setattr(nightly.Roles, "of", staticmethod(lambda cfg: SimpleNamespace(staff=["staff"])))
    monday = datetime(2026, 12, 7, 2, 5)
    assert len(nightly.run_once(book, gw, monday)) == 1 and nightly.run_once(book, gw, monday) == []     # once a day; closed skipped
    kinds = [e["kind"] for e in Shelf(store, "t1", "exports").index()]
    assert kinds == ["all"]                                              # the first copy: everything
    nightly.run_once(book, gw, datetime(2026, 12, 8, 2, 5))
    assert [e["kind"] for e in Shelf(store, "t1", "exports").index()][0] == "changes"
    assert nightly.next_run(datetime(2026, 12, 8, 3, 0), 2) == datetime(2026, 12, 9, 2, 5)

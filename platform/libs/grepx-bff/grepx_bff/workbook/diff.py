# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""What an uploaded sheet would change, pure: rows with no ID are new, rows whose cells differ are changed (field by
field, old -> new), Delete? = Yes deletes; a row missing from the file is left alone. A changed row whose record was
changed in the app after the export (its stamp moved) is a clash - shown, not applied. Bad cells, unknown IDs and edits
to read-only sheets are errors on their row; the other rows still count.

compare(sheet, records, grid) -> {"sheet", "added": [{row, label, values}], "changed": [{row, id, label, stamp, clash,
changes: [{field, heading, from, to, value}]}], "deleted": [{row, id, label}], "errors": [{row, text}], "unchanged": n,
"ignored": [headings not in the sheet]}"""
from __future__ import annotations

from ..tabular import norm
from .cells import from_cell, same, shown
from .export import DELETE, ID, STAMP
from .spec import Sheet

MOST_ERRORS = 500


def compare(sheet: Sheet, records: list[dict], grid: list[list]) -> dict:
    out = {"sheet": sheet.name, "added": [], "changed": [], "deleted": [], "errors": [], "unchanged": 0, "ignored": []}
    if not grid:
        return out
    by_heading = {norm(c.heading): c for c in sheet.columns}
    at = {}
    for j, h in enumerate(grid[0]):
        n = norm(h)
        if n in (norm(ID), norm(STAMP), norm(DELETE)) or n in by_heading:
            at.setdefault(n, j)
        elif n:
            out["ignored"].append(str(h))
    if norm(ID) not in at:
        out["errors"].append({"row": 1, "text": f"The ID column is missing - export again and edit that file"})
        return out
    cols = [(by_heading[n], j) for n, j in at.items() if n in by_heading]
    current = {str(r.get(sheet.key)): r for r in records}
    seen: set[str] = set()

    def cell(row, name):
        j = at.get(norm(name))
        return row[j] if j is not None and j < len(row) else None

    def err(row_no, text):
        if len(out["errors"]) < MOST_ERRORS:
            out["errors"].append({"row": row_no, "text": text})

    for i, row in enumerate(grid[1:], start=2):
        if not any(v not in (None, "") for v in row):
            continue
        rid = str(cell(row, ID) or "").strip()
        gone = str(cell(row, DELETE) or "").strip().lower() in ("yes", "y", "x", "true")
        values, bad = {}, []
        for col, j in cols:
            v, why = from_cell(col, row[j] if j < len(row) else None)
            if why:
                bad.append(f"{col.heading}: {why}")
            elif col.editable:
                values[col.field] = v
        if rid and rid in seen:
            err(i, f"ID {rid} appears twice")
            continue
        seen.add(rid)
        if not rid:
            filled = {f: v for f, v in values.items() if v not in ("", None, False)}
            if gone or not filled:
                continue
            if sheet.read_only:
                err(i, f"{sheet.name} is read only - new rows are made in the app")
            elif bad:
                err(i, "; ".join(bad))
            else:
                out["added"].append({"row": i, "label": sheet.name_of(filled) or f"Row {i}", "values": filled})
            continue
        rec = current.get(rid)
        if rec is None:
            err(i, f"ID {rid} is not in the app any more (deleted, or another company's file?)")
            continue
        label = sheet.name_of(rec) or rid
        if gone:
            if sheet.read_only or not sheet.delete:
                err(i, f"{label}: {sheet.name} rows cannot be deleted from a workbook")
            else:
                out["deleted"].append({"row": i, "id": rid, "label": label})
            continue
        changes = [{"field": col.field, "heading": col.heading, "from": shown(col, rec.get(col.field)), "to": shown(col, values[col.field]),
                    "value": values[col.field]}
                   for col, _ in cols if col.field in values and values[col.field] != same(col, rec.get(col.field))]
        if bad:
            err(i, f"{label}: " + "; ".join(bad))
        if not changes:
            out["unchanged"] += 1
            continue
        if sheet.read_only:
            err(i, f"{label}: {sheet.name} is read only - change it in the app")
            continue
        stamp = str(cell(row, STAMP) or "")
        out["changed"].append({"row": i, "id": rid, "label": label, "stamp": stamp, "clash": bool(stamp) and stamp != str(rec.get(sheet.stamp) or ""),
                               "changes": changes})
    return out


def counts(diff: dict) -> dict:
    return {"added": len(diff["added"]), "changed": len(diff["changed"]), "deleted": len(diff["deleted"]), "errors": len(diff["errors"]),
            "clashes": sum(1 for c in diff["changed"] if c["clash"])}

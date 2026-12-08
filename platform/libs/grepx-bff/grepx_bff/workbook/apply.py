# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Applying an approved import, row by row, through each sheet's own save / delete (the product's checks and audit
trail). Records are read again first: a row whose record changed since the export - or since the upload - is skipped
as a clash; a row the product refuses is listed with why. Nothing stops at the first failure."""
from __future__ import annotations

from .spec import Book


def _why(exc: Exception) -> str:
    detail = getattr(exc, "detail", None) or getattr(exc, "code", None) or exc
    return str(detail)[:300]


def apply(book: Book, k, diffs: list[dict]) -> dict:
    done, failed, skipped = [], [], []
    for d in diffs:
        sheet = book.sheet(d["sheet"])
        if sheet is None or sheet.read_only:
            continue
        sheet = sheet.resolved(k)
        current = {str(r.get(sheet.key)): r for r in sheet.rows(k)}
        where = lambda x: {"sheet": sheet.name, "row": x["row"], "label": x["label"]}   # noqa: E731
        for x in d.get("added", []):
            try:
                sheet.save(k, x["values"], None)
                done.append({**where(x), "what": "added"})
            except Exception as exc:                          # noqa: BLE001 - one bad row never stops the rest
                failed.append({**where(x), "why": _why(exc)})
        for x in d.get("changed", []):
            rec = current.get(x["id"])
            if rec is None:
                failed.append({**where(x), "why": "not in the app any more"})
            elif x["clash"] or (x.get("stamp") and x["stamp"] != str(rec.get(sheet.stamp) or "")):
                skipped.append({**where(x), "why": "changed in the app after the export - export again and redo this row"})
            else:
                try:
                    sheet.save(k, {c["field"]: c["value"] for c in x["changes"]}, rec)
                    done.append({**where(x), "what": "changed"})
                except Exception as exc:                      # noqa: BLE001
                    failed.append({**where(x), "why": _why(exc)})
        for x in d.get("deleted", []):
            if x["id"] not in current:
                skipped.append({**where(x), "why": "already gone"})
                continue
            try:
                sheet.delete(k, x["id"])
                done.append({**where(x), "what": "deleted"})
            except Exception as exc:                          # noqa: BLE001
                failed.append({**where(x), "why": _why(exc)})
    return {"done": done, "failed": failed, "skipped": skipped}

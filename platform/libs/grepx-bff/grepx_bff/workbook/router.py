# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""The workbook routes for a product's Book:
  GET  /workbook                 the sheets I may see (and which are read only), the saved exports, the imports
  GET  /workbook/export?changes=1  everything I may see as one .xlsx - the first time everything, after that (changes=1)
                                 only the rows changed since the last saved copy; each is saved as a copy, newest kept
  GET  /workbook/exports/{name}  a saved copy (the nightly ones included)
  POST /workbook/import {name, data}   the changes the file would make -> kept, and an admin is asked (approval-service)
  GET  /workbook/imports/{id}    one import: every change, old -> new, its approval, what applying did
On a yes (approvals inbox), the changes are applied row by row through each sheet's own save (on_approved)."""
from __future__ import annotations

import base64
import json
import re
import logging
import secrets
from datetime import datetime, timezone

import grepx_contracts as gc
from fastapi import APIRouter, Depends
from fastapi.responses import Response

from ..business import Business, allow
from ..errors import ApiError
from ..people import approvals
from . import export as xl
from .apply import apply
from .diff import compare, counts
from .parse import WorkbookError, read
from .spec import Book
from .store import Imports, Shelf

log = logging.getLogger(__name__)
KIND = "workbook_import"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _file(data: bytes, name: str) -> Response:
    return Response(data, media_type=XLSX, headers={"Content-Disposition": f'attachment; filename="{name}"'})


def marks_of(rows_by_sheet: list[tuple], old: dict) -> dict:
    """Each row's fingerprint per sheet as exported, so the next export can take only the rows new or changed since."""
    return old | {s.name: {str(r.get(s.key)): s.stamp_of(r) for r in rows} for s, rows in rows_by_sheet}


def snapshot(book: Book, k, by: str = "", changes: bool = False) -> tuple[str, bytes]:
    """What k may see as a workbook, kept as a saved copy -> (file name, bytes). changes: only the rows changed since the
    last saved copy (the first time, or when there is none, everything)."""
    sheets = book.mine(k)
    if not sheets:
        raise ApiError("FORBIDDEN", 403)
    shelf = Shelf(k.gw.storage, k.tenant, "exports")
    raw = shelf.get("marks.json")
    last = json.loads(raw) if raw else {}
    since = last if changes and last.get("_at") else {}
    every = [(s, s.rows(k)) for s in sheets]
    taken = [(s, [r for r in rows if since[s.name].get(str(r.get(s.key))) != s.stamp_of(r)]) if s.name in since else (s, rows) for s, rows in every]
    at = _now()
    when = at.replace("T", " ")[:16] + " UTC"
    data = xl.build(book.product, taken, when, by or str(k.name or ""), since=since.get("_at", "") if since else "")
    k.gw.storage.put(shelf._key("marks.json"), json.dumps(marks_of(every, last) | {"_at": when}).encode(), "application/json")
    kind = "changes" if since else "all"
    name = f"{re.sub(r'[^A-Za-z0-9]+', '-', book.product).strip('-')}-{at[:10]}-{at[11:13]}{at[14:16]}{at[17:19]}-{kind}.xlsx"
    shelf.put(name, data, {"at": at, "by_name": by or k.name, "size": len(data), "kind": kind, "rows": sum(len(r) for _, r in taken)},
              book.keep_exports, XLSX)
    return name, data


def _decode(body: dict) -> bytes:
    raw = str(body.get("data") or "")
    try:
        return base64.b64decode(raw.split(",", 1)[1] if raw.startswith("data:") else raw, validate=False)
    except ValueError as exc:
        raise ApiError("BAD_FILE", 400) from exc


def _states(k, recs: list[dict]) -> list[dict]:
    """An import still waiting shows its approval's answer (no, taken back) once there is one."""
    waiting = {r.get("approval_id") for r in recs if r.get("state") == "waiting" and r.get("approval_id")}
    if not waiting:
        return recs
    decided = {a.get("approval_id") or a.get("_key"): a.get("state") for a in k.rows(gc.approval.APPROVALS, kind=KIND)
               if (a.get("approval_id") or a.get("_key")) in waiting}
    return [r | {"state": decided[r["approval_id"]]} if decided.get(r.get("approval_id")) in ("rejected", "withdrawn") else r for r in recs]


def build(book: Book, dep=None) -> APIRouter:
    router = APIRouter(prefix="/workbook", tags=["workbook"])
    who = dep or allow(*book.export_perms)

    @router.get("")
    def overview(k: Business = Depends(who)):
        sheets = book.mine(k)
        return {"product": book.product, "sheets": [{"name": s.name, "read_only": s.read_only, "help": s.help} for s in sheets],
                "exports": Shelf(k.gw.storage, k.tenant, "exports").index() if sheets else [],
                "imports": _states(k, Imports(k.gw.storage, k.tenant).list()), "can_approve": any(k.can(p) for p in book.approve_perms)}

    @router.get("/export")
    def export(changes: bool = False, k: Business = Depends(who)):
        name, data = snapshot(book, k, changes=changes)
        return _file(data, name)

    @router.get("/exports/{name}")
    def saved(name: str, k: Business = Depends(who)):
        if not book.mine(k):
            raise ApiError("FORBIDDEN", 403)
        data = Shelf(k.gw.storage, k.tenant, "exports").get(name)
        if data is None:
            raise ApiError("NOT_FOUND", 404)
        return _file(data, name)

    @router.post("/import")
    def bring_back(body: dict, k: Business = Depends(who)):
        try:
            grids = read(_decode(body))
        except WorkbookError as exc:
            raise ApiError("BAD_FILE", 400, str(exc)) from exc
        mine = {s.name: s for s in book.mine(k)}
        diffs = [compare(mine[name], mine[name].rows(k), grid) for name, grid in grids.items() if name in mine]
        if not diffs:
            raise ApiError("BAD_FILE", 400, "No sheet in this file is one of yours - export from the app and edit that file")
        summary = {d["sheet"]: counts(d) for d in diffs}
        total = {f: sum(s[f] for s in summary.values()) for f in ("added", "changed", "deleted", "errors", "clashes")}
        rec = {"import_id": f"imp-{datetime.now(timezone.utc):%Y%m%d%H%M%S}-{secrets.token_hex(3)}", "file": str(body.get("name") or "workbook.xlsx")[:120],
               "at": _now(), "by": k.user.user_id, "by_name": k.name, "summary": summary, "total": total, "diffs": diffs, "state": "nothing", "approval_id": ""}
        if total["added"] + total["changed"] + total["deleted"]:
            words = ", ".join(f"{total[f]} {w}" for f, w in (("added", "new"), ("changed", "changed"), ("deleted", "to delete")) if total[f])
            asked = approvals.ask(k, KIND, f"Workbook import: {words}", list(book.approve_perms), None, ref=rec["import_id"],
                                  details=[{"k": name, "v": ", ".join(f"{n} {f}" for f, n in c.items() if n)} for name, c in summary.items() if any(c.values())],
                                  link=f"#/business/workbook?import={rec['import_id']}")
            rec |= {"state": "waiting", "approval_id": asked.get("approval_id", "")}
        Imports(k.gw.storage, k.tenant).save(rec)
        return rec

    @router.get("/imports/{import_id}")
    def one(import_id: str, k: Business = Depends(who)):
        rec = Imports(k.gw.storage, k.tenant).get(import_id)
        if rec is None:
            raise ApiError("NOT_FOUND", 404)
        return _states(k, [rec])[0]

    @approvals.on_approved(KIND)
    def approved(k: Business, approval: dict) -> None:
        store = Imports(k.gw.storage, k.tenant)
        rec = store.get(str(approval.get("ref") or ""))
        if not rec or rec.get("state") != "waiting":
            return
        result = apply(book, book.adapt(k) if book.adapt else k, rec["diffs"])
        store.save(rec | {"state": "applied", "result": result, "applied_at": _now(), "approved_by": approval.get("decided_by_name") or k.name})
        log.info("workbook import %s applied: %d done, %d failed, %d skipped", rec["import_id"], len(result["done"]), len(result["failed"]), len(result["skipped"]))

    return router

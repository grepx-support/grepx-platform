# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""HR helpdesk for every business product (task-service tickets): staff ask (pay, leave, documents...) and follow their
requests; HR sees the desk as a board - take one, reply, move it, close it with a note. The asker is told in the app
and by email whenever HR replies or closes it."""
from __future__ import annotations

from datetime import datetime, timezone

import grepx_contracts as gc
from fastapi import APIRouter, Depends

from ..business import Business, allow
from ..errors import ApiError
from . import tickets as T

router = APIRouter(prefix="/helpdesk", tags=["helpdesk"])
anyone, desk = allow(), allow("manage_people", "manage_business")
now = lambda: datetime.now(timezone.utc)


def _task(k: Business, cmd: str, **f) -> dict:
    return k.cmd(gc.task.REQUESTS, gc.task.SERVICE, {"action": cmd, "actor_is_manager": any(k.can(p) for p in ("manage_people", "manage_business")), **f})


def _all(k: Business) -> list[dict]:
    return [t for t in k.rows(gc.task.TASKS) if t.get("ref_type") == T.REF and not t.get("deleted")]


def _names(k: Business, rows: list[dict]) -> dict:
    ids = {t.get("created_by") for t in rows} | {e.get("by") for t in rows for e in t.get("events") or []}
    return {i: (k.gw.one(gc.people.PEOPLE, i) or {}).get("name", "") for i in ids if i}


def _one(k: Business, ticket_id: str, mine_only: bool) -> dict:
    t = k.one(gc.task.TASKS, ticket_id)
    if not t or t.get("ref_type") != T.REF or (mine_only and t.get("created_by") != k.user.user_id):
        raise ApiError("NOT_FOUND", 404)
    return t


def _tell(k: Business, t: dict, text: str) -> None:
    """The asker hears of HR's reply in the app and by email (notification-service, template broadcast)."""
    who = k.gw.one(gc.people.PEOPLE, t.get("created_by", "")) or {}
    values = {"first_name": str(who.get("name", "")).split(" ")[0], "name": who.get("name", ""), "org": k.business.get("name", ""),
              "subject": f"Re: {t.get('title', '')}", "text": text, "link": ""}
    for ch, to in (("app", t.get("created_by")), ("email", who.get("email"))):
        if to:
            k.cmd(gc.notification.REQUESTS, gc.notification.SERVICE, {"action": "SEND", "template": "broadcast", "channel": ch, "recipient": to,
                                                                      "values": values, "auto": False, "ref": f"helpdesk-{t.get('task_id')}"})


@router.get("/kinds")
def kinds(k: Business = Depends(anyone)):
    return T.kinds()


@router.get("/my")
def mine(k: Business = Depends(anyone)):
    rows = [t for t in _all(k) if t.get("created_by") == k.user.user_id]
    names, n = _names(k, rows), now()
    return sorted((T.ticket(t, n, names) for t in rows), key=lambda t: t["at"], reverse=True)


@router.post("/my")
def ask(body: dict, k: Business = Depends(anyone)):
    """{kind, subject, text, urgent} -> the new ticket's id."""
    kind, subject, text = str(body.get("kind") or "other"), str(body.get("subject") or "").strip(), str(body.get("text") or "").strip()
    if kind not in T.KINDS or not subject or not text:
        raise ApiError("MISSING_FIELD", 400)
    out = k.cmd(gc.task.REQUESTS, gc.task.SERVICE, {"action": "CREATE", "title": subject[:200], "description": text[:4000], "ref_type": T.REF,
                                                    "ref_id": kind, "ref_label": T.KINDS[kind][0], "important": bool(body.get("urgent")),
                                                    "due_at": T.due(kind, now(), bool(body.get("urgent")))})
    return {"id": out.get("task_id")}


@router.post("/my/{ticket_id}/reply")
def my_reply(ticket_id: str, body: dict, k: Business = Depends(anyone)):
    _one(k, ticket_id, mine_only=True)
    _task(k, "COMMENT", task_id=ticket_id, text=str(body.get("text") or ""))
    return {"ok": True}


@router.get("")
def board(k: Business = Depends(desk)):
    """{kinds, tickets, counts} - the whole desk, newest first."""
    rows = _all(k)
    names, n = _names(k, rows), now()
    tickets = sorted((T.ticket(t, n, names) for t in rows), key=lambda t: t["at"], reverse=True)
    return {"kinds": T.kinds(), "tickets": tickets, "counts": T.counts(tickets)}


@router.post("/{ticket_id}/take")
def take(ticket_id: str, k: Business = Depends(desk)):
    _one(k, ticket_id, mine_only=False)
    _task(k, "CLAIM", task_id=ticket_id, assignee_name=k.name)
    return {"ok": True}


@router.post("/{ticket_id}/reply")
def reply(ticket_id: str, body: dict, k: Business = Depends(desk)):
    t, text = _one(k, ticket_id, mine_only=False), str(body.get("text") or "").strip()
    _task(k, "COMMENT", task_id=ticket_id, text=text)
    _tell(k, t, text)
    return {"ok": True}


@router.post("/{ticket_id}/move")
def move(ticket_id: str, body: dict, k: Business = Depends(desk)):
    """{state, note?} - a note on done is the answer the asker gets."""
    t, state, note = _one(k, ticket_id, mine_only=False), str(body.get("state") or ""), str(body.get("note") or "").strip()
    _task(k, "CHANGE_STATUS", task_id=ticket_id, state=state, note=note)
    if note or state == "done":
        _tell(k, t, note or "Your request is resolved.")
    return {"ok": True}

# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Approvals inbox for every business product (approval-service, maker-checker): what waits for my yes or no (the
approval's perms meet mine, and I did not ask - four eyes), and what I asked. Products ask through `ask()`; the decision
sends the held request to its service on behalf of the one who asked."""
from __future__ import annotations

import grepx_contracts as gc
from fastapi import APIRouter, Depends

from ..business import Business, allow

router = APIRouter(prefix="/approval-requests", tags=["approvals"])   # not /approvals: Kitchen has its own inbox there
anyone = allow()
SHOWN = ("approval_id", "kind", "title", "ref", "amount", "currency", "details", "link", "perms", "state", "at", "by_name",
         "decided_by_name", "decided_at", "note")


def ask(k: Business, kind: str, title: str, perms: list[str], then: dict, ref: str = "", details: list | None = None, link: str = "") -> dict:
    """Hold `then` ({table, service, fields}) until someone with one of perms says yes. Same kind + ref pending: replaced."""
    return k.cmd(gc.approval.REQUESTS, gc.approval.SERVICE, {"action": gc.approval.ApprovalAction.ASK.value, "kind": kind, "title": title,
                                                             "perms": perms, "then": then, "ref": ref, "details": details or [], "link": link})["approval"]


def shown(row: dict) -> dict:
    return {f: row.get(f) for f in SHOWN}


def may_decide(k: Business, row: dict) -> bool:
    return any(k.can(p) for p in row.get("perms") or []) and row.get("by") != k.user.user_id


@router.get("")
def inbox(k: Business = Depends(anyone)):
    """{waiting: [...] I may decide, oldest first; asked: my last 20, newest first}."""
    rows = k.rows(gc.approval.APPROVALS)
    waiting = sorted((r for r in rows if r.get("state") == "pending" and may_decide(k, r)), key=lambda r: r.get("at", ""))
    asked = sorted((r for r in rows if r.get("by") == k.user.user_id), key=lambda r: r.get("at", ""), reverse=True)[:20]
    return {"waiting": [shown(r) for r in waiting], "asked": [shown(r) for r in asked]}


@router.post("/{approval_id}/decide")
def decide(approval_id: str, body: dict, k: Business = Depends(anyone)):
    return shown(k.cmd(gc.approval.REQUESTS, gc.approval.SERVICE, {"action": gc.approval.ApprovalAction.DECIDE.value, "approval_id": approval_id,
                                                                   "approve": bool(body.get("approve")), "note": str(body.get("note") or "")})["approval"])


@router.post("/{approval_id}/withdraw")
def withdraw(approval_id: str, k: Business = Depends(anyone)):
    return shown(k.cmd(gc.approval.REQUESTS, gc.approval.SERVICE, {"action": gc.approval.ApprovalAction.WITHDRAW.value, "approval_id": approval_id})["approval"])

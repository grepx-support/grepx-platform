# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Expense claims, for every product with payroll: a staff member claims what they spent for work (a taxi to a client,
a meal, a course) with the receipt; someone who may decide says yes or no in the shared Approvals inbox
(approval-service, four eyes); a yes adds it to the next payroll month that is not locked, as a reimbursement
(payroll-service: paid on top of the net pay, never taxed). Nothing new is stored here: the approval is the claim.

    router = expenses.build(deciders=("manage_people", "manage_business"))     # who may say yes (default: the owner)

The receipt is uploaded first by the product's own files route with ref "expense:<claim>.<employee id>" (so an
employee sees only their own); the approval links to it for the one deciding."""
from __future__ import annotations

import re
from datetime import date, timedelta

import grepx_contracts as gc
from fastapi import APIRouter, Depends

from ..business import Business, allow
from ..errors import ApiError
from .approvals import ask, shown
from .my import me

KIND = "expense_claim"
CATEGORIES = {"travel": "Travel", "meals": "Meals", "supplies": "Supplies", "training": "Training", "phone": "Phone and internet",
              "other": "Other"}
CLAIM_REF = re.compile(r"^[A-Za-z0-9]{6,16}$")
MAX_AGE_DAYS, MAX_AMOUNT = 120, 10_000_000


def clean(body: dict, today: date) -> dict:
    """The claim as typed, checked: a spend in the last MAX_AGE_DAYS days (not in the future), a category, what for, an amount."""
    try:
        on = date.fromisoformat(str(body.get("date") or ""))
    except ValueError:
        raise ApiError("INVALID_DATE", 400)
    if not today - timedelta(days=MAX_AGE_DAYS) <= on <= today:
        raise ApiError("INVALID_DATE", 400, f"A spend from the last {MAX_AGE_DAYS} days.")
    category, what = str(body.get("category") or ""), " ".join(str(body.get("what") or "").split())[:80]
    if category not in CATEGORIES:
        raise ApiError("INVALID_CATEGORY", 400)
    if len(what) < 2:
        raise ApiError("MISSING_FIELD", 400, "Say what it was for.")
    try:
        amount = round(float(str(body.get("amount") or "").replace(",", "")), 2)
    except ValueError:
        raise ApiError("INVALID_AMOUNT", 400)
    if not 0 < amount <= MAX_AMOUNT:
        raise ApiError("INVALID_AMOUNT", 400)
    ref = str(body.get("ref") or "")
    if not CLAIM_REF.fullmatch(ref):
        raise ApiError("INVALID_REF", 400)
    return {"date": on.isoformat(), "category": category, "what": what, "amount": amount, "ref": ref, "file_id": str(body.get("file_id") or "")[:64]}


def held(employee_id: str, c: dict) -> dict:
    """What a yes sends: the reimbursement into the next open payroll month."""
    return {"table": gc.payroll.REQUESTS, "service": gc.payroll.SERVICE,
            "fields": {"action": "ADJUST", "month": "next", "employee_id": employee_id, "kind": "reimbursement", "amount": c["amount"],
                       "note": f"{CATEGORIES[c['category']]}: {c['what']}"[:80]}}


def lines(c: dict) -> list[dict]:
    return [{"k": "Spent on", "v": c["date"]}, {"k": "Category", "v": CATEGORIES[c["category"]]}, {"k": "What for", "v": c["what"]},
            {"k": "Receipt", "v": "attached" if c["file_id"] else "none"}]


def build(deciders: tuple[str, ...] = ("manage_business",)) -> APIRouter:
    router = APIRouter(prefix="/my/expenses", tags=["my work"])
    anyone = allow()

    @router.get("")
    def mine(k: Business = Depends(anyone)):
        """{employee_id (the receipts' ref ends with it), categories, currency, claims: mine, newest first}."""
        eid = me(k)["_key"]
        rows = [r for r in k.rows(gc.approval.APPROVALS, kind=KIND) if r.get("by") == k.user.user_id]
        return {"employee_id": eid, "categories": [{"id": c, "label": label} for c, label in CATEGORIES.items()],
                "currency": k.business.get("currency", ""), "claims": [shown(r) for r in sorted(rows, key=lambda r: r.get("at", ""), reverse=True)]}

    @router.post("")
    def claim(body: dict, k: Business = Depends(anyone)):
        e = me(k)
        c = clean(body, date.today())
        file_link = f"/api/v1/attachments/{c['file_id']}/file" if c["file_id"] else ""
        return ask(k, KIND, f"{e.get('name') or k.name} claims {c['what']}", list(deciders), held(e["_key"], c), ref=f"{c['ref']}.{e['_key']}",
                   details=lines(c), link=file_link, amount=round(c["amount"] * 100), currency=k.business.get("currency", ""))

    return router

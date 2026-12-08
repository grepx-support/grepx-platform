# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Attendance by month for every business product (roster-service clocks, leave-service leave, published shifts):
the team's grid for managers, each person's own month, and corrections - a manager sets a day directly; anyone else
asks, and the correction runs after a manager's yes (approval-service)."""
from __future__ import annotations

from datetime import date

import grepx_contracts as gc
from fastapi import APIRouter, Depends

from ..business import Business, allow
from ..errors import ApiError
from . import month as M
from .approvals import ask
from .my import me

router = APIRouter(prefix="/attendance", tags=["attendance"])
manager, anyone = allow("manage_people", "manage_business"), allow()
FIX = ("date", "clock_in", "clock_out", "reason")


def _month(value: str) -> str:
    value = value or date.today().isoformat()[:7]
    try:
        M.days_of(value)
    except ValueError:
        raise ApiError("INVALID_MONTH", 400)
    return value


def _facts(k: Business, month: str) -> tuple[list, list, list]:
    first, last = f"{month}-01", M.days_of(month)[-1]
    in_month = f"date >= '{first}' AND date <= '{last}'"            # read in the database: one month, not every day ever
    clocks = [c for c in k.rows(gc.roster.ATTENDANCE, in_month) if c.get("date", "").startswith(month)]
    leaves = [l for l in k.rows(gc.leave.LEAVES, f"first <= '{last}'") if l.get("first", "") <= last and first <= l.get("last", "")]
    shifts = [s for s in k.rows(gc.roster.SHIFTS, in_month) if s.get("date", "").startswith(month)]
    return clocks, leaves, shifts


def _fix(body: dict) -> dict:
    f = {k: str(body.get(k) or "").strip() for k in FIX}
    if not (f["date"] and f["clock_in"] and f["clock_out"] and f["reason"]):
        raise ApiError("MISSING_FIELD", 400)
    return f


@router.get("")
def team(month: str = "", k: Business = Depends(manager)):
    """{month, days, people: [{id, name, department, days: {date: {s, m}}, totals}]}"""
    month, today = _month(month), date.today().isoformat()
    clocks, leaves, shifts = _facts(k, month)
    staff = [e for e in k.rows(gc.employee.EMPLOYEES) if e.get("active", True) and (e.get("start_date") or "") <= M.days_of(month)[-1]]
    people = []
    for e in sorted(staff, key=lambda e: e.get("name", "")):
        days = M.person_month(e["_key"], month, today, clocks, leaves, shifts)
        people.append({"id": e["_key"], "name": e.get("name", ""), "department": e.get("department", ""), "days": days, "totals": M.totals(days)})
    return {"month": month, "days": M.days_of(month), "people": people}


@router.post("/fix")
def fix(body: dict, k: Business = Depends(manager)):
    """A manager sets a person's day: {employee_id, date, clock_in, clock_out, reason}."""
    return k.cmd(gc.roster.REQUESTS, gc.roster.SERVICE, {"action": "CORRECT", "employee_id": str(body.get("employee_id") or ""), **_fix(body)})


@router.get("/my")
def mine(month: str = "", k: Business = Depends(anyone)):
    month, e = _month(month), me(k)
    days = M.person_month(e["_key"], month, date.today().isoformat(), *_facts(k, month))
    return {"month": month, "days": M.days_of(month), "mine": days, "totals": M.totals(days)}


@router.post("/my/fix")
def ask_fix(body: dict, k: Business = Depends(anyone)):
    """My correction waits for a manager's yes; a newer one for the same day replaces it."""
    e, f = me(k), _fix(body)
    return ask(k, "attendance_fix", f"{k.name} asks to correct {f['date']}", ["manage_people", "manage_business"],
               {"table": gc.roster.REQUESTS, "service": gc.roster.SERVICE, "fields": {"action": "CORRECT", "employee_id": e["_key"], **f}},
               ref=f"{e['_key']}:{f['date']}", details=[{"k": "day", "v": f["date"]}, {"k": "in", "v": f["clock_in"]},
                                                       {"k": "out", "v": f["clock_out"]}, {"k": "why", "v": f["reason"][:200]}])

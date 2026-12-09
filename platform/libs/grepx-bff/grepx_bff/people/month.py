# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""A month of attendance - pure: for each person and day, what happened (present, late, on leave, absent from a
published shift, clocked in but never out) with minutes worked, and the month's totals."""
from __future__ import annotations

import calendar

PRESENT, LATE, LEAVE, ABSENT, OPEN = "present", "late", "leave", "absent", "open"


def days_of(month: str) -> list[str]:
    y, m = (int(x) for x in month.split("-"))
    return [f"{month}-{d:02d}" for d in range(1, calendar.monthrange(y, m)[1] + 1)]


def day_state(clocks: list[dict], leave: bool, shift: bool, past: bool) -> dict:
    """One person's day: clocks = that day's attendance rows still counting."""
    minutes = sum(int(c.get("worked_min") or 0) for c in clocks)
    if clocks:
        if past and any(not c.get("clock_out") for c in clocks):
            return {"s": OPEN, "m": minutes}
        state = LATE if any(int(c.get("late_min") or 0) > 0 for c in clocks) else PRESENT
        return {"s": state, "m": minutes, **({"fixed": True} if any(c.get("corrected") for c in clocks) else {})}
    if leave:
        return {"s": LEAVE, "m": 0}
    return {"s": ABSENT, "m": 0} if shift and past else {}


def person_month(eid: str, month: str, today: str, clocks: list[dict], leaves: list[dict], shifts: list[dict]) -> dict:
    out = {}
    for d in days_of(month):
        mine = [c for c in clocks if c.get("employee_id") == eid and c.get("date") == d and not c.get("superseded")]
        off = any(l.get("employee_id") == eid and l.get("state") == "approved" and l.get("first", "") <= d <= l.get("last", "") for l in leaves)
        rostered = any(s.get("employee_id") == eid and s.get("date") == d and s.get("published") for s in shifts)
        state = day_state(mine, off, rostered, d < today)
        if state:
            out[d] = state
    return out


def totals(days: dict) -> dict:
    count = lambda *s: sum(1 for v in days.values() if v["s"] in s)
    return {"present": count(PRESENT, LATE), "late": count(LATE), "leave": count(LEAVE), "absent": count(ABSENT), "open": count(OPEN),
            "hours": round(sum(v["m"] for v in days.values()) / 60, 1)}

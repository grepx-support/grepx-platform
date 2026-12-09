# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Team messages for every business product: HR / the owner writes once to everyone, a department, a site or picked
people (this company's current employees in employee-service); notification-service sends each one on the chosen
channels with the "broadcast" template, and its delivery log is the history (refs notice-<id>-<employee>)."""
from __future__ import annotations

import uuid
from datetime import date

import grepx_contracts as gc
from fastapi import APIRouter, Depends

from ..business import Business, allow
from ..errors import ApiError

router = APIRouter(prefix="/notices", tags=["notices"])
writer = allow("manage_people", "manage_business")
CHANNELS = ("email", "whatsapp", "sms", "app")
PREFIX = "notice-"


def current(e: dict, today: str) -> bool:
    return not e.get("end_date") or e["end_date"] >= today


def pick(employees: list[dict], audience: dict, today: str) -> list[dict]:
    """Current employees in any chosen department / site, or the picked ids; nothing chosen = everyone."""
    ids, deps, sites = (set(audience.get(f) or []) for f in ("employee_ids", "departments", "sites"))
    now = [e for e in employees if current(e, today)]
    if ids:
        return [e for e in now if (e.get("employee_id") or e.get("_key")) in ids]
    return [e for e in now if (not deps or e.get("department") in deps) and (not sites or e.get("home_site") in sites)]


def address(e: dict, channel: str) -> str:
    return e.get("user_id", "") if channel == "app" else e.get("email", "") if channel == "email" else e.get("phone", "")


def sends(people: list[dict], channels: list[str], values: dict, notice: str) -> list[dict]:
    """One notification-service SEND per person per channel they can be reached on."""
    out = []
    for e in people:
        name, eid = e.get("name", ""), e.get("employee_id") or e.get("_key", "")
        for ch in channels:
            if address(e, ch):
                out.append({"action": "SEND", "template": "broadcast", "channel": ch, "recipient": address(e, ch), "auto": False,
                            "ref": f"{PREFIX}{notice}-{eid}", "values": {**values, "first_name": name.split(" ")[0], "name": name}})
    return out


def history(notes: list[dict], limit: int = 30) -> list[dict]:
    """The company's notices, newest first: subject, when, channels, people reached, sent / failed counts."""
    seen: dict[str, dict] = {}
    for n in notes:
        ref = str(n.get("ref", ""))
        if not ref.startswith(PREFIX):
            continue
        nid, _, eid = ref[len(PREFIX):].partition("-")              # the notice id has no dash; employee ids may
        h = seen.setdefault(nid, {"id": nid, "subject": n.get("subject", ""), "at": n.get("occurred_at", ""), "channels": set(),
                                  "people": set(), "sent": 0, "failed": 0})
        h["channels"].add(n.get("channel", "")); h["people"].add(eid)
        h["failed" if n.get("delivery") == "FAILED" else "sent"] += 1
        h["at"] = min(h["at"] or n.get("occurred_at", ""), n.get("occurred_at", "") or h["at"])
    rows = sorted(seen.values(), key=lambda h: h["at"], reverse=True)[:limit]
    return [{**h, "channels": sorted(h["channels"]), "people": len(h["people"])} for h in rows]


@router.get("")
def overview(k: Business = Depends(writer)):
    """{departments, sites: [{id, name}], people: [{id, name, department, site}], sent: history}."""
    today = date.today().isoformat()
    staff = [e for e in k.rows(gc.employee.EMPLOYEES) if current(e, today)]
    sites = {s.get("_key") or s.get("site_id"): s.get("name", "") for s in k.rows(gc.business.LOCATIONS)}
    return {"departments": sorted({e["department"] for e in staff if e.get("department")}),
            "sites": [{"id": i, "name": n} for i, n in sites.items() if any(e.get("home_site") == i for e in staff)],
            "people": [{"id": e.get("employee_id") or e.get("_key"), "name": e.get("name", ""), "department": e.get("department", ""), "site": e.get("home_site", "")} for e in staff],
            "sent": history(k.rows(gc.notification.NOTIFICATIONS, template="broadcast"))}


@router.post("")
def send(body: dict, k: Business = Depends(writer)):
    """{subject, text, channels, audience: {departments?, sites?, employee_ids?}} -> {id, people, messages}."""
    text, subject = str(body.get("text") or "").strip()[:4000], str(body.get("subject") or "").strip()[:150]
    channels = [c for c in body.get("channels") or ["email", "app"] if c in CHANNELS]
    if not text or not channels:
        raise ApiError("NOTHING_TO_SEND", 400)
    people = pick(k.rows(gc.employee.EMPLOYEES), body.get("audience") or {}, date.today().isoformat())
    if not people:
        raise ApiError("NOBODY_MATCHES", 400)
    notice = uuid.uuid4().hex[:10]
    calls = sends(people, channels, {"text": text, "subject": subject or k.business.get("name", ""), "org": k.business.get("name", ""),
                                     "link": ""}, notice)
    k.cmds(*[(gc.notification.REQUESTS, gc.notification.SERVICE, c) for c in calls])
    return {"id": notice, "people": len(people), "messages": len(calls)}

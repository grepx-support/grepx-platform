# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""The audit trail, for every product: who did what to which record and when, field by field ("Driver: Tiger -> Ali",
"Payment 250.00 by bank transfer"). Kept by audit-log-service (append only: one row per change, never edited), read
back per business. A product records after a change succeeded; recording never breaks the change.

    audit_trail.record(k, "job", job_id, "J-00050", "changed", audit_trail.diff(before, after, JOB_FIELDS))
    router = audit_trail.build({"job": ("jobs", "manage_business"), "invoice": ("billing", "manage_business")})
      GET /audit-trail?entity=&entity_id=&who=&q=&start=&end=&limit=  - each kind only for those who may see it

fields for diff: {key: (label, kind)} - kind "text" (default), "money" (cents), "places" (stops), "list"."""
from __future__ import annotations

import logging
import re
import time
from datetime import datetime, timezone
from typing import Any, Iterable

import grepx_contracts as gc
from fastapi import APIRouter, Depends
from grepx_service import new_key

from .business import Business, allow
from .errors import ApiError

log = logging.getLogger(__name__)
MOST = 2000
SHOWN = ("seq", "entry_id", "at", "actor_name", "actor_user_id", "action", "entity_type", "entity_id", "entity_label", "changes", "note", "amount")


def shown(value: Any, kind: str = "text") -> str:
    """A stored value as people read it in the trail."""
    if value is None or value == "" or value == []:
        return ""
    if kind == "money":
        try:
            return f"{int(value) / 100:,.2f}"
        except (TypeError, ValueError):
            return str(value)
    if kind == "places":
        return " -> ".join(str((s or {}).get("place") or (s or {}).get("address") or "") for s in value if s) if isinstance(value, list) else str(value)
    if kind == "list":
        return ", ".join(str(x.get("name") if isinstance(x, dict) else x) for x in value) if isinstance(value, list) else str(value)
    return str(value)[:300]


def diff(before: dict | None, after: dict | None, fields: dict) -> list[dict]:
    """The fields that changed, as words: [{field, label, from, to}] (a new record: every field it has)."""
    out = []
    for key, spec in fields.items():
        label, kind = spec if isinstance(spec, tuple) else (spec, "text")
        a, b = shown((before or {}).get(key), kind), shown((after or {}).get(key), kind)
        if a != b and not (not before and b in ("0", "0.00")):        # a new record: its zeros are no news
            out.append({"field": key, "label": label, "from": a, "to": b})
    return out


def record(k: Business, entity: str, entity_id: str, label: str, action: str, changes: Iterable[dict] = (), note: str = "", amount: int | None = None) -> str | None:
    """One entry on the trail (fire and forget: a failure is logged, never raised)."""
    try:
        key = f"trail-{new_key()}"
        k.gw.client.submit(gc.audit_log.AUDIT_LOG, key, {
            "status": "NEW", "from_service": k.gw.cfg.service_name, "to_service": gc.audit_log.SERVICE, "application": k.gw.cfg.service_name,
            "tenant_id": k.tenant, "actor_user_id": k.user.user_id, "actor_name": str(k.name or "")[:80], "username": str(k.name or "")[:80],
            "action": action[:60], "entity_type": entity, "entity_id": str(entity_id), "entity_label": str(label or "")[:80],
            "changes": list(changes)[:60], "note": str(note or "")[:300], "outcome": "ALLOWED",
            **({"amount": int(amount)} if amount is not None else {}), "occurred_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "seq": time.time_ns()})                                 # the order of changes made within one second
        return key
    except Exception:                                          # noqa: BLE001 - the trail never undoes the change it records
        log.exception("audit trail: %s %s %s not recorded", entity, entity_id, action)
        return None


def entry(row: dict) -> dict:
    out = {f: row.get(f) for f in SHOWN}
    out["entry_id"] = row.get("_key", "")
    out["at"] = row.get("occurred_at", "")
    return out


def matches(e: dict, who: str, q: str, start: str, end: str) -> bool:
    if who and who.lower() not in str(e.get("actor_name") or "").lower():
        return False
    if start and str(e["at"])[:10] < start or end and str(e["at"])[:10] > end:
        return False
    if q:
        text = " ".join(str(x) for x in (e.get("entity_label"), e.get("action"), e.get("note"),
                                         *[f"{c.get('label')} {c.get('from')} {c.get('to')}" for c in e.get("changes") or []])).lower()
        return all(w in text for w in q.lower().split())
    return True


DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def since(start: str) -> str:
    """The date filter for the database (the trail only grows: a page of one week must not read years of changes)."""
    return f"occurred_at >= '{start}'" if DAY.match(start or "") else ""


def build(kinds: dict[str, tuple[str, ...]]) -> APIRouter:
    """kinds: {entity type: the permissions that may read its trail}."""
    router = APIRouter(prefix="/audit-trail", tags=["audit"])
    anyone = allow()

    @router.get("")
    def trail(entity: str = "", entity_id: str = "", who: str = "", q: str = "", start: str = "", end: str = "", limit: int = 300, k: Business = Depends(anyone)):
        mine = [t for t, perms in kinds.items() if any(k.can(p) for p in perms)]
        if entity and entity not in mine or not mine:
            raise ApiError("FORBIDDEN", 403)
        want = [entity] if entity else mine
        rows = [r for t in want for r in k.rows(gc.audit_log.AUDIT_LOG, since(start), **({"entity_type": t, **({"entity_id": entity_id} if entity_id else {})}))]
        found = sorted((e for e in map(entry, rows) if matches(e, who, q, start, end)), key=lambda e: (e["at"] or "", e.get("seq") or 0), reverse=True)
        return {"entries": found[: max(1, min(int(limit or 300), MOST))], "kinds": mine}

    return router
